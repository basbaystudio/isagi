import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge, Table } from "@/components/ui";
import { formatDate, formatTL0, toNum } from "@/lib/format";
import { BILLING_CYCLE, SUBSCRIPTION_STATUS } from "@/lib/labels";
import { currentSubscription, monthStart } from "@/lib/subscription";
import { FEE_LABELS, inTrial, type FeeKind } from "@/lib/fees";
import { requestPackageChangeAction } from "@/server/company-actions";

function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 100;
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-slate-600">{label}</span><span className="font-medium">{used} / {max}</span></div>
      <div className="mt-1 h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-brand-500" : "bg-navy-700"}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

const fee = (n: unknown) => (toNum(n as number) > 0 ? formatTL0(n as number) : "Ücretsiz");

export async function SubscriptionPage({ companyId, type }: { companyId: string; type: "BUYER" | "SUPPLIER" }) {
  const [sub, all, pkgs, products, staff, rfqs, tenders, feesPaid] = await Promise.all([
    currentSubscription(companyId),
    db.subscription.findMany({ where: { companyId }, include: { package: true }, orderBy: { createdAt: "desc" } }),
    db.package.findMany({ where: { isActive: true, audience: { in: [type, "BOTH"] } }, orderBy: { sortOrder: "asc" } }),
    db.product.count({ where: { supplierId: companyId, status: { not: "REMOVED" } } }),
    db.user.count({ where: { companyId, isActive: true } }),
    db.quoteRequest.count({ where: { buyerId: companyId, createdAt: { gte: monthStart() } } }),
    db.tender.count({ where: { ownerId: companyId, status: { in: ["OPEN", "EVALUATION"] } } }),
    db.transaction.aggregate({ where: { companyId, type: "TRANSACTION_FEE", status: "COMPLETED" }, _sum: { revenue: true }, _count: true }),
  ]);
  const pending = all.find((s) => s.status === "PENDING_PAYMENT");
  const trial = sub && inTrial(sub);
  const daysLeft = trial && sub.trialEndsAt ? Math.ceil((sub.trialEndsAt.getTime() - Date.now()) / 864e5) : 0;
  const feeKinds: FeeKind[] = type === "BUYER" ? ["tenderBidFee", "rfqCreateFee", "orderCreateFee"] : ["tenderCreateFee", "quoteFee"];
  return (
    <>
      <PageHeader title={type === "BUYER" ? "Üyelik Paketim" : "Abonelik Paketim"} description="Ücretsiz deneme süresince tüm paket özellikleri kullanılabilir ve işlem ücreti alınmaz." />
      {trial && <div className="mb-4"><Notice tone="success" title={`Ücretsiz deneme: ${daysLeft} gün kaldı`}>Deneme süreniz {formatDate(sub.trialEndsAt)} tarihinde sona erer. Kesintisiz devam etmek için aşağıdan paketinizi seçip havale/EFT ile ödeme yapabilirsiniz.</Notice></div>}
      {pending && (
        <div className="mb-4">
          <Notice tone="warn" title={`${pending.package.name} için ödeme bekleniyor`}>
            {BILLING_CYCLE[pending.billingCycle]} üyelik ücreti: <b>{formatTL0(toNum(pending.periodFeeAmount) || pending.monthlyFeeAmount)}</b>
            {toNum(pending.setupFeeAmount) > 0 && !pending.setupFeePaid && <> · Kurulum ücreti: <b>{formatTL0(pending.setupFeeAmount)}</b></>}. Ödemenizi havale/EFT ile yaptıktan sonra ISAGI finans ekibi üyeliğinizi aktifleştirir. (Bu MVP&apos;de online ödeme entegrasyonu yoktur.)
          </Notice>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Mevcut paket" className="lg:col-span-2">
          {sub ? (
            <DL
              items={[
                ["Paket", <span key="p" className="font-semibold">{sub.package.name} {sub.package.tier === "PREMIUM" && <span className="ml-1 rounded bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Premium</span>}</span>],
                ["Durum", <StatusBadge key="s" map={SUBSCRIPTION_STATUS} value={sub.status} />],
                ["Ödeme dönemi", BILLING_CYCLE[sub.billingCycle]],
                ["Dönem ücreti", formatTL0(toNum(sub.periodFeeAmount) || sub.monthlyFeeAmount)],
                ["Deneme bitişi", formatDate(sub.trialEndsAt)],
                ["Sonraki fatura", formatDate(sub.nextBillingDate)],
                ["Ödenen işlem ücretleri", `${formatTL0(feesPaid._sum.revenue)} (${feesPaid._count} işlem)`],
              ]}
            />
          ) : (
            <p className="text-sm text-slate-500">Aktif paketiniz yok. Aşağıdan bir paket seçin.</p>
          )}
          {sub && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-sm font-semibold">Paketinizdeki işlem ücretleri {trial && <span className="font-normal text-emerald-700">(deneme süresince ücretsiz)</span>}</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {feeKinds.map((k) => (
                  <div key={k} className="rounded-lg bg-slate-50 px-3 py-2 text-sm"><p className="text-xs text-slate-500">{FEE_LABELS[k]}</p><p className="font-semibold">{fee(sub.package[k])}</p></div>
                ))}
              </div>
            </div>
          )}
        </Card>
        <Card title="Kullanım limitleri">
          {sub ? (
            <div className="space-y-4">
              {type === "SUPPLIER" && <Meter label="Ürün" used={products} max={sub.package.maxProducts} />}
              <Meter label="Kullanıcı" used={staff} max={sub.package.maxStaff} />
              {type === "BUYER" && <Meter label="Bu ay teklif talebi" used={rfqs} max={sub.package.maxRfqPerMonth} />}
              {type === "SUPPLIER" && <Meter label="Aktif ihale" used={tenders} max={sub.package.maxActiveTenders} />}
            </div>
          ) : <p className="text-sm text-slate-500">—</p>}
        </Card>
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Paketler</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {pkgs.map((p) => {
          const current = sub?.packageId === p.id;
          const premium = p.tier === "PREMIUM";
          return (
            <div key={p.id} className={`relative flex flex-col rounded-xl p-5 ${premium ? "bg-navy-900 text-white" : "card"} ${current ? "ring-2 ring-brand-500" : ""}`}>
              {premium && <span className="absolute -top-2.5 right-4 rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Premium</span>}
              <p className={`font-bold ${premium ? "text-white" : "text-navy-900"}`}>{p.name}</p>
              <p className="mt-2 text-2xl font-black">{formatTL0(p.monthlyFee)}<span className={`text-sm font-medium ${premium ? "text-navy-200" : "text-slate-500"}`}>/ay</span> <span className={`text-sm font-medium ${premium ? "text-navy-200" : "text-slate-500"}`}>· {formatTL0(p.yearlyFee)}/yıl</span></p>
              <ul className={`mt-3 flex-1 space-y-1 text-sm ${premium ? "text-navy-100" : "text-slate-600"}`}>{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <div className={`mt-3 grid grid-cols-2 gap-1 text-xs ${premium ? "text-navy-200" : "text-slate-500"}`}>{feeKinds.map((k) => <span key={k}>{FEE_LABELS[k]}: <b>{fee(p[k])}</b></span>)}</div>
              <div className="mt-4 flex flex-wrap gap-2">
                {(["MONTHLY", "YEARLY"] as const).map((c) => {
                  const isCur = current && sub?.billingCycle === c;
                  return isCur ? (
                    <span key={c} className="btn btn-outline btn-sm cursor-default">Mevcut ({BILLING_CYCLE[c]})</span>
                  ) : (
                    <ActionButton key={c} action={requestPackageChangeAction} fields={{ packageId: p.id, cycle: c }} label={`${BILLING_CYCLE[c]} seç`} className={`btn btn-sm ${premium ? "btn-accent" : "btn-primary"}`} confirm={`${p.name} – ${BILLING_CYCLE[c]} (${formatTL0(c === "YEARLY" ? p.yearlyFee : p.monthlyFee)}) seçilsin mi?`} />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Abonelik geçmişi</h2>
      <Table cols={[{ label: "Paket" }, { label: "Durum" }, { label: "Dönem" }, { label: "Ücret" }, { label: "Başlangıç" }, { label: "Oluşturulma" }]}>
        {all.map((s) => (
          <tr key={s.id}>
            <td className="font-medium">{s.package.name}</td>
            <td><StatusBadge map={SUBSCRIPTION_STATUS} value={s.status} /></td>
            <td>{BILLING_CYCLE[s.billingCycle]}</td>
            <td>{formatTL0(toNum(s.periodFeeAmount) || s.monthlyFeeAmount)}</td>
            <td>{formatDate(s.startDate)}</td>
            <td>{formatDate(s.createdAt)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
