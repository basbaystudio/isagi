import "server-only";
import { db } from "./db";

let last = 0;

/**
 * Zamana bağlı durum geçişleri (süresi dolan talepler, ihale son tarihleri, reklam yayın dönemleri).
 * MVP'de istek sırasında en fazla dakikada bir çalıştırılır; üretimde bir zamanlanmış görev (cron) ile çalıştırılmalıdır.
 */
export async function runMaintenance(force = false) {
  const now = new Date();
  if (!force && Date.now() - last < 60_000) return;
  last = Date.now();
  await db.$transaction([
    db.quoteRequest.updateMany({ where: { status: "PENDING", expiresAt: { lt: now } }, data: { status: "EXPIRED" } }),
    db.quote.updateMany({ where: { status: "SENT", validUntil: { lt: now } }, data: { status: "EXPIRED" } }),
    db.tender.updateMany({ where: { status: "OPEN", deadline: { lt: now } }, data: { status: "EVALUATION" } }),
    db.adCampaign.updateMany({ where: { status: "APPROVED", startDate: { lte: now } }, data: { status: "ACTIVE" } }),
    db.adCampaign.updateMany({ where: { status: { in: ["ACTIVE", "PAUSED", "APPROVED"] }, endDate: { lt: new Date(now.getTime() - 864e5) } }, data: { status: "COMPLETED" } }),
  ]);
  // Deneme süresi biten abonelikler ödeme beklemeye geçer, premium ayrıcalıkları kalkar
  const expired = await db.subscription.findMany({ where: { status: "TRIALING", trialEndsAt: { lt: now } }, select: { id: true, companyId: true } });
  if (expired.length) {
    await db.subscription.updateMany({ where: { id: { in: expired.map((e) => e.id) } }, data: { status: "PENDING_PAYMENT" } });
    for (const e of expired) {
      await db.company.update({ where: { id: e.companyId }, data: { isPremium: false } });
      await db.notification.create({ data: { companyId: e.companyId, title: "Ücretsiz deneme süreniz sona erdi", body: "Ticari işlemlere devam etmek için üyeliğinizi aktifleştirin." } });
    }
  }
  // Teklifi süresi dolan ve başka aktif teklifi olmayan talepler
  await db.quoteRequest.updateMany({
    where: { status: "QUOTED", expiresAt: { lt: now }, quotes: { none: { status: { in: ["SENT", "ACCEPTED"] } } } },
    data: { status: "EXPIRED" },
  });
}
