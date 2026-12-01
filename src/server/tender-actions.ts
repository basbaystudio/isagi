"use server";
/**
 * İhale modülü — kapalı teklif usulü.
 * İhaleyi TOPTANCI (satıcı) açar: satmak istediği ürün partisini ilan eder.
 * ALICI FİRMALAR ihaleye kapalı zarf teklif verir (alım fiyatı ve miktar); birbirlerinin tekliflerini göremezler.
 * Toptancı teklifleri son tarihten (veya erken kapatmadan) sonra görür ve kazananı gerekçesiyle seçer;
 * en yüksek fiyat otomatik kazanmaz. Kazanan alıcı siparişi oluşturur.
 */
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { action, flash, parse, reqStr, str } from "@/lib/action";
import { assertApproved, requireAdmin, requireBuyer, requireSupplier } from "@/lib/auth";
import { audit, notifyCompany } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { code, formatTL } from "@/lib/format";
import { assertLimit } from "@/lib/subscription";
import { isFilled, saveUpload } from "@/lib/storage";
import { prepareFee, recordFee } from "@/lib/fees";

// ───────── Toptancı: ihale açma ve yönetme ─────────

export const createTenderAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  assertApproved(u.company);
  const v = parse("tender", fd);
  if (v.deadline <= new Date()) throw new UserError("Son katılım tarihi ileri bir tarih olmalıdır.", { deadline: "İleri bir tarih seçin." });
  if (v.estimatedDelivery && v.estimatedDelivery < v.deadline)
    throw new UserError("Tahmini sevk tarihi son katılım tarihinden önce olamaz.", { estimatedDelivery: "Son katılım tarihinden sonra olmalı." });
  const cat = await db.category.findFirst({ where: { id: v.categoryId, isActive: true }, include: { parent: true } });
  if (!cat) throw new UserError("Kategori bulunamadı.");
  const active = await db.tender.count({ where: { ownerId: u.company.id, status: { in: ["OPEN", "EVALUATION"] } } });
  await assertLimit(u.company.id, "maxActiveTenders", active);
  const fee = await prepareFee(u.company.id, "tenderCreateFee");

  const files = fd.getAll("attachments").filter(isFilled);
  if (files.length > 5) throw new UserError("En fazla 5 ek dosya yükleyebilirsiniz.");
  const stored = [];
  for (const f of files)
    stored.push(await saveUpload(f, { purpose: "TENDER_ATTACHMENT", visibility: "AUTHENTICATED", ownerCompanyId: u.company.id, uploadedById: u.id, accept: ["document", "image"] }));

  const t = await db.tender.create({
    data: {
      ownerId: u.company.id,
      createdById: u.id,
      title: v.title,
      categoryId: v.categoryId,
      description: v.description,
      specs: v.specs,
      quantity: v.quantity,
      unit: v.unit,
      startPrice: v.startPrice,
      deliveryRegion: v.deliveryRegion,
      deadline: new Date(v.deadline.getTime() + 11 * 3600e3 + 59 * 60e3), // gün sonu 23:59 (TR)
      estimatedDelivery: v.estimatedDelivery,
      paymentTerms: v.paymentTerms,
      specialTerms: v.specialTerms,
      attachments: { create: stored.map((s) => ({ fileId: s.id })) },
    },
  });
  // Faaliyet alanı bu kategoriyle eşleşen onaylı alıcı firmalara bildirim
  const mainName = cat.parent?.name ?? cat.name;
  const buyers = await db.company.findMany({ where: { type: "BUYER", status: "APPROVED", sectors: { has: mainName } }, select: { id: true } });
  for (const b of buyers) await notifyCompany(b.id, "İlgilendiğiniz kategoride yeni ihale", `${u.company.name}: ${t.title} (${t.quantity} ${t.unit})`, `/firma/ihaleler/${t.id}`);
  const feeMsg = await recordFee(fee, u.id, code("IH", t.no));
  await audit(u, "tender.create", "Tender", t.id, { fee: fee.amount });
  await flash(`İhale (${code("IH", t.no)}) yayınlandı. ${buyers.length} alıcı firmaya bildirim gönderildi.${feeMsg}`);
  redirect(`/toptanci/ihaleler/${t.id}`);
});

async function ownTender(ownerId: string, id: string) {
  const t = await db.tender.findFirst({ where: { id, ownerId } });
  if (!t) throw new UserError("İhale bulunamadı.");
  return t;
}

export const closeTenderEarlyAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  const t = await ownTender(u.company.id, reqStr(fd, "id"));
  if (t.status !== "OPEN") throw new UserError("İhale teklife açık değil.");
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id, status: "SUBMITTED" } });
  if (!bids.length) throw new UserError("Henüz teklif gelmediği için ihale erken kapatılamaz.");
  await db.tender.update({ where: { id: t.id }, data: { status: "EVALUATION", deadline: new Date() } });
  for (const b of bids) await notifyCompany(b.bidderId, "İhale teklife kapandı", `${code("IH", t.no)} değerlendirme aşamasına geçti.`, `/firma/ihaleler/${t.id}`);
  await audit(u, "tender.close_early", "Tender", t.id);
  return "İhale teklife kapatıldı. Teklifleri karşılaştırabilirsiniz.";
});

export const awardTenderAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  const t = await ownTender(u.company.id, reqStr(fd, "id"));
  if (t.status !== "EVALUATION") throw new UserError("İhale değerlendirme aşamasında değil.");
  const bid = await db.tenderBid.findFirst({ where: { id: reqStr(fd, "bidId"), tenderId: t.id, status: "SUBMITTED" } });
  if (!bid) throw new UserError("Teklif bulunamadı.");
  const note = str(fd, "reason");
  if (note.length < 10) throw new UserError("Lütfen kazanan seçim gerekçenizi en az 10 karakterle yazın.", { reason: "Gerekçe en az 10 karakter olmalı." });
  await db.$transaction([
    db.tenderBid.update({ where: { id: bid.id }, data: { status: "WON" } }),
    db.tenderBid.updateMany({ where: { tenderId: t.id, id: { not: bid.id }, status: "SUBMITTED" }, data: { status: "LOST" } }),
    db.tender.update({ where: { id: t.id }, data: { status: "AWARDED", awardedBidId: bid.id, awardNote: note } }),
  ]);
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id } });
  for (const b of bids)
    await notifyCompany(
      b.bidderId,
      b.id === bid.id ? "Tebrikler! İhaleyi kazandınız — siparişinizi oluşturun" : "İhale sonuçlandı",
      `${code("IH", t.no)} – ${t.title}`,
      `/firma/ihaleler/${t.id}`,
    );
  await audit(u, "tender.award", "Tender", t.id, { bidId: bid.id, note });
  return "Kazanan teklif belirlendi. Alıcı firma siparişi oluşturduğunda bildirim alacaksınız.";
});

export const cancelTenderAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  const t = await ownTender(u.company.id, reqStr(fd, "id"));
  if (!["OPEN", "EVALUATION"].includes(t.status)) throw new UserError("İhale iptal edilemez.");
  const reason = str(fd, "reason");
  if (reason.length < 10) throw new UserError("İptal gerekçesi en az 10 karakter olmalıdır.", { reason: "Gerekçe girin." });
  await db.tender.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelReason: reason } });
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id } });
  for (const b of bids) await notifyCompany(b.bidderId, "İhale iptal edildi", `${code("IH", t.no)} – ${reason}`, `/firma/ihaleler/${t.id}`);
  await audit(u, "tender.cancel", "Tender", t.id, { reason });
  return "İhale iptal edildi.";
});

export const adminCancelTenderAction = action(async (fd) => {
  const u = await requireAdmin("trade.manage");
  const t = await db.tender.findFirst({ where: { id: reqStr(fd, "id"), status: { in: ["OPEN", "EVALUATION"] } } });
  if (!t) throw new UserError("İhale bulunamadı veya iptal edilemez.");
  const reason = reqStr(fd, "reason", "Gerekçe");
  await db.tender.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelReason: `ISAGI: ${reason}` } });
  await notifyCompany(t.ownerId, "İhaleniz ISAGI tarafından iptal edildi", reason, `/toptanci/ihaleler/${t.id}`);
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id } });
  for (const b of bids) await notifyCompany(b.bidderId, "İhale iptal edildi", `${code("IH", t.no)} – ${reason}`, `/firma/ihaleler/${t.id}`);
  await audit(u, "admin.tender.cancel", "Tender", t.id, { reason });
  return "İhale iptal edildi.";
});

// ───────── Alıcı firma: ihaleye teklif verme ─────────

export const submitBidAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  assertApproved(u.company);
  const v = parse("bid", fd);
  const t = await db.tender.findFirst({ where: { id: v.tenderId, status: "OPEN" } });
  if (!t || t.deadline < new Date()) throw new UserError("İhale teklife açık değil.");
  if (v.quantity > t.quantity) throw new UserError(`İhaledeki miktar ${t.quantity} ${t.unit}; daha fazlası için teklif veremezsiniz.`, { quantity: `En fazla ${t.quantity}.` });
  if (t.startPrice && v.unitPrice < Number(t.startPrice))
    throw new UserError(`Birim fiyat, ihalenin başlangıç fiyatından (${formatTL(t.startPrice)}) düşük olamaz.`, { unitPrice: `En az ${formatTL(t.startPrice)}.` });
  const total = Math.round(v.unitPrice * v.quantity * 100) / 100;
  const data = {
    unitPrice: v.unitPrice, quantity: v.quantity, totalPrice: total, leadTimeDays: v.leadTimeDays ?? null, productSpecs: v.productSpecs ?? null,
    paymentTerms: v.paymentTerms ?? null, notes: v.notes ?? null, status: "SUBMITTED" as const, createdById: u.id,
  };
  const existing = await db.tenderBid.findUnique({ where: { tenderId_bidderId: { tenderId: t.id, bidderId: u.company.id } } });
  // İşlem ücreti yalnızca ilk teklifte alınır; güncellemeler ücretsizdir.
  const fee = existing ? null : await prepareFee(u.company.id, "tenderBidFee");
  const bid = existing
    ? await db.tenderBid.update({ where: { id: existing.id }, data })
    : await db.tenderBid.create({ data: { ...data, tenderId: t.id, bidderId: u.company.id } });
  if (!existing) await notifyCompany(t.ownerId, "İhalenize yeni teklif geldi", `${code("IH", t.no)} – ${t.title} (teklif detayları son tarihten sonra görünür)`, `/toptanci/ihaleler/${t.id}`);
  const feeMsg = fee ? await recordFee(fee, u.id, code("IH", t.no)) : "";
  await audit(u, existing ? "tender.bid_update" : "tender.bid", "TenderBid", bid.id, { tenderId: t.id, fee: fee?.amount ?? 0 });
  return existing ? "Teklifiniz güncellendi." : `Teklifiniz kapalı zarf olarak iletildi.${feeMsg}`;
});

export const withdrawBidAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  const bid = await db.tenderBid.findFirst({ where: { id: reqStr(fd, "id"), bidderId: u.company.id, status: "SUBMITTED", tender: { status: "OPEN" } } });
  if (!bid) throw new UserError("Teklif bulunamadı veya geri çekilemez.");
  await db.tenderBid.update({ where: { id: bid.id }, data: { status: "WITHDRAWN" } });
  await audit(u, "tender.bid_withdraw", "TenderBid", bid.id);
  return "Teklifiniz geri çekildi.";
});
