"use server";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { action, flash, parse } from "@/lib/action";
import { authenticate, createSession, destroySession, getCurrentUser, hashPassword, verifyPassword, requireUserPage } from "@/lib/auth";
import { audit, notifyAdmins } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { homePathForRole, isAdminRole, isBuyerRole, isSupplierRole } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { slugify } from "@/lib/format";

export const loginAction = action(async (fd) => {
  const { email, password } = parse("login", fd);
  const user = await authenticate(email, password);
  if (isAdminRole(user.role))
    throw new UserError("Yönetici hesapları bu sayfadan giriş yapamaz. Lütfen yönetim paneli giriş sayfasını kullanın.");
  const portal = String(fd.get("portal") ?? "");
  if (portal === "firma" && !isBuyerRole(user.role))
    throw new UserError("Bu hesap bir toptancı/tedarikçi hesabıdır. Lütfen “Toptancı Girişi” sayfasını kullanın.");
  if (portal === "toptanci" && !isSupplierRole(user.role))
    throw new UserError("Bu hesap bir alıcı firma hesabıdır. Lütfen “Firma Girişi” sayfasını kullanın.");
  await createSession(user.id);
  await audit(user, "auth.login", "User", user.id);
  redirect(homePathForRole(user.role));
});

export const adminLoginAction = action(async (fd) => {
  const { email, password } = parse("login", fd);
  const user = await authenticate(email, password);
  if (!isAdminRole(user.role)) throw new UserError("E-posta adresi veya şifre hatalı.");
  await createSession(user.id);
  await audit(user, "auth.admin_login", "User", user.id);
  redirect("/admin");
});

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await audit(u, "auth.logout", "User", u.id);
  await destroySession();
  redirect(u && isAdminRole(u.role) ? "/admin/giris" : "/");
}

export const registerAction = action(async (fd) => {
  const settings = await getSettings();
  if (!settings.registrationOpen) throw new UserError("Yeni üye kayıtları geçici olarak kapalıdır. Lütfen daha sonra tekrar deneyin.");
  const v = parse("register", fd);

  if (await db.user.findUnique({ where: { email: v.email } }))
    throw new UserError("Bu e-posta adresiyle kayıtlı bir hesap zaten var.", { email: "Bu e-posta adresi kullanımda." });

  const pkg = await db.package.findFirst({ where: { id: v.packageId, isActive: true } });
  if (!pkg) throw new UserError("Seçilen üyelik paketi bulunamadı.", { packageId: "Geçerli bir paket seçin." });
  if (pkg.audience !== "BOTH" && pkg.audience !== v.type) throw new UserError("Seçilen paket bu firma türü için uygun değil.", { packageId: "Firma türünüze uygun bir paket seçin." });

  const passwordHash = await hashPassword(v.password);
  const slug = `${slugify(v.companyName)}-${crypto.randomBytes(3).toString("hex")}`;

  const user = await db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        type: v.type,
        name: v.companyName,
        slug,
        taxNumber: v.taxNumber,
        taxOffice: v.taxOffice,
        city: v.city,
        sectors: v.sectors,
        phone: v.phone,
        email: v.email,
        status: "NEW",
        statusHistory: { create: { toStatus: "NEW", note: "Kayıt oluşturuldu", actorName: v.name } },
        isPremium: pkg.tier === "PREMIUM" && pkg.trialDays > 0,
        subscriptions: {
          create: {
            packageId: pkg.id,
            // Ücretsiz deneme: deneme süresi boyunca tüm paket özellikleri kullanılabilir, işlem ücreti alınmaz.
            status: pkg.trialDays > 0 ? "TRIALING" : "PENDING_PAYMENT",
            trialEndsAt: pkg.trialDays > 0 ? new Date(Date.now() + pkg.trialDays * 864e5) : null,
            billingCycle: v.billingCycle,
            setupFeeAmount: pkg.setupFee,
            setupFeePaid: Number(pkg.setupFee) === 0,
            monthlyFeeAmount: pkg.monthlyFee,
            periodFeeAmount: v.billingCycle === "YEARLY" ? pkg.yearlyFee : pkg.monthlyFee,
          },
        },
      },
    });
    return tx.user.create({
      data: {
        email: v.email,
        name: v.name,
        phone: v.phone,
        passwordHash,
        role: v.type === "BUYER" ? "BUYER_OWNER" : "SUPPLIER_OWNER",
        companyId: company.id,
      },
    });
  });

  await audit(user, "company.register", "Company", user.companyId, { type: v.type, package: pkg.name });
  await notifyAdmins("Yeni firma başvurusu", `${v.companyName} (${v.type === "BUYER" ? "Alıcı" : "Tedarikçi"}) kayıt oldu.`, `/admin/firmalar/${user.companyId}`);
  await createSession(user.id);
  await flash("Kaydınız oluşturuldu. Firma doğrulaması için belgelerinizi yükleyin.");
  redirect(v.type === "BUYER" ? "/firma/profil" : "/toptanci/profil");
});

export const changePasswordAction = action(async (fd) => {
  const u = await requireUserPage();
  const v = parse("changePassword", fd);
  if (!(await verifyPassword(v.current, u.passwordHash))) throw new UserError("Mevcut şifre hatalı.", { current: "Mevcut şifre hatalı." });
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(v.password) } });
  await audit(u, "auth.password_change", "User", u.id);
  return "Şifreniz güncellendi.";
});
