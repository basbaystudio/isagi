import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { Company, User } from "@prisma/client";
import { db } from "./db";
import { AuthError, UserError } from "./errors";
import {
  type AdminPermission,
  type CompanyPermission,
  hasAdminPermission,
  hasCompanyPermission,
  isAdminRole,
  isBuyerRole,
  isSupplierRole,
  homePathForRole,
} from "./permissions";

export const SESSION_COOKIE = "isagi_session";
const SESSION_DAYS = 7;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export type SessionUser = User & { company: Company | null };

let _dummy: string | null = null;
const dummyHash = () => (_dummy ??= bcrypt.hashSync("timing-equalizer", 10));

const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const h = await headers();
  await db.session.create({
    data: {
      id: sha256(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5),
      ip: await clientIp(),
      userAgent: h.get("user-agent")?.slice(0, 250) ?? null,
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Geçerli oturumun kullanıcısı (istek başına önbelleklenir). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { include: { company: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const u = session.user;
  if (!u.isActive) return null;
  if (u.company && u.company.status === "SUSPENDED") return null;
  return u;
});

/** E-posta + şifre doğrulaması, hesap kilitleme dahil. */
export async function authenticate(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() }, include: { company: true } });
  const generic = new UserError("E-posta adresi veya şifre hatalı.");
  if (!user) {
    await bcrypt.compare(password, dummyHash()); // zamanlama eşitleme
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new UserError("Çok sayıda hatalı deneme nedeniyle hesabınız geçici olarak kilitlendi. Lütfen 15 dakika sonra tekrar deneyin.");
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLogins: failed >= MAX_FAILED_LOGINS ? 0 : failed,
        lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60e3) : null,
      },
    });
    throw generic;
  }
  if (!user.isActive) throw new UserError("Hesabınız pasif durumda. Lütfen firma yöneticinizle veya destek ekibiyle iletişime geçin.");
  if (user.company?.status === "SUSPENDED")
    throw new UserError("Firma hesabınız askıya alınmıştır. Detaylı bilgi için destek@isagi ile iletişime geçin.");
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  return user;
}

// ───────── Sayfa korumaları (Server Component) ─────────

export async function requireUserPage() {
  const u = await getCurrentUser();
  if (!u) redirect("/giris");
  return u;
}

export async function requireAdminPage(perm?: AdminPermission) {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/giris");
  if (!isAdminRole(u.role)) redirect(homePathForRole(u.role));
  if (perm && !hasAdminPermission(u, perm)) redirect("/admin/yetkisiz");
  return u;
}

export async function requireBuyerPage(perm?: CompanyPermission) {
  const u = await getCurrentUser();
  if (!u) redirect("/giris?tur=firma");
  if (!isBuyerRole(u.role) || !u.company) redirect(homePathForRole(u.role));
  if (perm && !hasCompanyPermission(u, perm)) redirect("/firma/yetkisiz");
  return u as SessionUser & { company: Company };
}

export async function requireSupplierPage(perm?: CompanyPermission) {
  const u = await getCurrentUser();
  if (!u) redirect("/giris?tur=toptanci");
  if (!isSupplierRole(u.role) || !u.company) redirect(homePathForRole(u.role));
  if (perm && !hasCompanyPermission(u, perm)) redirect("/toptanci/yetkisiz");
  return u as SessionUser & { company: Company };
}

// ───────── İşlem korumaları (Server Action / API) ─────────

export async function requireAdmin(perm?: AdminPermission) {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  if (!isAdminRole(u.role)) throw new AuthError();
  if (perm && !hasAdminPermission(u, perm)) throw new AuthError();
  return u;
}

export async function requireSuperAdmin() {
  const u = await requireAdmin();
  if (u.role !== "SUPER_ADMIN") throw new AuthError("Bu işlem yalnızca Süper Admin tarafından yapılabilir.");
  return u;
}

export async function requireBuyer(perm?: CompanyPermission) {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  if (!isBuyerRole(u.role) || !u.company) throw new AuthError();
  if (perm && !hasCompanyPermission(u, perm)) throw new AuthError();
  return u as SessionUser & { company: Company };
}

export async function requireSupplier(perm?: CompanyPermission) {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  if (!isSupplierRole(u.role) || !u.company) throw new AuthError();
  if (perm && !hasCompanyPermission(u, perm)) throw new AuthError();
  return u as SessionUser & { company: Company };
}

/** Herhangi bir firma kullanıcısı (alıcı veya tedarikçi). */
export async function requireCompanyUser(perm?: CompanyPermission) {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  if (!u.company || isAdminRole(u.role)) throw new AuthError();
  if (perm && !hasCompanyPermission(u, perm)) throw new AuthError();
  return u as SessionUser & { company: Company };
}

/** Ticari işlemler için firmanın doğrulanmış olması gerekir. */
export function assertApproved(company: Company) {
  if (company.status !== "APPROVED")
    throw new UserError(
      "Bu işlem için firmanızın doğrulanmış olması gerekir. Firma Bilgilerim sayfasından belgelerinizi yükleyerek doğrulama sürecini tamamlayabilirsiniz.",
    );
}
