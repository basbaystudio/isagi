"use server";
/** Firma (alıcı/tedarikçi) hesap işlemleri: profil, belgeler, personel, bakiye, destek, şikâyet, itiraz, reklam başvurusu. */
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { action, parse, reqStr, str } from "@/lib/action";
import { assertApproved, getCurrentUser, hashPassword, requireCompanyUser, requireSupplier } from "@/lib/auth";
import { audit, notifyAdmins } from "@/lib/audit";
import { AuthError, UserError } from "@/lib/errors";
import { isFilled, saveUpload } from "@/lib/storage";
import { assertLimit, companyBalance, currentSubscription } from "@/lib/subscription";
import { BUYER_STAFF_PERMISSIONS, SUPPLIER_STAFF_PERMISSIONS, isBuyerRole, isAdminRole } from "@/lib/permissions";
import { code, formatTL, toNum } from "@/lib/format";
import { daysBetween, isRangeAvailable } from "@/lib/ads";
import { inTrial, syncPremium } from "@/lib/fees";

const tempPassword = () => `Isg-${crypto.randomBytes(6).toString("base64url")}9`;

// ───────── Firma profili ─────────

export const updateCompanyProfileAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const v = parse("companyProfile", fd);
  await db.company.update({
    where: { id: u.company.id },
    data: {
      name: v.name,
      taxOffice: v.taxOffice,
      description: v.description ?? null,
      city: v.city,
      address: v.address ?? null,
      phone: v.phone || null,
      email: v.email || null,
      website: v.website || null,
      foundedYear: typeof v.foundedYear === "number" ? v.foundedYear : null,
      employeeCount: v.employeeCount ?? null,
      sectors: v.sectors,
      serviceRegions: v.serviceRegions,
    },
  });
  const logo = fd.get("logo");
  if (isFilled(logo)) {
    const f = await saveUpload(logo, { purpose: "COMPANY_LOGO", visibility: "PUBLIC", ownerCompanyId: u.company.id, uploadedById: u.id, accept: ["image"] });
    await db.company.update({ where: { id: u.company.id }, data: { logoFileId: f.id } });
  }
  await audit(u, "company.profile_update", "Company", u.company.id);
  return "Firma bilgileri güncellendi.";
});

export const uploadDocumentAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const docType = reqStr(fd, "docType", "Belge türü");
  const file = fd.get("file");
  if (!isFilled(file)) throw new UserError("Lütfen bir dosya seçin.", { file: "Dosya seçin." });
  const f = await saveUpload(file, { purpose: "COMPANY_DOC", visibility: "PRIVATE", ownerCompanyId: u.company.id, uploadedById: u.id, accept: ["document", "image"] });
  await db.companyDocument.create({ data: { companyId: u.company.id, docType, fileId: f.id } });
  await audit(u, "company.document_upload", "Company", u.company.id, { docType });
  return "Belge yüklendi.";
});

export const submitForReviewAction = action(async (fd) => {
  void fd;
  const u = await requireCompanyUser("owner");
  const c = u.company;
  if (!["NEW", "DOCS_REQUESTED", "REJECTED"].includes(c.status)) throw new UserError("Firmanız şu anda incelemeye gönderilemez.");
  const docs = await db.companyDocument.count({ where: { companyId: c.id } });
  if (docs < 1) throw new UserError("İncelemeye göndermeden önce en az bir belge (vergi levhası vb.) yüklemelisiniz.");
  await db.company.update({
    where: { id: c.id },
    data: { status: "IN_REVIEW", statusHistory: { create: { fromStatus: c.status, toStatus: "IN_REVIEW", note: "Firma belgelerini incelemeye gönderdi", actorId: u.id, actorName: u.name } } },
  });
  await notifyAdmins("Firma doğrulama talebi", `${c.name} belgelerini incelemeye gönderdi.`, `/admin/firmalar/${c.id}`);
  await audit(u, "company.submit_review", "Company", c.id);
  return "Belgeleriniz incelemeye gönderildi. Sonuç size bildirilecektir.";
});

// ───────── Personel ─────────

function staffPermsFor(role: string) {
  return isBuyerRole(role as never) ? Object.keys(BUYER_STAFF_PERMISSIONS) : Object.keys(SUPPLIER_STAFF_PERMISSIONS);
}

export const createStaffAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const v = parse("staff", fd);
  const allowed = staffPermsFor(u.role);
  const perms = v.permissions.filter((p) => allowed.includes(p));
  const count = await db.user.count({ where: { companyId: u.company.id, isActive: true } });
  await assertLimit(u.company.id, "maxStaff", count);
  if (await db.user.findUnique({ where: { email: v.email } })) throw new UserError("Bu e-posta adresi kullanımda.", { email: "Bu e-posta kullanımda." });
  const pw = tempPassword();
  const staff = await db.user.create({
    data: { email: v.email, name: v.name, title: v.title, passwordHash: await hashPassword(pw), role: isBuyerRole(u.role) ? "BUYER_STAFF" : "SUPPLIER_STAFF", permissions: perms, companyId: u.company.id },
  });
  await audit(u, "company.staff_create", "User", staff.id, { permissions: perms });
  return { message: "Personel hesabı oluşturuldu. Geçici şifreyi personelinize güvenli bir kanaldan iletin.", data: { tempPassword: pw, email: v.email } };
});

export const updateStaffAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const staff = await db.user.findFirst({ where: { id: reqStr(fd, "id"), companyId: u.company.id, role: { in: ["BUYER_STAFF", "SUPPLIER_STAFF"] } } });
  if (!staff) throw new UserError("Personel bulunamadı.");
  const allowed = staffPermsFor(u.role);
  const perms = fd.getAll("permissions[]").map(String).filter((p) => allowed.includes(p));
  await db.user.update({ where: { id: staff.id }, data: { permissions: perms } });
  await audit(u, "company.staff_permissions", "User", staff.id, { permissions: perms });
  return "Yetkiler güncellendi.";
});

export const toggleStaffAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const staff = await db.user.findFirst({ where: { id: reqStr(fd, "id"), companyId: u.company.id, role: { in: ["BUYER_STAFF", "SUPPLIER_STAFF"] } } });
  if (!staff) throw new UserError("Personel bulunamadı.");
  if (!staff.isActive) {
    const count = await db.user.count({ where: { companyId: u.company.id, isActive: true } });
    await assertLimit(u.company.id, "maxStaff", count);
  }
  await db.user.update({ where: { id: staff.id }, data: { isActive: !staff.isActive } });
  if (staff.isActive) await db.session.deleteMany({ where: { userId: staff.id } });
  await audit(u, staff.isActive ? "company.staff_deactivate" : "company.staff_activate", "User", staff.id);
  return staff.isActive ? "Personel hesabı pasife alındı." : "Personel hesabı aktifleştirildi.";
});

// ───────── Bildirimler ─────────

export const markNotificationsReadAction = action(async (fd) => {
  const u = await getCurrentUser();
  if (!u) throw new AuthError();
  const id = str(fd, "id");
  const where = isAdminRole(u.role) ? { forAdmins: true } : { companyId: u.companyId ?? "__none__" };
  await db.notification.updateMany({ where: { ...where, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
  return id ? "Okundu olarak işaretlendi." : "Tüm bildirimler okundu olarak işaretlendi.";
});

// ───────── Bakiye ─────────

export const requestTopupAction = action(async (fd) => {
  const u = await requireCompanyUser("finance");
  const v = parse("topup", fd);
  const pending = await db.transaction.count({ where: { companyId: u.company.id, type: "BALANCE_TOPUP", status: "PENDING" } });
  if (pending >= 3) throw new UserError("Onay bekleyen 3 bakiye talebiniz var. Lütfen onaylanmalarını bekleyin.");
  const t = await db.transaction.create({
    data: { companyId: u.company.id, type: "BALANCE_TOPUP", amount: v.amount, status: "PENDING", description: "Havale/EFT ile bakiye yükleme talebi", reference: v.reference, createdById: u.id },
  });
  await notifyAdmins("Bakiye yükleme talebi", `${u.company.name} – ${formatTL(v.amount)} (${v.reference})`, "/admin/bakiye");
  await audit(u, "finance.topup_request", "Transaction", t.id, { amount: v.amount });
  return "Talebiniz alındı. Ödemeniz hesabımıza ulaştığında bakiyenize yansıtılacaktır.";
});

// ───────── Üyelik ─────────

export const requestPackageChangeAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const pkg = await db.package.findFirst({ where: { id: reqStr(fd, "packageId"), isActive: true } });
  if (!pkg) throw new UserError("Paket bulunamadı.");
  if (pkg.audience !== "BOTH" && pkg.audience !== u.company.type) throw new UserError("Bu paket firma türünüz için uygun değil.");
  const cycle = str(fd, "cycle") === "YEARLY" ? "YEARLY" : "MONTHLY";
  const periodFee = cycle === "YEARLY" ? pkg.yearlyFee : pkg.monthlyFee;
  const cur = await currentSubscription(u.company.id);
  if (cur?.packageId === pkg.id && cur.billingCycle === cycle) throw new UserError("Zaten bu paketi ve ödeme dönemini kullanıyorsunuz.");
  // Deneme süresindeyken paket değişikliği anında uygulanır (ödeme alınmadığı için).
  if (cur && inTrial(cur)) {
    await db.subscription.update({ where: { id: cur.id }, data: { packageId: pkg.id, billingCycle: cycle, monthlyFeeAmount: pkg.monthlyFee, periodFeeAmount: periodFee, setupFeeAmount: pkg.setupFee } });
    await syncPremium(u.company.id);
    await audit(u, "subscription.trial_change", "Company", u.company.id, { package: pkg.name, cycle });
    return `Deneme süreniz boyunca ${pkg.name} paketini kullanıyorsunuz.`;
  }
  const hadSetup = await db.subscription.findFirst({ where: { companyId: u.company.id, setupFeePaid: true } });
  await db.subscription.updateMany({ where: { companyId: u.company.id, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  await db.subscription.create({
    data: { companyId: u.company.id, packageId: pkg.id, status: "PENDING_PAYMENT", billingCycle: cycle, setupFeeAmount: hadSetup ? 0 : pkg.setupFee, setupFeePaid: !!hadSetup || Number(pkg.setupFee) === 0, monthlyFeeAmount: pkg.monthlyFee, periodFeeAmount: periodFee },
  });
  await notifyAdmins("Paket değişikliği / aktivasyon talebi", `${u.company.name} → ${pkg.name} (${cycle === "YEARLY" ? "yıllık" : "aylık"})`, "/admin/abonelikler");
  await audit(u, "subscription.change_request", "Company", u.company.id, { package: pkg.name, cycle });
  return `${pkg.name} (${cycle === "YEARLY" ? "yıllık" : "aylık"}) talebiniz oluşturuldu. Havale/EFT ödemeniz onaylandığında paketiniz aktifleşecektir.`;
});

// ───────── Destek ─────────

export const createTicketAction = action(async (fd) => {
  const u = await requireCompanyUser();
  const v = parse("ticket", fd);
  const t = await db.supportTicket.create({
    data: { companyId: u.company.id, userId: u.id, subject: v.subject, category: v.category, priority: v.priority, messages: { create: { authorId: u.id, body: v.body } } },
  });
  await notifyAdmins("Yeni destek talebi", `${code("DS", t.no)} – ${u.company.name}: ${v.subject}`, `/admin/destek/${t.id}`);
  return `Destek talebiniz (${code("DS", t.no)}) oluşturuldu.`;
});

export const replyTicketAction = action(async (fd) => {
  const u = await requireCompanyUser();
  const t = await db.supportTicket.findFirst({ where: { id: reqStr(fd, "id"), companyId: u.company.id } });
  if (!t) throw new UserError("Talep bulunamadı.");
  if (t.status === "CLOSED") throw new UserError("Kapatılmış talebe yanıt yazılamaz. Lütfen yeni bir talep oluşturun.");
  const body = reqStr(fd, "body", "Mesaj");
  await db.$transaction([
    db.ticketMessage.create({ data: { ticketId: t.id, authorId: u.id, body } }),
    db.supportTicket.update({ where: { id: t.id }, data: { status: "OPEN" } }),
  ]);
  return "Yanıtınız gönderildi.";
});

export const createComplaintAction = action(async (fd) => {
  const u = await requireCompanyUser();
  const v = parse("complaint", fd);
  if (v.targetCompanyId === u.company.id) throw new UserError("Kendi firmanızı şikâyet edemezsiniz.");
  // Yalnızca ticari ilişki kurulmuş firmalar şikâyet edilebilir
  const me = u.company.id;
  const t = v.targetCompanyId;
  const related = await db.quoteRequest.count({ where: { OR: [{ buyerId: me, supplierId: t }, { buyerId: t, supplierId: me }] } })
    + await db.order.count({ where: { OR: [{ buyerId: me, supplierId: t }, { buyerId: t, supplierId: me }] } })
    + await db.sampleRequest.count({ where: { OR: [{ buyerId: me, supplierId: t }, { buyerId: t, supplierId: me }] } })
    + await db.conversation.count({ where: { OR: [{ buyerId: me, supplierId: t }, { buyerId: t, supplierId: me }] } });
  if (!related) throw new UserError("Yalnızca ticari ilişkiniz (teklif, numune, sipariş veya mesaj) bulunan firmalar hakkında şikâyet oluşturabilirsiniz.");
  const c = await db.complaint.create({ data: { reporterCompanyId: me, targetCompanyId: t, reporterUserId: u.id, subject: v.subject, description: v.description, relatedRef: v.relatedRef } });
  await notifyAdmins("Yeni şikâyet", `${code("SK", c.no)} – ${v.subject}`, "/admin/sikayetler");
  await audit(u, "complaint.create", "Complaint", c.id);
  return `Şikâyetiniz (${code("SK", c.no)}) ISAGI ekibine iletildi. Şikâyetler gizli tutulur ve kanıta dayalı olarak değerlendirilir.`;
});

export const riskAppealAction = action(async (fd) => {
  const u = await requireCompanyUser("owner");
  const v = parse("appeal", fd);
  const ev = await db.riskEvent.findFirst({ where: { id: v.riskEventId, companyId: u.company.id } });
  if (!ev) throw new UserError("Risk kaydı bulunamadı.");
  if (await db.riskAppeal.findFirst({ where: { riskEventId: ev.id, status: "OPEN" } })) throw new UserError("Bu kayıt için değerlendirilmekte olan bir itirazınız var.");
  const a = await db.riskAppeal.create({ data: { companyId: u.company.id, riskEventId: ev.id, message: v.message } });
  await notifyAdmins("Risk kaydına itiraz", `${u.company.name} risk değerlendirmesine itiraz etti.`, `/admin/risk/${u.company.id}`);
  await audit(u, "risk.appeal", "RiskAppeal", a.id);
  return "İtirazınız alındı. ISAGI ekibi tarafından değerlendirilecektir.";
});

// ───────── Reklam başvurusu (tedarikçi) ─────────

export const applyAdAction = action(async (fd) => {
  const u = await requireSupplier("ads");
  assertApproved(u.company);
  const v = parse("adApplication", fd);
  const slot = await db.adSlot.findFirst({ where: { id: v.slotId, isActive: true } });
  if (!slot) throw new UserError("Reklam alanı bulunamadı.");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (v.startDate < today) throw new UserError("Başlangıç tarihi geçmiş olamaz.", { startDate: "İleri bir tarih seçin." });
  if (v.endDate < v.startDate) throw new UserError("Bitiş tarihi başlangıçtan önce olamaz.", { endDate: "Geçersiz tarih." });
  const days = daysBetween(v.startDate, v.endDate);
  if (days < slot.minDays || days > slot.maxDays) throw new UserError(`Bu alan için kampanya süresi ${slot.minDays}–${slot.maxDays} gün olmalıdır.`);
  const needsProduct = ["SPONSORED_PRODUCT", "FEATURED_PRODUCT_LIST", "CATEGORY_INLINE"].includes(slot.type);
  let productId: string | undefined;
  if (v.productId) {
    const p = await db.product.findFirst({ where: { id: v.productId, supplierId: u.company.id, status: "ACTIVE" } });
    if (!p) throw new UserError("Seçilen ürün bulunamadı.");
    productId = p.id;
  } else if (needsProduct) throw new UserError("Bu reklam türü için bir ürün seçmelisiniz.", { productId: "Ürün seçin." });
  if (!(await isRangeAvailable(slot.id, v.startDate, v.endDate))) throw new UserError("Seçilen tarih aralığında alan dolu. Lütfen müsaitlik takvimini kontrol edin.");
  const price = Math.round(toNum(slot.pricePerDay) * days * 100) / 100;
  const balance = await companyBalance(u.company.id);
  if (balance < price) throw new UserError(`Yetersiz bakiye. Kampanya tutarı ${formatTL(price)}, bakiyeniz ${formatTL(balance)}. Lütfen bakiye yükleyin.`);
  let creativeFileId: string | undefined;
  const creative = fd.get("creative");
  if (isFilled(creative)) creativeFileId = (await saveUpload(creative, { purpose: "AD_CREATIVE", visibility: "PUBLIC", ownerCompanyId: u.company.id, uploadedById: u.id, accept: ["image"] })).id;
  const ad = await db.adCampaign.create({
    data: { slotId: slot.id, supplierId: u.company.id, productId, title: v.title, headline: v.headline, creativeFileId, startDate: v.startDate, endDate: v.endDate, days, totalPrice: price },
  });
  await notifyAdmins("Yeni reklam başvurusu", `${code("RK", ad.no)} – ${u.company.name} – ${formatTL(price)}`, "/admin/reklam-onaylari");
  await audit(u, "ad.apply", "AdCampaign", ad.id, { price });
  return `Reklam başvurunuz (${code("RK", ad.no)}) alındı. Tutar, ISAGI onayı sonrasında bakiyenizden düşülecektir.`;
});

export const cancelAdAction = action(async (fd) => {
  const u = await requireSupplier("ads");
  const ad = await db.adCampaign.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id, status: "PENDING_REVIEW" } });
  if (!ad) throw new UserError("Yalnızca onay bekleyen başvurular iptal edilebilir.");
  await db.adCampaign.update({ where: { id: ad.id }, data: { status: "CANCELLED" } });
  await audit(u, "ad.cancel", "AdCampaign", ad.id);
  return "Reklam başvurusu iptal edildi.";
});
