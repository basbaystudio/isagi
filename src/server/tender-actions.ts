"use server";
/**
 * İhale modülü — kapalı teklif usulü.
 * Tedarikçiler yalnızca kendi tekliflerini görür; alıcı teklifleri son tarihten (veya erken kapatmadan) sonra görür.
 * Kazanan alıcı tarafından çok kriterli değerlendirmeyle seçilir; en düşük fiyat otomatik kazanmaz.
 */
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { action, flash, parse, reqStr, str } from "@/lib/action";
import { assertApproved, requireAdmin, requireBuyer, requireSupplier } from "@/lib/auth";
import { audit, notifyCompany } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { code } from "@/lib/format";
import { assertLimit } from "@/lib/subscription";
import { isFilled, saveUpload } from "@/lib/storage";
import { prepareFee, recordFee } from "@/lib/fees";

export const createTenderAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  assertApproved(u.company);
  const v = parse("tender", fd);
  if (v.deadline <= new Date()) throw new UserError("Son katılım tarihi ileri bir tarih olmalıdır.", { deadline: "İleri bir tarih seçin." });
  if (v.estimatedDelivery && v.estimatedDelivery < v.deadline)
    throw new UserError("Tahmini teslimat tarihi son katılım tarihinden önce olamaz.", { estimatedDelivery: "Son katılım tarihinden sonra olmalı." });
  const cat = await db.category.findFirst({ where: { id: v.categoryId, isActive: true } });
  if (!cat) throw new UserError("Kategori bulunamadı.");
  const active = await db.tender.count({ where: { buyerId: u.company.id, status: { in: ["OPEN", "EVALUATION"] } } });
  await assertLimit(u.company.id, "maxActiveTenders", active);
  const fee = await prepareFee(u.company.id, "tenderCreateFee");

  const files = fd.getAll("attachments").filter(isFilled);
  if (files.length > 5) throw new UserError("En fazla 5 ek dosya yükleyebilirsiniz.");
  const stored = [];
  for (const f of files)
    stored.push(await saveUpload(f, { purpose: "TENDER_ATTACHMENT", visibility: "AUTHENTICATED", ownerCompanyId: u.company.id, uploadedById: u.id, accept: ["document", "image"] }));

  const t = await db.tender.create({
    data: {
      buyerId: u.company.id,
      createdById: u.id,
      title: v.title,
      categoryId: v.categoryId,
      description: v.description,
      specs: v.specs,
      quantity: v.quantity,
      unit: v.unit,
      deliveryRegion: v.deliveryRegion,
      deadline: new Date(v.deadline.getTime() + 11 * 3600e3 + 59 * 60e3), // gün sonu 23:59 (TR)
      estimatedDelivery: v.estimatedDelivery,
      paymentTerms: v.paymentTerms,
      specialTerms: v.specialTerms,
      attachments: { create: stored.map((s) => ({ fileId: s.id })) },
    },
  });
  // İlgili kategoride ürünü olan onaylı tedarikçilere bildirim
  const parentId = cat.parentId ?? cat.id;
  const suppliers = await db.company.findMany({
    where: { type: "SUPPLIER", status: "APPROVED", products: { some: { status: "ACTIVE", category: { OR: [{ id: parentId }, { parentId }] } } } },
    select: { id: true },
  });
  for (const s of suppliers) await notifyCompany(s.id, "Kategorinizde yeni ihale", `${code("IH", t.no)} – ${t.title}`, `/toptanci/ihaleler/${t.id}`);
  const feeMsg = await recordFee(fee, u.id, code("IH", t.no));
  await audit(u, "tender.create", "Tender", t.id, { fee: fee.amount });
  await flash(`İhale (${code("IH", t.no)}) yayınlandı. ${suppliers.length} tedarikçiye bildirim gönderildi.${feeMsg}`);
  redirect(`/firma/ihaleler/${t.id}`);
});

export const closeTenderEarlyAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  const t = await db.tender.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: "OPEN" }, include: { _count: { select: { bids: true } } } });
  if (!t) throw new UserError("İhale bulunamadı veya teklife açık değil.");
  if (!t._count.bids) throw new UserError("Henüz teklif gelmediği için ihale erken kapatılamaz.");
  await db.tender.update({ where: { id: t.id }, data: { status: "EVALUATION", deadline: new Date() } });
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id, status: "SUBMITTED" } });
  for (const b of bids) await notifyCompany(b.supplierId, "İhale teklife kapandı", `${code("IH", t.no)} değerlendirme aşamasına geçti.`, `/toptanci/ihaleler/${t.id}`);
  await audit(u, "tender.close_early", "Tender", t.id);
  return "İhale teklife kapatıldı. Teklifleri karşılaştırabilirsiniz.";
});

export const awardTenderAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  const t = await db.tender.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: "EVALUATION" } });
  if (!t) throw new UserError("İhale değerlendirme aşamasında değil.");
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
      b.supplierId,
      b.id === bid.id ? "Tebrikler! İhaleyi kazandınız" : "İhale sonuçlandı",
      `${code("IH", t.no)} – ${t.title}`,
      `/toptanci/ihaleler/${t.id}`,
    );
  await audit(u, "tender.award", "Tender", t.id, { bidId: bid.id, note });
  return "Kazanan teklif belirlendi. Şimdi sipariş oluşturabilirsiniz.";
});

export const cancelTenderAction = action(async (fd) => {
  const u = await requireBuyer("tenders");
  const t = await db.tender.findFirst({ where: { id: reqStr(fd, "id"), buyerId: u.company.id, status: { in: ["OPEN", "EVALUATION"] } } });
  if (!t) throw new UserError("İhale bulunamadı veya iptal edilemez.");
  const reason = str(fd, "reason");
  if (reason.length < 10) throw new UserError("İptal gerekçesi en az 10 karakter olmalıdır.", { reason: "Gerekçe girin." });
  await db.tender.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelReason: reason } });
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id } });
  for (const b of bids) await notifyCompany(b.supplierId, "İhale iptal edildi", `${code("IH", t.no)} – ${reason}`, `/toptanci/ihaleler/${t.id}`);
  await audit(u, "tender.cancel", "Tender", t.id, { reason });
  return "İhale iptal edildi.";
});

export const adminCancelTenderAction = action(async (fd) => {
  const u = await requireAdmin("trade.manage");
  const t = await db.tender.findFirst({ where: { id: reqStr(fd, "id"), status: { in: ["OPEN", "EVALUATION"] } } });
  if (!t) throw new UserError("İhale bulunamadı veya iptal edilemez.");
  const reason = reqStr(fd, "reason", "Gerekçe");
  await db.tender.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelReason: `ISAGI: ${reason}` } });
  await notifyCompany(t.buyerId, "İhaleniz ISAGI tarafından iptal edildi", reason, `/firma/ihaleler/${t.id}`);
  const bids = await db.tenderBid.findMany({ where: { tenderId: t.id } });
  for (const b of bids) await notifyCompany(b.supplierId, "İhale iptal edildi", `${code("IH", t.no)} – ${reason}`, `/toptanci/ihaleler/${t.id}`);
  await audit(u, "admin.tender.cancel", "Tender", t.id, { reason });
  return "İhale iptal edildi.";
});

export const submitBidAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  assertApproved(u.company);
  const v = parse("bid", fd);
  const t = await db.tender.findFirst({ where: { id: v.tenderId, status: "OPEN" } });
  if (!t || t.deadline < new Date()) throw new UserError("İhale teklife açık değil.");
  if (t.buyerId === u.company.id) throw new UserError("Kendi ihalenize teklif veremezsiniz.");
  const total = Math.round(v.unitPrice * t.quantity * 100) / 100;
  const data = { unitPrice: v.unitPrice, totalPrice: total, leadTimeDays: v.leadTimeDays, productSpecs: v.productSpecs, paymentTerms: v.paymentTerms, notes: v.notes, status: "SUBMITTED" as const, createdById: u.id };
  const existing = await db.tenderBid.findUnique({ where: { tenderId_supplierId: { tenderId: t.id, supplierId: u.company.id } } });
  // İşlem ücreti yalnızca ilk teklifte alınır; güncellemeler ücretsizdir.
  const fee = existing ? null : await prepareFee(u.company.id, "tenderBidFee");
  const bid = existing
    ? await db.tenderBid.update({ where: { id: existing.id }, data })
    : await db.tenderBid.create({ data: { ...data, tenderId: t.id, supplierId: u.company.id } });
  if (!existing) await notifyCompany(t.buyerId, "İhalenize yeni teklif geldi", `${code("IH", t.no)} – ${t.title} (teklif detayları son tarihten sonra görünür)`, `/firma/ihaleler/${t.id}`);
  const feeMsg = fee ? await recordFee(fee, u.id, code("IH", t.no)) : "";
  await audit(u, existing ? "tender.bid_update" : "tender.bid", "TenderBid", bid.id, { tenderId: t.id, fee: fee?.amount ?? 0 });
  return existing ? "Teklifiniz güncellendi." : `Teklifiniz kapalı zarf olarak iletildi.${feeMsg}`;
});

export const withdrawBidAction = action(async (fd) => {
  const u = await requireSupplier("tenders");
  const bid = await db.tenderBid.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id, status: "SUBMITTED", tender: { status: "OPEN" } } });
  if (!bid) throw new UserError("Teklif bulunamadı veya geri çekilemez.");
  await db.tenderBid.update({ where: { id: bid.id }, data: { status: "WITHDRAWN" } });
  await audit(u, "tender.bid_withdraw", "TenderBid", bid.id);
  return "Teklifiniz geri çekildi.";
});
