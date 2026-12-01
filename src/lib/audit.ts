import "server-only";
import type { Prisma, User } from "@prisma/client";
import { db } from "./db";
import { clientIp } from "./auth";

/** Kritik işlemler için değiştirilemez işlem kaydı oluşturur. */
export async function audit(
  actor: Pick<User, "id" | "email" | "role" | "companyId"> | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  details?: Prisma.InputJsonValue,
) {
  let ip: string | null = null;
  try {
    ip = await clientIp();
  } catch {
    /* istek bağlamı dışında */
  }
  await db.auditLog.create({
    data: {
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      actorRole: actor?.role ?? null,
      companyId: actor?.companyId ?? null,
      action,
      entityType,
      entityId: entityId ?? null,
      details: details ?? undefined,
      ip,
    },
  });
}

export async function notifyCompany(companyId: string, title: string, body?: string, link?: string) {
  await db.notification.create({ data: { companyId, title, body, link } });
}

export async function notifyAdmins(title: string, body?: string, link?: string) {
  await db.notification.create({ data: { forAdmins: true, title, body, link } });
}
