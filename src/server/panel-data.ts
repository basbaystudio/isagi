import "server-only";
import { db } from "@/lib/db";

export async function unreadMessages(companyId: string) {
  return db.message.count({
    where: { readAt: null, senderCompanyId: { not: companyId }, conversation: { OR: [{ buyerId: companyId }, { supplierId: companyId }] } },
  });
}

export async function unreadNotifications(companyId: string) {
  return db.notification.count({ where: { companyId, readAt: null } });
}
