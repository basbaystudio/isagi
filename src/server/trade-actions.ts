"use server";
/**
 * Ticari süreçler: Teklif talebi → Teklif → (Numune) → Sipariş, değerlendirme ve mesajlaşma.
 * Her işlem, kaydın oturumdaki firmaya ait olduğunu sunucu tarafında doğrular.
 */
import { redirect } from "next/navigation";
import type { OrderStatus, SampleStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { action, flash, parse, reqStr, str } from "@/lib/action";
import { assertApproved, requireAdmin, requireBuyer, requireCompanyUser, requireSupplier } from "@/lib/auth";
import { audit, notifyAdmins, notifyCompany } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { code, formatTL, toNum } from "@/lib/format";
import { labelOf, ORDER_STATUS, SAMPLE_STATUS } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import { assertLimit, monthStart } from "@/lib/subscription";
import { isBuyerRole } from "@/lib/permissions";
import { prepareFee, recordFee } from "@/lib/fees";

const money = (n: number) => Math.round(n * 100) / 100;

// ───────────────────────── Teklif talebi (RFQ) ─────────────────────────

export const createRfqAction = action(async (fd) => {
  const u = await requireBuyer("rfq");
  assertApproved(u.company);
  const v = parse("rfq", fd);
  const supplier = await db.company.findFirst({ where: { id: v.supplierId, type: "SUPPLIER", status: "APPROVED" } });
  if (!supplier) throw new UserError("Tedarikçi bulunamadı veya şu anda teklif kabul etmiyor.");
  if (v.productId) {
    const p = await db.product.findFirst({ where: { id: v.productId, supplierId: supplier.id, status: "ACTIVE" } });
    if (!p) throw new UserError("Ürün bulunamadı veya yayında değil.");
  }
  const used = await db.quoteRequest.count({ where: { buyerId: u.company.id, createdAt: { gte: monthStart() } } });
  await assertLimit(u.company.id, "maxRfqPerMonth", used);
  const fee = await prepareFee(u.company.id, "rfqCreateFee");
  const settings = await getSettings();
  const rfq = await db.quoteRequest.create({
    data: {
      buyerId: u.company.id,
      supplierId: supplier.id,
      productId: v.productId,
      createdById: u.id,
      title: v.title,
      quantity: v.quantity,
      unit: v.unit,
      targetPrice: v.targetPrice,
      deliveryRegion: v.deliveryRegion,
      neededBy: v.neededBy,
      notes: v.notes,
      expiresAt: new Date(Date.now() + settings.rfqExpiryDays * 864e5),
    },
  });
  await notifyCompany(supplier.id, "Yeni teklif talebi", `${u.company.name}: ${v.title} (${v.quantity} ${v.unit})`, `/toptanci/teklif-talepleri/${rfq.id}`);
  const feeMsg = await recordFee(fee, u.id, code("TT", rfq.no));
  await audit(u, "rfq.create", "QuoteRequest", rfq.id, { supplierId: supplier.id, fee: fee.amount });
  await flash(`Teklif talebiniz (${code("TT", rfq.no)}) tedarikçiye iletildi.${feeMsg}`);
  redirect(`/firma/teklif-talepleri/${rfq.id}`);
});

export const cancelRfqAction = action(async (fd) => {
  const u = await requireBuyer("rfq");
  const rfq = await db.quoteRequest.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: { in: ["PENDING", "QUOTED"] } } });
  if (!rfq) throw new UserError("Talep bulunamadı veya bu aşamada iptal edilemez.");
  await db.$transaction([
    db.quoteRequest.update({ where: { id: rfq.id }, data: { status: "REJECTED" } }),
    db.quote.updateMany({ where: { requestId: rfq.id, status: "SENT" }, data: { status: "REJECTED", respondedAt: new Date() } }),
  ]);
  await notifyCompany(rfq.supplierId, "Teklif talebi iptal edildi", `${code("TT", rfq.no)} – ${rfq.title}`, `/toptanci/teklif-talepleri/${rfq.id}`);
  await audit(u, "rfq.cancel", "QuoteRequest", rfq.id);
  return "Teklif talebi kapatıldı.";
});

// ───────────────────────── Teklif ─────────────────────────

export const createQuoteAction = action(async (fd) => {
  const u = await requireSupplier("quotes");
  assertApproved(u.company);
  const v = parse("quote", fd);
  const rfq = await db.quoteRequest.findFirst({ where: { id: v.requestId, supplierId: u.company.id } });
  if (!rfq) throw new UserError("Teklif talebi bulunamadı.");
  if (!["PENDING", "QUOTED"].includes(rfq.status)) throw new UserError("Bu talep artık teklif kabul etmiyor.");
  if (v.validUntil < new Date()) throw new UserError("Geçerlilik tarihi bugünden sonra olmalıdır.", { validUntil: "Geçmiş tarih seçilemez." });
  const total = money(v.unitPrice * rfq.quantity);
  const fee = await prepareFee(u.company.id, "quoteFee");
  const quote = await db.$transaction(async (tx) => {
    await tx.quote.updateMany({ where: { requestId: rfq.id, supplierId: u.company.id, status: "SENT" }, data: { status: "WITHDRAWN" } });
    const q = await tx.quote.create({
      data: {
        requestId: rfq.id,
        supplierId: u.company.id,
        createdById: u.id,
        unitPrice: v.unitPrice,
        totalPrice: total,
        leadTimeDays: v.leadTimeDays,
        paymentTerms: v.paymentTerms,
        validUntil: v.validUntil,
        notes: v.notes,
      },
    });
    await tx.quoteRequest.update({ where: { id: rfq.id }, data: { status: "QUOTED" } });
    return q;
  });
  await notifyCompany(rfq.buyerId, "Yeni teklif aldınız", `${u.company.name}: ${rfq.title} – toplam ${formatTL(total)}`, `/firma/teklif-talepleri/${rfq.id}`);
  const feeMsg = await recordFee(fee, u.id, code("TK", quote.no));
  await audit(u, "quote.create", "Quote", quote.id, { requestId: rfq.id, total, fee: fee.amount });
  return `Teklifiniz (${code("TK", quote.no)}) alıcıya gönderildi.${feeMsg}`;
});

export const withdrawQuoteAction = action(async (fd) => {
  const u = await requireSupplier("quotes");
  const q = await db.quote.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id, status: "SENT" }, include: { request: true } });
  if (!q) throw new UserError("Teklif bulunamadı veya geri çekilemez.");
  await db.quote.update({ where: { id: q.id }, data: { status: "WITHDRAWN" } });
  const others = await db.quote.count({ where: { requestId: q.requestId, status: "SENT" } });
  if (!others && q.request.status === "QUOTED") await db.quoteRequest.update({ where: { id: q.requestId }, data: { status: "PENDING" } });
  await notifyCompany(q.request.buyerId, "Teklif geri çekildi", `${u.company.name} ${code("TK", q.no)} numaralı teklifini geri çekti.`, `/firma/teklif-talepleri/${q.requestId}`);
  await audit(u, "quote.withdraw", "Quote", q.id);
  return "Teklif geri çekildi.";
});

async function buyerQuote(buyerId: string, id: string) {
  const q = await db.quote.findFirst({ where: { id, request: { buyerId } }, include: { request: true, supplier: true } });
  if (!q) throw new UserError("Teklif bulunamadı.");
  return q;
}

export const acceptQuoteAction = action(async (fd) => {
  const u = await requireBuyer("rfq");
  assertApproved(u.company);
  const q = await buyerQuote(u.company.id, reqStr(fd, "id"));
  if (q.status !== "SENT") throw new UserError("Bu teklif artık yanıtlanamaz.");
  if (q.validUntil < new Date()) throw new UserError("Teklifin geçerlilik süresi dolmuş.");
  await db.$transaction([
    db.quote.update({ where: { id: q.id }, data: { status: "ACCEPTED", respondedAt: new Date() } }),
    db.quote.updateMany({ where: { requestId: q.requestId, id: { not: q.id }, status: "SENT" }, data: { status: "REJECTED", respondedAt: new Date() } }),
    db.quoteRequest.update({ where: { id: q.requestId }, data: { status: "ACCEPTED" } }),
  ]);
  await notifyCompany(q.supplierId, "Teklifiniz kabul edildi", `${u.company.name}, ${code("TK", q.no)} numaralı teklifinizi kabul etti.`, `/toptanci/verilen-teklifler`);
  await audit(u, "quote.accept", "Quote", q.id);
  return "Teklif kabul edildi. Şimdi siparişe dönüştürebilir veya numune talep edebilirsiniz.";
});

export const rejectQuoteAction = action(async (fd) => {
  const u = await requireBuyer("rfq");
  const q = await buyerQuote(u.company.id, reqStr(fd, "id"));
  if (q.status !== "SENT") throw new UserError("Bu teklif artık yanıtlanamaz.");
  await db.quote.update({ where: { id: q.id }, data: { status: "REJECTED", respondedAt: new Date() } });
  const others = await db.quote.count({ where: { requestId: q.requestId, status: "SENT" } });
  if (!others) await db.quoteRequest.update({ where: { id: q.requestId }, data: { status: "REJECTED" } });
  await notifyCompany(q.supplierId, "Teklifiniz reddedildi", `${code("TK", q.no)}${str(fd, "reason") ? ` – Gerekçe: ${str(fd, "reason")}` : ""}`, `/toptanci/verilen-teklifler`);
  await audit(u, "quote.reject", "Quote", q.id, { reason: str(fd, "reason") });
  return "Teklif reddedildi.";
});

/** Kabul edilmiş tekliften vazgeçme (risk değerlendirmesinde sinyal olarak kullanılır). */
export const cancelAcceptedQuoteAction = action(async (fd) => {
  const u = await requireBuyer("rfq");
  const q = await buyerQuote(u.company.id, reqStr(fd, "id"));
  if (q.status !== "ACCEPTED") throw new UserError("Yalnızca kabul edilmiş tekliflerden vazgeçilebilir.");
  const reason = str(fd, "reason");
  if (reason.length < 10) throw new UserError("Lütfen vazgeçme gerekçesini en az 10 karakterle açıklayın.", { reason: "Gerekçe en az 10 karakter olmalı." });
  await db.$transaction([
    db.quote.update({ where: { id: q.id }, data: { status: "REJECTED", buyerCancelledAt: new Date(), buyerCancelReason: reason } }),
    db.quoteRequest.update({ where: { id: q.requestId }, data: { status: "REJECTED" } }),
  ]);
  await notifyCompany(q.supplierId, "Alıcı kabul ettiği tekliften vazgeçti", `${code("TK", q.no)} – ${reason}`, `/toptanci/verilen-teklifler`);
  await audit(u, "quote.cancel_after_accept", "Quote", q.id, { reason });
  return "Tekliften vazgeçildi.";
});

// ───────────────────────── Numune ─────────────────────────

export const createSampleAction = action(async (fd) => {
  const u = await requireBuyer("samples");
  assertApproved(u.company);
  const v = parse("sample", fd);
  const p = await db.product.findFirst({ where: { id: v.productId, status: "ACTIVE", supplier: { status: "APPROVED" } } });
  if (!p) throw new UserError("Ürün bulunamadı.");
  const open = await db.sampleRequest.count({ where: { buyerId: u.company.id, productId: p.id, status: { in: ["CREATED", "IN_REVIEW", "APPROVED", "SHIPPED"] } } });
  if (open) throw new UserError("Bu ürün için devam eden bir numune talebiniz zaten var.");
  const s = await db.sampleRequest.create({
    data: { buyerId: u.company.id, supplierId: p.supplierId, productId: p.id, createdById: u.id, quantity: v.quantity, address: v.address, notes: v.notes },
  });
  await notifyCompany(p.supplierId, "Yeni numune talebi", `${u.company.name}: ${p.name} (${v.quantity} ${p.unit})`, `/toptanci/numuneler/${s.id}`);
  await audit(u, "sample.create", "SampleRequest", s.id);
  await flash(`Numune talebiniz (${code("NT", s.no)}) oluşturuldu.`);
  redirect(`/firma/numuneler/${s.id}`);
});

const SAMPLE_SUPPLIER: Partial<Record<SampleStatus, SampleStatus[]>> = {
  CREATED: ["IN_REVIEW", "APPROVED", "REJECTED"],
  IN_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["SHIPPED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["FEEDBACK_PENDING"],
};

export const supplierSampleAction = action(async (fd) => {
  const u = await requireSupplier("samples");
  const to = reqStr(fd, "to") as SampleStatus;
  const s = await db.sampleRequest.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id }, include: { product: true } });
  if (!s) throw new UserError("Numune talebi bulunamadı.");
  if (!SAMPLE_SUPPLIER[s.status]?.includes(to)) throw new UserError("Bu durum geçişi yapılamaz.");
  const reason = str(fd, "reason");
  if (to === "REJECTED" && reason.length < 5) throw new UserError("Ret gerekçesi zorunludur.", { reason: "Gerekçe girin." });
  if (to === "SHIPPED" && !reason) throw new UserError("Kargo / takip bilgisi zorunludur.", { reason: "Takip bilgisini girin." });
  await db.sampleRequest.update({
    where: { id: s.id },
    data: { status: to, ...(to === "REJECTED" || to === "APPROVED" ? { supplierNote: reason || null } : {}), ...(to === "SHIPPED" ? { trackingInfo: reason } : {}) },
  });
  await notifyCompany(s.buyerId, `Numune talebi: ${labelOf(SAMPLE_STATUS, to)}`, `${code("NT", s.no)} – ${s.product.name}${reason ? ` – ${reason}` : ""}`, `/firma/numuneler/${s.id}`);
  await audit(u, "sample.status", "SampleRequest", s.id, { from: s.status, to });
  return `Numune talebi "${labelOf(SAMPLE_STATUS, to)}" olarak güncellendi.`;
});

export const buyerSampleDeliveredAction = action(async (fd) => {
  const u = await requireBuyer("samples");
  const s = await db.sampleRequest.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: "SHIPPED" } });
  if (!s) throw new UserError("Numune bulunamadı veya bu aşamada teslim alınamaz.");
  await db.sampleRequest.update({ where: { id: s.id }, data: { status: "DELIVERED" } });
  await notifyCompany(s.supplierId, "Numune teslim alındı", code("NT", s.no), `/toptanci/numuneler/${s.id}`);
  await audit(u, "sample.delivered", "SampleRequest", s.id);
  return "Teslim alındı olarak işaretlendi. Lütfen geri bildiriminizi paylaşın.";
});

export const sampleFeedbackAction = action(async (fd) => {
  const u = await requireBuyer("samples");
  const v = parse("sampleFeedback", fd);
  const s = await db.sampleRequest.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: { in: ["DELIVERED", "FEEDBACK_PENDING"] } } });
  if (!s) throw new UserError("Numune bulunamadı veya bu aşamada geri bildirim verilemez.");
  await db.sampleRequest.update({ where: { id: s.id }, data: { status: "COMPLETED", feedback: v.feedback, feedbackRating: v.feedbackRating } });
  await notifyCompany(s.supplierId, "Numune geri bildirimi alındı", `${code("NT", s.no)} – ${v.feedbackRating}/5`, `/toptanci/numuneler/${s.id}`);
  await audit(u, "sample.feedback", "SampleRequest", s.id);
  return "Geri bildiriminiz iletildi. Teşekkürler!";
});

// ───────────────────────── Sipariş ─────────────────────────

export const createOrderFromQuoteAction = action(async (fd) => {
  const u = await requireBuyer("orders");
  assertApproved(u.company);
  const v = parse("order", fd);
  const q = await db.quote.findFirst({
    where: { id: reqStr(fd, "quoteId"), status: "ACCEPTED", request: { buyerId: u.company.id } },
    include: { request: { include: { product: true } } },
  });
  if (!q) throw new UserError("Kabul edilmiş teklif bulunamadı.");
  const fee = await prepareFee(u.company.id, "orderCreateFee");
  const unitPrice = toNum(q.unitPrice);
  const order = await db.$transaction(async (tx) => {
    const o = await tx.order.create({
      data: {
        buyerId: u.company.id,
        supplierId: q.supplierId,
        productId: q.request.productId,
        quoteId: q.id,
        createdById: u.id,
        productName: q.request.product?.name ?? q.request.title,
        quantity: v.quantity,
        unit: q.request.unit,
        unitPrice,
        totalAmount: money(unitPrice * v.quantity),
        deliveryAddress: v.deliveryAddress,
        estimatedDelivery: v.estimatedDelivery ?? new Date(Date.now() + q.leadTimeDays * 864e5),
        paymentTerms: v.paymentTerms,
        notes: v.notes,
        status: "PENDING_APPROVAL",
        events: { create: [{ status: "CREATED", actorName: u.name }, { status: "PENDING_APPROVAL", actorName: "Sistem" }] },
      },
    });
    await tx.quote.update({ where: { id: q.id }, data: { status: "CONVERTED" } });
    await tx.quoteRequest.update({ where: { id: q.requestId }, data: { status: "CONVERTED" } });
    return o;
  });
  await notifyCompany(q.supplierId, "Yeni sipariş", `${u.company.name} – ${code("SP", order.no)} – ${formatTL(order.totalAmount)}`, `/toptanci/siparisler/${order.id}`);
  const feeMsg = await recordFee(fee, u.id, code("SP", order.no));
  await audit(u, "order.create", "Order", order.id, { quoteId: q.id, fee: fee.amount });
  await flash(`Sipariş (${code("SP", order.no)}) oluşturuldu ve tedarikçi onayına gönderildi.${feeMsg}`);
  redirect(`/firma/siparisler/${order.id}`);
});

export const createOrderFromBidAction = action(async (fd) => {
  const u = await requireBuyer("orders");
  assertApproved(u.company);
  const v = parse("order", fd);
  const bid = await db.tenderBid.findFirst({
    // Kazanan teklif bu alıcıya ait olmalı; satıcı ihaleyi açan toptancıdır.
    where: { id: reqStr(fd, "bidId"), status: "WON", bidderId: u.company.id, tender: { status: "AWARDED" }, order: null },
    include: { tender: true },
  });
  if (!bid) throw new UserError("Kazanan ihale teklifi bulunamadı veya zaten siparişe dönüştürülmüş.");
  if (v.quantity > bid.quantity) throw new UserError(`Kazandığınız miktar ${bid.quantity} ${bid.tender.unit}; daha fazlası için sipariş oluşturulamaz.`, { quantity: `En fazla ${bid.quantity}.` });
  const fee = await prepareFee(u.company.id, "orderCreateFee");
  const unitPrice = toNum(bid.unitPrice);
  const order = await db.order.create({
    data: {
      buyerId: u.company.id,
      supplierId: bid.tender.ownerId,
      tenderBidId: bid.id,
      createdById: u.id,
      productName: bid.tender.title,
      quantity: v.quantity,
      unit: bid.tender.unit,
      unitPrice,
      totalAmount: money(unitPrice * v.quantity),
      deliveryAddress: v.deliveryAddress,
      estimatedDelivery: v.estimatedDelivery ?? bid.tender.estimatedDelivery ?? new Date(Date.now() + (bid.leadTimeDays ?? 14) * 864e5),
      paymentTerms: v.paymentTerms,
      notes: v.notes,
      status: "PENDING_APPROVAL",
      events: { create: [{ status: "CREATED", actorName: u.name, note: `İhale ${code("IH", bid.tender.no)} sonucu` }, { status: "PENDING_APPROVAL", actorName: "Sistem" }] },
    },
  });
  await notifyCompany(bid.tender.ownerId, "İhale sonucu sipariş oluşturuldu", `${code("SP", order.no)} – ${formatTL(order.totalAmount)}`, `/toptanci/siparisler/${order.id}`);
  const feeMsg = await recordFee(fee, u.id, code("SP", order.no));
  await audit(u, "order.create_from_tender", "Order", order.id, { bidId: bid.id, fee: fee.amount });
  await flash(`Sipariş (${code("SP", order.no)}) oluşturuldu.${feeMsg}`);
  redirect(`/firma/siparisler/${order.id}`);
});

type Actor = "BUYER" | "SUPPLIER";
const ORDER_FLOW: Record<Actor, Partial<Record<OrderStatus, OrderStatus[]>>> = {
  SUPPLIER: {
    PENDING_APPROVAL: ["APPROVED", "CANCELLED"],
    APPROVED: ["PREPARING", "DISPUTED"],
    PREPARING: ["SHIPPED", "DISPUTED"],
    SHIPPED: ["DELIVERED", "DISPUTED"],
    DELIVERED: ["DISPUTED"],
  },
  BUYER: {
    PENDING_APPROVAL: ["CANCELLED"],
    APPROVED: ["CANCELLED", "DISPUTED"],
    PREPARING: ["DISPUTED"],
    SHIPPED: ["COMPLETED", "DISPUTED"],
    DELIVERED: ["COMPLETED", "DISPUTED"],
  },
};
const REASON_REQUIRED: OrderStatus[] = ["CANCELLED", "DISPUTED"];

export const orderTransitionAction = action(async (fd) => {
  const u = await requireCompanyUser("orders");
  const actor: Actor = isBuyerRole(u.role) ? "BUYER" : "SUPPLIER";
  const to = reqStr(fd, "to") as OrderStatus;
  const o = await db.order.findFirst({
    where: { id: reqStr(fd, "id"), ...(actor === "BUYER" ? { buyerId: u.company.id } : { supplierId: u.company.id }) },
  });
  if (!o) throw new UserError("Sipariş bulunamadı.");
  if (!ORDER_FLOW[actor][o.status]?.includes(to)) throw new UserError(`Sipariş "${labelOf(ORDER_STATUS, o.status)}" durumundayken bu işlem yapılamaz.`);
  const reason = str(fd, "reason");
  if (REASON_REQUIRED.includes(to) && reason.length < 10) throw new UserError("Lütfen gerekçeyi en az 10 karakterle açıklayın.", { reason: "Gerekçe en az 10 karakter olmalı." });
  if (to === "SHIPPED" && !reason) throw new UserError("Kargo firması ve takip numarası zorunludur.", { reason: "Takip bilgisini girin." });
  await db.order.update({
    where: { id: o.id },
    data: {
      status: to,
      ...(to === "SHIPPED" ? { trackingInfo: reason } : {}),
      ...(to === "CANCELLED" ? { cancelReason: reason, cancelledBy: actor } : {}),
      events: { create: { status: to, note: reason || null, actorName: `${u.name} (${u.company.name})` } },
    },
  });
  const other = actor === "BUYER" ? o.supplierId : o.buyerId;
  const otherBase = actor === "BUYER" ? "/toptanci" : "/firma";
  await notifyCompany(other, `Sipariş ${code("SP", o.no)}: ${labelOf(ORDER_STATUS, to)}`, reason || undefined, `${otherBase}/siparisler/${o.id}`);
  if (to === "DISPUTED") await notifyAdmins("Sipariş uyuşmazlığı bildirildi", `${code("SP", o.no)} – ${reason}`, `/admin/siparisler/${o.id}`);
  await audit(u, "order.status", "Order", o.id, { from: o.status, to, reason });
  return `Sipariş "${labelOf(ORDER_STATUS, to)}" olarak güncellendi.`;
});

/** Admin uyuşmazlık çözümü / müdahale. */
export const adminOrderResolveAction = action(async (fd) => {
  const u = await requireAdmin("trade.manage");
  const to = reqStr(fd, "to") as OrderStatus;
  if (!["COMPLETED", "CANCELLED", "APPROVED"].includes(to)) throw new UserError("Geçersiz durum.");
  const reason = reqStr(fd, "reason", "Açıklama");
  const o = await db.order.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!o) throw new UserError("Sipariş bulunamadı.");
  await db.order.update({
    where: { id: o.id },
    data: { status: to, ...(to === "CANCELLED" ? { cancelReason: reason, cancelledBy: "ADMIN" } : {}), events: { create: { status: to, note: `ISAGI müdahalesi: ${reason}`, actorName: "ISAGI Yönetim" } } },
  });
  for (const [cid, base] of [[o.buyerId, "/firma"], [o.supplierId, "/toptanci"]] as const)
    await notifyCompany(cid, `Sipariş ${code("SP", o.no)} ISAGI tarafından güncellendi`, reason, `${base}/siparisler/${o.id}`);
  await audit(u, "admin.order.resolve", "Order", o.id, { from: o.status, to, reason });
  return "Sipariş güncellendi.";
});

export const reviewOrderAction = action(async (fd) => {
  const u = await requireBuyer("orders");
  const v = parse("review", fd);
  const o = await db.order.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: "COMPLETED", review: null } });
  if (!o) throw new UserError("Değerlendirilebilecek tamamlanmış sipariş bulunamadı.");
  await db.review.create({ data: { orderId: o.id, buyerId: u.company.id, supplierId: o.supplierId, rating: v.rating, comment: v.comment } });
  const agg = await db.review.aggregate({ where: { supplierId: o.supplierId }, _avg: { rating: true }, _count: true });
  await db.company.update({ where: { id: o.supplierId }, data: { rating: agg._avg.rating ?? 0, ratingCount: agg._count } });
  await notifyCompany(o.supplierId, "Yeni değerlendirme", `${code("SP", o.no)} için ${v.rating}/5 puan aldınız.`, `/toptanci/siparisler/${o.id}`);
  await audit(u, "order.review", "Order", o.id, { rating: v.rating });
  return "Değerlendirmeniz kaydedildi.";
});

// ───────────────────────── Mesajlaşma ─────────────────────────

export const startConversationAction = action(async (fd) => {
  const u = await requireBuyer("messages");
  const v = parse("newConversation", fd);
  const supplier = await db.company.findFirst({ where: { id: v.supplierId, type: "SUPPLIER", status: "APPROVED" } });
  if (!supplier) throw new UserError("Tedarikçi bulunamadı.");
  const conv = await db.conversation.create({
    data: {
      buyerId: u.company.id,
      supplierId: supplier.id,
      subject: v.subject,
      messages: { create: { senderId: u.id, senderCompanyId: u.company.id, body: v.body } },
    },
  });
  await notifyCompany(supplier.id, "Yeni mesaj", `${u.company.name}: ${v.subject}`, `/toptanci/mesajlar/${conv.id}`);
  await flash("Mesajınız gönderildi.");
  redirect(`/firma/mesajlar/${conv.id}`);
});

export const sendMessageAction = action(async (fd) => {
  const u = await requireCompanyUser("messages");
  const v = parse("message", fd);
  const conv = await db.conversation.findFirst({ where: { id: reqStr(fd, "conversationId"), OR: [{ buyerId: u.company.id }, { supplierId: u.company.id }] } });
  if (!conv) throw new UserError("Konuşma bulunamadı.");
  await db.$transaction([
    db.message.create({ data: { conversationId: conv.id, senderId: u.id, senderCompanyId: u.company.id, body: v.body } }),
    db.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: new Date() } }),
  ]);
  const toBuyer = conv.supplierId === u.company.id;
  await notifyCompany(toBuyer ? conv.buyerId : conv.supplierId, "Yeni mesaj", `${u.company.name}: ${v.body.slice(0, 80)}`, `${toBuyer ? "/firma" : "/toptanci"}/mesajlar/${conv.id}`);
  return "Mesaj gönderildi.";
});
