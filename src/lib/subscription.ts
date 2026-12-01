import "server-only";
import { db } from "./db";
import { UserError } from "./errors";
import { toNum } from "./format";

/** Firmanın güncel aboneliği: önce aktif, sonra deneme, sonra ödeme bekleyen. */
export async function currentSubscription(companyId: string) {
  const subs = await db.subscription.findMany({
    where: { companyId, status: { in: ["ACTIVE", "TRIALING", "PENDING_PAYMENT"] } },
    include: { package: true },
    orderBy: { createdAt: "desc" },
  });
  const rank = { ACTIVE: 0, TRIALING: 1, PENDING_PAYMENT: 2 } as Record<string, number>;
  return subs.sort((a, b) => rank[a.status] - rank[b.status])[0] ?? null;
}

export async function companyBalance(companyId: string) {
  const r = await db.transaction.aggregate({ where: { companyId, status: "COMPLETED", affectsBalance: true }, _sum: { amount: true } });
  return toNum(r._sum.amount);
}

type Limit = "maxProducts" | "maxStaff" | "maxRfqPerMonth" | "maxActiveTenders";
const LIMIT_LABEL: Record<Limit, string> = {
  maxProducts: "ürün",
  maxStaff: "personel",
  maxRfqPerMonth: "aylık teklif talebi",
  maxActiveTenders: "aktif ihale",
};

/** Paket kullanım limitini kontrol eder; aşılırsa açıklayıcı hata fırlatır. */
export async function assertLimit(companyId: string, limit: Limit, used: number) {
  const sub = await currentSubscription(companyId);
  if (!sub) throw new UserError("Aktif bir üyelik paketiniz bulunmuyor. Lütfen Üyelik Paketim sayfasından paket seçin.");
  const max = sub.package[limit];
  if (used >= max)
    throw new UserError(`${sub.package.name} paketinizde ${LIMIT_LABEL[limit]} limiti (${max}) doldu. Daha fazlası için paketinizi yükseltebilirsiniz.`);
}

export const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};
