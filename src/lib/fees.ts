import "server-only";
import type { Package, Subscription } from "@prisma/client";
import { db } from "./db";
import { UserError } from "./errors";
import { formatTL, toNum } from "./format";
import { companyBalance, currentSubscription } from "./subscription";

/**
 * İşlem ücretleri (bkz. fiyatlandırma: ihale oluşturma, ihaleye teklif, teklif verme, sipariş oluşturma).
 * - Ücretsiz deneme süresince işlem ücreti alınmaz.
 * - Ücret, işlem başarıyla oluşturulduktan sonra firma bakiyesinden düşülür; bakiye önceden kontrol edilir.
 * - Deneme süresi bitmiş ve üyeliği aktifleştirilmemiş firmalar ticari işlem yapamaz.
 */
export type FeeKind = "tenderCreateFee" | "tenderBidFee" | "rfqCreateFee" | "quoteFee" | "orderCreateFee";

export const FEE_LABELS: Record<FeeKind, string> = {
  tenderCreateFee: "İhale oluşturma",
  tenderBidFee: "İhaleye teklif verme",
  rfqCreateFee: "Teklif talebi oluşturma",
  quoteFee: "Teklif verme",
  orderCreateFee: "Sipariş oluşturma",
};

export function inTrial(sub: Pick<Subscription, "status" | "trialEndsAt">) {
  return sub.status === "TRIALING" && !!sub.trialEndsAt && sub.trialEndsAt > new Date();
}

export type PreparedFee = { kind: FeeKind; amount: number; companyId: string; packageName: string; trial: boolean };

/** İşlemden ÖNCE çağrılır: üyelik ve bakiye kontrolü. */
export async function prepareFee(companyId: string, kind: FeeKind): Promise<PreparedFee> {
  const sub = await currentSubscription(companyId);
  if (!sub || !(sub.status === "ACTIVE" || inTrial(sub)))
    throw new UserError("Ücretsiz deneme süreniz sona erdi veya aktif üyeliğiniz bulunmuyor. Ticari işlemlere devam etmek için üyeliğinizi aktifleştirin (Üyelik / Abonelik Paketim).");
  const trial = inTrial(sub);
  const amount = trial ? 0 : toNum((sub.package as Package)[kind]);
  if (amount > 0) {
    const bal = await companyBalance(companyId);
    if (bal < amount)
      throw new UserError(`${FEE_LABELS[kind]} işlem ücreti ${formatTL(amount)}; bakiyeniz ${formatTL(bal)}. Lütfen Bakiye İşlemleri sayfasından bakiye yükleyin.`);
  }
  return { kind, amount, companyId, packageName: sub.package.name, trial };
}

/** İşlem başarıyla oluşturulduktan SONRA çağrılır. */
export async function recordFee(f: PreparedFee, userId: string, reference: string) {
  if (f.amount <= 0) return "";
  await db.transaction.create({
    data: {
      companyId: f.companyId,
      type: "TRANSACTION_FEE",
      amount: -f.amount,
      revenue: f.amount,
      status: "COMPLETED",
      description: `${FEE_LABELS[f.kind]} işlem ücreti (${f.packageName})`,
      reference,
      createdById: userId,
      processedAt: new Date(),
    },
  });
  return ` İşlem ücreti ${formatTL(f.amount)} bakiyenizden düşüldü.`;
}

/** Firmanın Premium bayrağını geçerli aboneliğe göre günceller. */
export async function syncPremium(companyId: string) {
  const sub = await currentSubscription(companyId);
  const premium = !!sub && sub.package.tier === "PREMIUM" && (sub.status === "ACTIVE" || inTrial(sub));
  await db.company.update({ where: { id: companyId }, data: { isPremium: premium } });
  return premium;
}
