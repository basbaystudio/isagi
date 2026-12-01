"use server";
/**
 * Süper Admin / admin personeli işlemleri.
 * Her işlem sunucu tarafında yetki kontrolünden geçer ve kritik işlemler audit log oluşturur.
 */
import crypto from "node:crypto";
import type { AdStatus, CompanyStatus, ComplaintStatus, Prisma, TicketStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { action, parse, reqStr, str } from "@/lib/action";
import { hashPassword, requireAdmin, requireSuperAdmin } from "@/lib/auth";
import { audit, notifyCompany } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { ADMIN_PERMISSIONS } from "@/lib/permissions";
import { code, formatTL, slugify, toNum } from "@/lib/format";
import { labelOf, COMPANY_STATUS, RISK_LEVEL } from "@/lib/labels";
import { companyBalance } from "@/lib/subscription";
import { isRangeAvailable } from "@/lib/ads";
import { syncPremium } from "@/lib/fees";

const tempPassword = () => `Isg-${crypto.randomBytes(6).toString("base64url")}9`;
const companyBase = (type: string) => (type === "BUYER" ? "/firma" : "/toptanci");

// ───────────────────────── Firma yönetimi ─────────────────────────

const COMPANY_FLOW: Record<CompanyStatus, CompanyStatus[]> = {
  NEW: ["IN_REVIEW", "DOCS_REQUESTED", "APPROVED", "REJECTED"],
  IN_REVIEW: ["DOCS_REQUESTED", "APPROVED", "REJECTED"],
  DOCS_REQUESTED: ["IN_REVIEW", "APPROVED", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  REJECTED: ["IN_REVIEW", "APPROVED"],
  SUSPENDED: ["APPROVED"],
};
const NOTE_REQUIRED: CompanyStatus[] = ["DOCS_REQUESTED", "REJECTED", "SUSPENDED"];

export const setCompanyStatusAction = action(async (fd) => {
  const u = await requireAdmin("companies.manage");
  const to = reqStr(fd, "to") as CompanyStatus;
  const note = str(fd, "reason");
  const c = await db.company.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!c) throw new UserError("Firma bulunamadı.");
  if (!COMPANY_FLOW[c.status]?.includes(to)) throw new UserError(`"${labelOf(COMPANY_STATUS, c.status)}" durumundan "${labelOf(COMPANY_STATUS, to)}" durumuna geçilemez.`);
  if (NOTE_REQUIRED.includes(to) && note.length < 5) throw new UserError("Bu işlem için açıklama zorunludur (firmaya iletilir).", { reason: "Açıklama girin." });
  await db.company.update({
    where: { id: c.id },
    data: {
      status: to,
      statusNote: note || null,
      ...(to === "APPROVED" && !c.approvedAt ? { approvedAt: new Date() } : {}),
      statusHistory: { create: { fromStatus: c.status, toStatus: to, note: note || null, actorId: u.id, actorName: u.name } },
    },
  });
  if (to === "SUSPENDED") {
    const users = await db.user.findMany({ where: { companyId: c.id }, select: { id: true } });
    await db.session.deleteMany({ where: { userId: { in: users.map((x) => x.id) } } });
  }
  const msg: Partial<Record<CompanyStatus, string>> = {
    APPROVED: c.status === "SUSPENDED" ? "Firma hesabınız yeniden aktifleştirildi." : "Tebrikler! Firmanız doğrulandı. Tüm ticari işlemleri kullanabilirsiniz.",
    DOCS_REQUESTED: "Firma doğrulaması için ek belge talep edildi.",
    REJECTED: "Firma başvurunuz reddedildi.",
    IN_REVIEW: "Firma başvurunuz incelemeye alındı.",
  };
  if (msg[to]) await notifyCompany(c.id, msg[to]!, note || undefined, `${companyBase(c.type)}/profil`);
  await audit(u, "admin.company.status", "Company", c.id, { from: c.status, to, note });
  return `Firma durumu "${labelOf(COMPANY_STATUS, to)}" olarak güncellendi.`;
});

// ───────────────────────── Kullanıcı yönetimi ─────────────────────────

async function targetUser(adminRole: string, id: string) {
  const t = await db.user.findUnique({ where: { id } });
  if (!t) throw new UserError("Kullanıcı bulunamadı.");
  if (t.role === "SUPER_ADMIN") throw new UserError("Süper Admin hesabı bu ekrandan değiştirilemez.");
  if (t.role === "ADMIN_STAFF" && adminRole !== "SUPER_ADMIN") throw new UserError("Admin personeli hesaplarını yalnızca Süper Admin yönetebilir.");
  return t;
}

export const toggleUserAction = action(async (fd) => {
  const u = await requireAdmin("users.manage");
  const t = await targetUser(u.role, reqStr(fd, "id"));
  await db.user.update({ where: { id: t.id }, data: { isActive: !t.isActive } });
  if (t.isActive) await db.session.deleteMany({ where: { userId: t.id } });
  await audit(u, t.isActive ? "admin.user.deactivate" : "admin.user.activate", "User", t.id, { email: t.email });
  return t.isActive ? "Kullanıcı pasife alındı ve oturumları sonlandırıldı." : "Kullanıcı aktifleştirildi.";
});

export const resetUserPasswordAction = action(async (fd) => {
  const u = await requireAdmin("users.manage");
  const t = await targetUser(u.role, reqStr(fd, "id"));
  const pw = tempPassword();
  await db.user.update({ where: { id: t.id }, data: { passwordHash: await hashPassword(pw), failedLogins: 0, lockedUntil: null } });
  await db.session.deleteMany({ where: { userId: t.id } });
  await audit(u, "admin.user.password_reset", "User", t.id, { email: t.email });
  return { message: `Geçici şifre: ${pw} — Bu şifre yalnızca bir kez gösterilir; kullanıcıya güvenli bir kanaldan iletin.` };
});

// ───────────────────────── Admin personeli (yalnızca Süper Admin) ─────────────────────────

const validPerms = (list: string[]) => list.filter((p) => p in ADMIN_PERMISSIONS);

export const createAdminStaffAction = action(async (fd) => {
  const u = await requireSuperAdmin();
  const v = parse("adminStaff", fd);
  if (await db.user.findUnique({ where: { email: v.email } })) throw new UserError("Bu e-posta kullanımda.", { email: "Bu e-posta kullanımda." });
  const pw = tempPassword();
  const s = await db.user.create({ data: { email: v.email, name: v.name, title: v.title, role: "ADMIN_STAFF", permissions: validPerms(v.permissions), passwordHash: await hashPassword(pw) } });
  await audit(u, "admin.staff.create", "User", s.id, { permissions: s.permissions });
  return { message: "Personel hesabı oluşturuldu.", data: { tempPassword: pw, email: v.email } };
});

export const updateAdminStaffAction = action(async (fd) => {
  const u = await requireSuperAdmin();
  const s = await db.user.findFirst({ where: { id: reqStr(fd, "id"), role: "ADMIN_STAFF" } });
  if (!s) throw new UserError("Personel bulunamadı.");
  const perms = validPerms(fd.getAll("permissions[]").map(String));
  await db.user.update({ where: { id: s.id }, data: { permissions: perms } });
  await audit(u, "admin.staff.permissions", "User", s.id, { before: s.permissions, after: perms });
  return "Yetkiler güncellendi.";
});

// ───────────────────────── Ürün yönetimi ─────────────────────────

export const removeProductAction = action(async (fd) => {
  const u = await requireAdmin("products.manage");
  const p = await db.product.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!p) throw new UserError("Ürün bulunamadı.");
  if (p.status === "REMOVED") {
    await db.product.update({ where: { id: p.id }, data: { status: "PASSIVE", removedNote: null } });
    await notifyCompany(p.supplierId, "Ürününüz yeniden düzenlenebilir", `${p.name} ISAGI tarafından geri alındı (pasif durumda).`, `/toptanci/urunler/${p.id}`);
    await audit(u, "admin.product.restore", "Product", p.id);
    return "Ürün geri alındı (pasif durumda).";
  }
  const reason = reqStr(fd, "reason", "Gerekçe");
  await db.product.update({ where: { id: p.id }, data: { status: "REMOVED", removedNote: reason } });
  await notifyCompany(p.supplierId, "Ürününüz yayından kaldırıldı", `${p.name}: ${reason}`, `/toptanci/urunler/${p.id}`);
  await audit(u, "admin.product.remove", "Product", p.id, { reason });
  return "Ürün yayından kaldırıldı.";
});

// ───────────────────────── Kategori yönetimi ─────────────────────────

const DEFAULT_SLOTS: [Prisma.AdSlotCreateManyInput["type"], string, number, number][] = [
  ["CATEGORY_TOP_BANNER", "Üst banner", 450, 1],
  ["CATEGORY_INLINE", "Kategori içi yatay alan", 250, 2],
  ["SPONSORED_PRODUCT", "Sponsorlu ürün", 150, 4],
  ["FEATURED_SUPPLIER", "Öne çıkan tedarikçi", 200, 3],
  ["FEATURED_PRODUCT_LIST", "Öne çıkarılmış ürün listesi", 120, 6],
];

export const saveCategoryAction = action(async (fd) => {
  const u = await requireAdmin("categories.manage");
  const v = parse("category", fd);
  const id = str(fd, "id");
  if (v.parentId) {
    const parent = await db.category.findFirst({ where: { id: v.parentId, parentId: null } });
    if (!parent) throw new UserError("Üst kategori bulunamadı (yalnızca 2 seviye desteklenir).");
    if (id === v.parentId) throw new UserError("Kategori kendisinin alt kategorisi olamaz.");
  }
  if (id) {
    const c = await db.category.findUnique({ where: { id }, include: { _count: { select: { children: true } } } });
    if (!c) throw new UserError("Kategori bulunamadı.");
    if (v.parentId && c._count.children) throw new UserError("Alt kategorisi olan bir ana kategori başka bir kategorinin altına taşınamaz.");
    await db.category.update({ where: { id }, data: { name: v.name, parentId: v.parentId ?? null, description: v.description ?? null, sortOrder: v.sortOrder, isActive: v.isActive } });
    await audit(u, "admin.category.update", "Category", id, { name: v.name });
    return "Kategori güncellendi.";
  }
  const parentSlug = v.parentId ? (await db.category.findUnique({ where: { id: v.parentId } }))!.slug + "-" : "";
  let slug = parentSlug + slugify(v.name);
  if (await db.category.findUnique({ where: { slug } })) slug += "-" + crypto.randomBytes(2).toString("hex");
  const c = await db.category.create({ data: { name: v.name, slug, parentId: v.parentId ?? null, description: v.description, sortOrder: v.sortOrder, isActive: v.isActive } });
  if (!v.parentId)
    await db.adSlot.createMany({ data: DEFAULT_SLOTS.map(([type, label, price, cap]) => ({ type, name: `${v.name} – ${label}`, categoryId: c.id, pricePerDay: price, capacity: cap })) });
  await audit(u, "admin.category.create", "Category", c.id, { name: v.name });
  return v.parentId ? "Alt kategori oluşturuldu." : "Ana kategori ve kategoriye ait 5 reklam alanı oluşturuldu.";
});

export const deleteCategoryAction = action(async (fd) => {
  const u = await requireAdmin("categories.manage");
  const c = await db.category.findUnique({ where: { id: reqStr(fd, "id") }, include: { _count: { select: { children: true, products: true, tenders: true } } } });
  if (!c) throw new UserError("Kategori bulunamadı.");
  if (c._count.children || c._count.products || c._count.tenders)
    throw new UserError(`Kategori silinemez: ${c._count.children} alt kategori, ${c._count.products} ürün, ${c._count.tenders} ihale bağlı. Önce bunları taşıyın veya kategoriyi pasife alın.`);
  const campaigns = await db.adCampaign.count({ where: { slot: { categoryId: c.id } } });
  if (campaigns) throw new UserError("Kategoriye ait reklam kampanyası kaydı olduğu için silinemez; pasife alabilirsiniz.");
  await db.adSlot.deleteMany({ where: { categoryId: c.id } });
  await db.category.delete({ where: { id: c.id } });
  await audit(u, "admin.category.delete", "Category", c.id, { name: c.name });
  return "Kategori silindi.";
});

export const moveCategoryAction = action(async (fd) => {
  const u = await requireAdmin("categories.manage");
  const c = await db.category.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!c) throw new UserError("Kategori bulunamadı.");
  const dir = str(fd, "dir") === "up" ? -1 : 1;
  const siblings = await db.category.findMany({ where: { parentId: c.parentId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const i = siblings.findIndex((s) => s.id === c.id);
  const j = i + dir;
  if (j < 0 || j >= siblings.length) return "Sıralama değişmedi.";
  [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
  await db.$transaction(siblings.map((s, k) => db.category.update({ where: { id: s.id }, data: { sortOrder: k + 1 } })));
  await audit(u, "admin.category.reorder", "Category", c.id);
  return "Sıralama güncellendi.";
});

// ───────────────────────── Şikâyetler ─────────────────────────

export const updateComplaintAction = action(async (fd) => {
  const u = await requireAdmin("complaints.manage");
  const status = reqStr(fd, "to") as ComplaintStatus;
  if (!["IN_REVIEW", "VERIFIED", "DISMISSED", "RESOLVED"].includes(status)) throw new UserError("Geçersiz durum.");
  const resolution = str(fd, "reason");
  if (status !== "IN_REVIEW" && resolution.length < 5) throw new UserError("Sonuç açıklaması zorunludur.", { reason: "Açıklama girin." });
  const c = await db.complaint.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!c) throw new UserError("Şikâyet bulunamadı.");
  await db.complaint.update({ where: { id: c.id }, data: { status, resolution: resolution || c.resolution, handledById: u.id } });
  await notifyCompany(c.reporterCompanyId, `Şikâyetiniz güncellendi (${code("SK", c.no)})`, resolution || undefined);
  await audit(u, "admin.complaint.update", "Complaint", c.id, { status, resolution });
  return "Şikâyet güncellendi.";
});

// ───────────────────────── Risk & güven ─────────────────────────

export const changeRiskLevelAction = action(async (fd) => {
  const u = await requireAdmin("risk.manage");
  const v = parse("riskChange", fd);
  const c = await db.company.findUnique({ where: { id: v.companyId } });
  if (!c) throw new UserError("Firma bulunamadı.");
  if (c.riskLevel === v.newLevel) throw new UserError("Firma zaten bu risk seviyesinde.");
  await db.$transaction([
    db.riskEvent.create({ data: { companyId: c.id, previousLevel: c.riskLevel, newLevel: v.newLevel, reason: v.reason, evidence: v.evidence, signals: v.signals, actorId: u.id, actorName: u.name } }),
    db.company.update({ where: { id: c.id }, data: { riskLevel: v.newLevel } }),
  ]);
  await notifyCompany(c.id, "Güven değerlendirmeniz güncellendi", `Yeni seviye: ${labelOf(RISK_LEVEL, v.newLevel)}. Detayları görüntüleyip itiraz edebilirsiniz.`, `${companyBase(c.type)}/profil`);
  await audit(u, "admin.risk.change", "Company", c.id, { from: c.riskLevel, to: v.newLevel, reason: v.reason });
  return "Risk seviyesi güncellendi ve kayıt altına alındı.";
});

export const decideAppealAction = action(async (fd) => {
  const u = await requireAdmin("risk.manage");
  const a = await db.riskAppeal.findFirst({ where: { id: reqStr(fd, "id"), status: "OPEN" }, include: { riskEvent: true, company: true } });
  if (!a) throw new UserError("Açık itiraz bulunamadı.");
  const accept = str(fd, "decision") === "accept";
  const response = str(fd, "reason");
  if (response.length < 10) throw new UserError("Yanıt en az 10 karakter olmalıdır.", { reason: "Yanıt girin." });
  await db.riskAppeal.update({ where: { id: a.id }, data: { status: accept ? "ACCEPTED" : "REJECTED", response, reviewedById: u.id, reviewedAt: new Date() } });
  if (accept && a.company.riskLevel === a.riskEvent.newLevel) {
    await db.$transaction([
      db.riskEvent.create({ data: { companyId: a.companyId, previousLevel: a.company.riskLevel, newLevel: a.riskEvent.previousLevel, reason: `İtiraz kabul edildi: ${response}`, actorId: u.id, actorName: u.name } }),
      db.company.update({ where: { id: a.companyId }, data: { riskLevel: a.riskEvent.previousLevel } }),
    ]);
  }
  await notifyCompany(a.companyId, accept ? "İtirazınız kabul edildi" : "İtirazınız reddedildi", response, `${companyBase(a.company.type)}/profil`);
  await audit(u, "admin.risk.appeal_decision", "RiskAppeal", a.id, { accept, response });
  return accept ? "İtiraz kabul edildi; risk seviyesi önceki duruma döndürüldü." : "İtiraz reddedildi.";
});

// ───────────────────────── Paketler & ek hizmetler ─────────────────────────

export const savePackageAction = action(async (fd) => {
  const u = await requireAdmin("packages.manage");
  const v = parse("package", fd);
  const features = v.features.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const data = {
    name: v.name, description: v.description ?? null, audience: v.audience, tier: v.tier, setupFee: v.setupFee, monthlyFee: v.monthlyFee, yearlyFee: v.yearlyFee, trialDays: v.trialDays,
    tenderCreateFee: v.tenderCreateFee, tenderBidFee: v.tenderBidFee, rfqCreateFee: v.rfqCreateFee, quoteFee: v.quoteFee, orderCreateFee: v.orderCreateFee, features, maxProducts: v.maxProducts, maxStaff: v.maxStaff, maxRfqPerMonth: v.maxRfqPerMonth, maxActiveTenders: v.maxActiveTenders, sortOrder: v.sortOrder, isActive: v.isActive, isFeatured: v.isFeatured };
  const id = str(fd, "id");
  if (id) {
    const before = await db.package.findUnique({ where: { id } });
    if (!before) throw new UserError("Paket bulunamadı.");
    await db.package.update({ where: { id }, data });
    await audit(u, "admin.package.update", "Package", id, {
      before: { monthlyFee: toNum(before.monthlyFee), yearlyFee: toNum(before.yearlyFee), tier: before.tier, isActive: before.isActive, fees: [before.tenderCreateFee, before.tenderBidFee, before.rfqCreateFee, before.quoteFee, before.orderCreateFee].map(toNum) },
      after: { monthlyFee: v.monthlyFee, yearlyFee: v.yearlyFee, tier: v.tier, isActive: v.isActive, fees: [v.tenderCreateFee, v.tenderBidFee, v.rfqCreateFee, v.quoteFee, v.orderCreateFee] },
    });
    return "Paket güncellendi. Yeni fiyatlar yeni abonelik ve paket değişikliklerinde geçerli olur; mevcut aboneliklerin fiyatı değişmez.";
  }
  let slug = slugify(v.name);
  if (await db.package.findUnique({ where: { slug } })) slug += "-" + crypto.randomBytes(2).toString("hex");
  const p = await db.package.create({ data: { ...data, slug } });
  await audit(u, "admin.package.create", "Package", p.id, { name: v.name });
  return "Paket oluşturuldu.";
});

export const saveAddonAction = action(async (fd) => {
  const u = await requireAdmin("packages.manage");
  const v = parse("addon", fd);
  const id = str(fd, "id");
  const data = { name: v.name, description: v.description ?? null, price: v.price, unit: v.unit, isActive: v.isActive };
  if (id) await db.addonService.update({ where: { id }, data });
  else await db.addonService.create({ data });
  await audit(u, id ? "admin.addon.update" : "admin.addon.create", "AddonService", id || null, { name: v.name, price: v.price });
  return "Ek hizmet kaydedildi.";
});

// ───────────────────────── Abonelik & kurulum ücretleri ─────────────────────────

export const markSetupFeePaidAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const s = await db.subscription.findUnique({ where: { id: reqStr(fd, "id") }, include: { package: true } });
  if (!s) throw new UserError("Abonelik bulunamadı.");
  if (s.setupFeePaid) throw new UserError("Kurulum ücreti zaten ödenmiş.");
  const ref = str(fd, "reason") || "Havale/EFT";
  await db.$transaction([
    db.subscription.update({ where: { id: s.id }, data: { setupFeePaid: true } }),
    db.transaction.create({ data: { companyId: s.companyId, type: "SETUP_FEE", amount: 0, revenue: s.setupFeeAmount, affectsBalance: false, status: "COMPLETED", description: `${s.package.name} kurulum ücreti`, reference: ref, subscriptionId: s.id, createdById: u.id, processedById: u.id, processedAt: new Date() } }),
  ]);
  await audit(u, "admin.subscription.setup_paid", "Subscription", s.id, { amount: toNum(s.setupFeeAmount), ref });
  return "Kurulum ücreti tahsil edildi olarak kaydedildi.";
});

const cycleDays = (c: string) => (c === "YEARLY" ? 365 : 30);
const periodFee = (s: { periodFeeAmount: Prisma.Decimal; monthlyFeeAmount: Prisma.Decimal }) => (toNum(s.periodFeeAmount) > 0 ? toNum(s.periodFeeAmount) : toNum(s.monthlyFeeAmount));

export const activateSubscriptionAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const s = await db.subscription.findUnique({ where: { id: reqStr(fd, "id") }, include: { package: true, company: true } });
  if (!s || !["PENDING_PAYMENT", "TRIALING"].includes(s.status)) throw new UserError("Aktifleştirilecek abonelik bulunamadı.");
  if (!s.setupFeePaid && toNum(s.setupFeeAmount) > 0) throw new UserError("Önce kurulum ücretinin tahsil edildiğini kaydedin (Kurulum Ücretleri).");
  const ref = str(fd, "reason") || "Havale/EFT";
  const now = new Date();
  const amount = periodFee(s);
  await db.$transaction([
    db.subscription.updateMany({ where: { companyId: s.companyId, status: { in: ["ACTIVE", "TRIALING"] }, id: { not: s.id } }, data: { status: "CANCELLED", cancelledAt: now } }),
    db.subscription.update({ where: { id: s.id }, data: { status: "ACTIVE", startDate: now, trialEndsAt: null, nextBillingDate: new Date(now.getTime() + cycleDays(s.billingCycle) * 864e5) } }),
    db.transaction.create({ data: { companyId: s.companyId, type: "SUBSCRIPTION", amount: 0, revenue: amount, affectsBalance: false, status: "COMPLETED", description: `${s.package.name} ${s.billingCycle === "YEARLY" ? "yıllık" : "aylık"} üyelik (ilk dönem)`, reference: ref, subscriptionId: s.id, createdById: u.id, processedById: u.id, processedAt: now } }),
  ]);
  await syncPremium(s.companyId);
  await notifyCompany(s.companyId, "Üyeliğiniz aktifleşti", `${s.package.name} paketiniz aktif.`, `${companyBase(s.company.type)}/${s.company.type === "BUYER" ? "uyelik" : "abonelik"}`);
  await audit(u, "admin.subscription.activate", "Subscription", s.id, { package: s.package.name, amount, cycle: s.billingCycle });
  return "Abonelik aktifleştirildi.";
});

export const chargeSubscriptionAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const s = await db.subscription.findUnique({ where: { id: reqStr(fd, "id") }, include: { package: true } });
  if (!s || s.status !== "ACTIVE") throw new UserError("Aktif abonelik bulunamadı.");
  const method = str(fd, "method") === "balance" ? "balance" : "external";
  const amount = periodFee(s);
  if (method === "balance") {
    const bal = await companyBalance(s.companyId);
    if (bal < amount) throw new UserError(`Firma bakiyesi yetersiz (${formatTL(bal)}).`);
  }
  const next = new Date((s.nextBillingDate ?? new Date()).getTime() + cycleDays(s.billingCycle) * 864e5);
  await db.$transaction([
    db.transaction.create({
      data: { companyId: s.companyId, type: "SUBSCRIPTION", amount: method === "balance" ? -amount : 0, revenue: amount, affectsBalance: method === "balance", status: "COMPLETED", description: `${s.package.name} ${s.billingCycle === "YEARLY" ? "yıllık" : "aylık"} üyelik${method === "balance" ? " (bakiyeden)" : " (havale/EFT)"}`, subscriptionId: s.id, createdById: u.id, processedById: u.id, processedAt: new Date() },
    }),
    db.subscription.update({ where: { id: s.id }, data: { nextBillingDate: next } }),
  ]);
  await audit(u, "admin.subscription.charge", "Subscription", s.id, { amount, method });
  return "Dönem tahsilatı kaydedildi.";
});

export const cancelSubscriptionAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const s = await db.subscription.findUnique({ where: { id: reqStr(fd, "id") } });
  if (!s || !["ACTIVE", "PENDING_PAYMENT", "TRIALING"].includes(s.status)) throw new UserError("Abonelik bulunamadı.");
  const reason = reqStr(fd, "reason", "Gerekçe");
  await db.subscription.update({ where: { id: s.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  await syncPremium(s.companyId);
  await notifyCompany(s.companyId, "Aboneliğiniz iptal edildi", reason);
  await audit(u, "admin.subscription.cancel", "Subscription", s.id, { reason });
  return "Abonelik iptal edildi.";
});

// ───────────────────────── Bakiye & işlemler ─────────────────────────

export const processTopupAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const t = await db.transaction.findFirst({ where: { id: reqStr(fd, "id"), status: "PENDING" } });
  if (!t) throw new UserError("Bekleyen işlem bulunamadı.");
  const approve = str(fd, "decision") === "approve";
  const note = str(fd, "reason");
  await db.transaction.update({ where: { id: t.id }, data: { status: approve ? "COMPLETED" : "CANCELLED", processedById: u.id, processedAt: new Date(), ...(note ? { description: `${t.description} – ${note}` } : {}) } });
  await notifyCompany(t.companyId, approve ? "Bakiye yüklemeniz onaylandı" : "Bakiye yükleme talebiniz reddedildi", `${formatTL(t.amount)}${note ? ` – ${note}` : ""}`);
  await audit(u, approve ? "admin.finance.topup_approve" : "admin.finance.topup_reject", "Transaction", t.id, { amount: toNum(t.amount), note });
  return approve ? "Ödeme doğrulandı, bakiye yüklendi." : "Talep reddedildi.";
});

export const manualAdjustmentAction = action(async (fd) => {
  const u = await requireAdmin("finance.manage");
  const v = parse("adjustment", fd);
  const c = await db.company.findUnique({ where: { id: v.companyId } });
  if (!c) throw new UserError("Firma bulunamadı.");
  if (v.amount < 0) {
    const bal = await companyBalance(c.id);
    if (bal + v.amount < 0) throw new UserError(`Bakiye eksiye düşemez (mevcut ${formatTL(bal)}).`);
  }
  const t = await db.transaction.create({ data: { companyId: c.id, type: v.type, amount: v.amount, status: "COMPLETED", description: v.description, createdById: u.id, processedById: u.id, processedAt: new Date() } });
  await notifyCompany(c.id, "Bakiyenizde düzenleme yapıldı", `${formatTL(v.amount)} – ${v.description}`);
  await audit(u, "admin.finance.adjustment", "Transaction", t.id, { companyId: c.id, amount: v.amount, type: v.type, description: v.description });
  return "Bakiye düzeltmesi kaydedildi.";
});

// ───────────────────────── Reklam alanları, fiyatlar, onaylar ─────────────────────────

export const saveAdSlotAction = action(async (fd) => {
  const u = await requireAdmin("ads.manage");
  const v = parse("adSlot", fd);
  if (v.minDays > v.maxDays) throw new UserError("Minimum gün maksimumdan büyük olamaz.");
  const cat = await db.category.findFirst({ where: { id: v.categoryId, parentId: null } });
  if (!cat) throw new UserError("Reklam alanları yalnızca ana kategoriler için tanımlanır.");
  const id = str(fd, "id");
  const data = { name: v.name, type: v.type, categoryId: v.categoryId, pricePerDay: v.pricePerDay, minDays: v.minDays, maxDays: v.maxDays, capacity: v.capacity, description: v.description ?? null, isActive: v.isActive };
  const dup = await db.adSlot.findFirst({ where: { categoryId: v.categoryId, type: v.type, ...(id ? { id: { not: id } } : {}) } });
  if (dup) throw new UserError("Bu kategoride bu türde bir reklam alanı zaten var.");
  if (id) await db.adSlot.update({ where: { id }, data });
  else await db.adSlot.create({ data });
  await audit(u, id ? "admin.adslot.update" : "admin.adslot.create", "AdSlot", id || null, { name: v.name, pricePerDay: v.pricePerDay });
  return "Reklam alanı kaydedildi.";
});

export const updateAdPricesAction = action(async (fd) => {
  const u = await requireAdmin("ads.manage");
  const changes: { id: string; price: number }[] = [];
  for (const [k, val] of fd.entries()) {
    if (!k.startsWith("price_")) continue;
    const price = Number(String(val).replace(",", "."));
    if (!Number.isFinite(price) || price < 0) throw new UserError("Fiyatlar 0 veya daha büyük sayı olmalıdır.");
    changes.push({ id: k.slice(6), price: Math.round(price * 100) / 100 });
  }
  const slots = await db.adSlot.findMany({ where: { id: { in: changes.map((c) => c.id) } } });
  const real = changes.filter((c) => { const s = slots.find((x) => x.id === c.id); return s && toNum(s.pricePerDay) !== c.price; });
  await db.$transaction(real.map((c) => db.adSlot.update({ where: { id: c.id }, data: { pricePerDay: c.price } })));
  if (real.length) await audit(u, "admin.adslot.prices", "AdSlot", null, { changes: real });
  return real.length ? `${real.length} reklam alanının fiyatı güncellendi.` : "Değişiklik yok.";
});

export const addAdBlockAction = action(async (fd) => {
  const u = await requireAdmin("ads.manage");
  const v = parse("adBlock", fd);
  if (v.endDate < v.startDate) throw new UserError("Bitiş başlangıçtan önce olamaz.");
  const b = await db.adSlotBlock.create({ data: { slotId: v.slotId, startDate: v.startDate, endDate: v.endDate, reason: v.reason } });
  await audit(u, "admin.adslot.block", "AdSlot", v.slotId, { blockId: b.id });
  return "Tarih aralığı rezervasyona kapatıldı.";
});

export const removeAdBlockAction = action(async (fd) => {
  const u = await requireAdmin("ads.manage");
  const b = await db.adSlotBlock.delete({ where: { id: reqStr(fd, "id") } });
  await audit(u, "admin.adslot.unblock", "AdSlot", b.slotId, { blockId: b.id });
  return "Kapatma kaldırıldı.";
});

export const reviewAdAction = action(async (fd) => {
  const u = await requireAdmin("ads.manage");
  const ad = await db.adCampaign.findUnique({ where: { id: reqStr(fd, "id") }, include: { slot: { include: { category: true } } } });
  if (!ad) throw new UserError("Reklam bulunamadı.");
  const op = reqStr(fd, "op");
  const reason = str(fd, "reason");
  const set = async (status: AdStatus, extra: Prisma.AdCampaignUpdateInput = {}) => db.adCampaign.update({ where: { id: ad.id }, data: { status, reviewedById: u.id, reviewedAt: new Date(), ...extra } });

  if (op === "approve") {
    if (ad.status !== "PENDING_REVIEW") throw new UserError("Yalnızca onay bekleyen reklamlar onaylanabilir.");
    if (!(await isRangeAvailable(ad.slotId, ad.startDate, ad.endDate, ad.id))) throw new UserError("Seçilen tarihlerde alan artık müsait değil. Başvuruyu reddedip tedarikçiden yeni tarih isteyin.");
    const bal = await companyBalance(ad.supplierId);
    if (bal < toNum(ad.totalPrice)) throw new UserError(`Tedarikçinin bakiyesi yetersiz (${formatTL(bal)} / ${formatTL(ad.totalPrice)}).`);
    const startsNow = ad.startDate <= new Date();
    await db.$transaction([
      db.transaction.create({ data: { companyId: ad.supplierId, type: "AD_PAYMENT", amount: -toNum(ad.totalPrice), revenue: ad.totalPrice, status: "COMPLETED", description: `Reklam ödemesi ${code("RK", ad.no)} – ${ad.slot.name}`, adCampaignId: ad.id, createdById: u.id, processedById: u.id, processedAt: new Date() } }),
      db.adCampaign.update({ where: { id: ad.id }, data: { status: startsNow ? "ACTIVE" : "APPROVED", reviewedById: u.id, reviewedAt: new Date() } }),
    ]);
    await notifyCompany(ad.supplierId, "Reklamınız onaylandı", `${code("RK", ad.no)} – ${formatTL(ad.totalPrice)} bakiyenizden düşüldü.`, "/toptanci/reklamlar");
  } else if (op === "reject") {
    if (ad.status !== "PENDING_REVIEW") throw new UserError("Yalnızca onay bekleyen reklamlar reddedilebilir.");
    if (reason.length < 5) throw new UserError("Ret gerekçesi zorunludur.", { reason: "Gerekçe girin." });
    await set("REJECTED", { rejectionReason: reason });
    await notifyCompany(ad.supplierId, "Reklam başvurunuz reddedildi", `${code("RK", ad.no)} – ${reason}`, "/toptanci/reklamlar");
  } else if (op === "pause") {
    if (ad.status !== "ACTIVE") throw new UserError("Yalnızca yayındaki reklamlar durdurulabilir.");
    await set("PAUSED");
    await notifyCompany(ad.supplierId, "Reklamınız durduruldu", reason || code("RK", ad.no), "/toptanci/reklamlar");
  } else if (op === "resume") {
    if (ad.status !== "PAUSED") throw new UserError("Yalnızca durdurulmuş reklamlar yayına alınabilir.");
    await set(ad.startDate <= new Date() ? "ACTIVE" : "APPROVED");
    await notifyCompany(ad.supplierId, "Reklamınız yeniden yayında", code("RK", ad.no), "/toptanci/reklamlar");
  } else if (op === "stop") {
    if (!["ACTIVE", "PAUSED", "APPROVED"].includes(ad.status)) throw new UserError("Bu reklam sonlandırılamaz.");
    if (reason.length < 5) throw new UserError("Gerekçe zorunludur.", { reason: "Gerekçe girin." });
    await set("CANCELLED", { rejectionReason: reason });
    await notifyCompany(ad.supplierId, "Reklamınız ISAGI tarafından sonlandırıldı", `${code("RK", ad.no)} – ${reason}. İade gerekiyorsa finans ekibi tarafından bakiye düzeltmesi yapılır.`, "/toptanci/reklamlar");
  } else throw new UserError("Geçersiz işlem.");
  await audit(u, `admin.ad.${op}`, "AdCampaign", ad.id, { reason });
  return { approve: "Reklam onaylandı ve ücret tahsil edildi.", reject: "Reklam reddedildi.", pause: "Reklam durduruldu.", resume: "Reklam yeniden yayına alındı.", stop: "Reklam sonlandırıldı." }[op]!;
});

// ───────────────────────── Sistem ayarları ─────────────────────────

export const saveSettingsAction = action(async (fd) => {
  const u = await requireAdmin("settings.manage");
  const v = parse("settings", fd);
  const before = await db.systemSetting.findUnique({ where: { key: "platform" } });
  await db.systemSetting.upsert({ where: { key: "platform" }, create: { key: "platform", value: v, updatedBy: u.id }, update: { value: v, updatedBy: u.id } });
  await audit(u, "admin.settings.update", "SystemSetting", "platform", { before: before?.value ?? null, after: v });
  return "Ayarlar kaydedildi.";
});

// ───────────────────────── Destek ─────────────────────────

export const adminReplyTicketAction = action(async (fd) => {
  const u = await requireAdmin("support.manage");
  const t = await db.supportTicket.findUnique({ where: { id: reqStr(fd, "id") }, include: { company: true } });
  if (!t) throw new UserError("Talep bulunamadı.");
  const body = str(fd, "body");
  const status = (str(fd, "status") || "ANSWERED") as TicketStatus;
  if (!["OPEN", "IN_PROGRESS", "ANSWERED", "CLOSED"].includes(status)) throw new UserError("Geçersiz durum.");
  await db.$transaction([
    ...(body ? [db.ticketMessage.create({ data: { ticketId: t.id, authorId: u.id, isStaff: true, body } })] : []),
    db.supportTicket.update({ where: { id: t.id }, data: { status } }),
  ]);
  if (t.companyId && body) await notifyCompany(t.companyId, `Destek talebiniz yanıtlandı (${code("DS", t.no)})`, body.slice(0, 100), `${companyBase(t.company!.type)}/destek/${t.id}`);
  await audit(u, "admin.ticket.reply", "SupportTicket", t.id, { status });
  return body ? "Yanıt gönderildi." : "Durum güncellendi.";
});
