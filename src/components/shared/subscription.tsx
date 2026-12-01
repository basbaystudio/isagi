import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge, Table } from "@/components/ui";
import { formatDate, formatTL0 } from "@/lib/format";
import { SUBSCRIPTION_STATUS } from "@/lib/labels";
import { currentSubscription, monthStart } from "@/lib/subscription";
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

export async function SubscriptionPage({ companyId, type }: { companyId: string; type: "BUYER" | "SUPPLIER" }) {
  const [sub, all, pkgs, products, staff, rfqs, tenders] = await Promise.all([
    currentSubscription(companyId),
    db.subscription.findMany({ where: { companyId }, include: { package: true }, orderBy: { createdAt: "desc" } }),
    db.package.findMany({ where: { isActive: true, audience: { in: [type, "BOTH"] } }, orderBy: { sortOrder: "asc" } }),
    db.product.count({ where: { supplierId: companyId, status: { not: "REMOVED" } } }),
    db.user.count({ where: { companyId, isActive: true } }),
    db.quoteRequest.count({ where: { buyerId: companyId, createdAt: { gte: monthStart() } } }),
    db.tender.count({ where: { buyerId: companyId, status: { in: ["OPEN", "EVALUATION"] } } }),
  ]);
  const active = all.find((s) => s.status === "ACTIVE");
  const pending = all.find((s) => s.status === "PENDING_PAYMENT");
  return (
    <>
      <PageHeader title={type === "BUYER" ? "Üyelik Paketim" : "Abonelik Paketim"} description="Kurulum ücreti tek seferliktir; aylık abonelik ücreti her dönem ayrıca faturalandırılır." />
      {pending && (
        <div className="mb-6">
          <Notice tone="warn" title={`${pending.package.name} paketi için ödeme bekleniyor`}>
            {Number(pending.setupFeeAmount) > 0 && !pending.setupFeePaid && <>Kurulum ücreti: <b>{formatTL0(pending.setupFeeAmount)}</b> · </>}
            Aylık abonelik: <b>{formatTL0(pending.monthlyFeeAmount)}</b>. Ödemenizi havale/EFT ile yaptıktan sonra ISAGI finans ekibi aboneliğinizi aktifleştirir. (Bu MVP&apos;de online ödeme entegrasyonu yoktur.)
          </Notice>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Mevcut paket" className="lg:col-span-2">
          {sub ? (
            <DL
              items={[
                ["Paket", sub.package.name],
                ["Durum", <StatusBadge key="s" map={SUBSCRIPTION_STATUS} value={(active ?? sub).status} />],
                ["Aylık ücret", formatTL0((active ?? sub).monthlyFeeAmount)],
                ["Kurulum ücreti", `${formatTL0((active ?? sub).setupFeeAmount)} ${(active ?? sub).setupFeePaid ? "(ödendi)" : "(ödenmedi)"}`],
                ["Başlangıç", formatDate(active?.startDate)],
                ["Sonraki fatura", formatDate(active?.nextBillingDate)],
              ]}
            />
          ) : (
            <p className="text-sm text-slate-500">Aktif paketiniz yok.</p>
          )}
        </Card>
        <Card title="Kullanım limitleri">
          {sub ? (
            <div className="space-y-4">
              {type === "SUPPLIER" && <Meter label="Ürün" used={products} max={sub.package.maxProducts} />}
              <Meter label="Kullanıcı" used={staff} max={sub.package.maxStaff} />
              {type === "BUYER" && <Meter label="Bu ay teklif talebi" used={rfqs} max={sub.package.maxRfqPerMonth} />}
              {type === "BUYER" && <Meter label="Aktif ihale" used={tenders} max={sub.package.maxActiveTenders} />}
            </div>
          ) : <p className="text-sm text-slate-500">—</p>}
        </Card>
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Paketler</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {pkgs.map((p) => {
          const current = sub?.packageId === p.id;
          return (
            <div key={p.id} className={`card flex flex-col p-5 ${current ? "ring-2 ring-navy-700" : ""}`}>
              <p className="font-bold text-navy-900">{p.name}</p>
              <p className="mt-2 text-2xl font-black">{formatTL0(p.monthlyFee)}<span className="text-sm font-medium text-slate-500">/ay</span></p>
              <p className="text-xs text-slate-500">+ {formatTL0(p.setupFee)} kurulum (ilk üyelikte)</p>
              <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <div className="mt-4">
                {current ? <span className="btn btn-outline w-full cursor-default">Mevcut paketiniz</span> : (
                  <ActionButton action={requestPackageChangeAction} fields={{ packageId: p.id }} label="Bu pakete geç" className="btn btn-primary w-full" confirm={`${p.name} paketine geçiş talebi oluşturulsun mu?`} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Abonelik geçmişi</h2>
      <Table cols={[{ label: "Paket" }, { label: "Durum" }, { label: "Kurulum" }, { label: "Aylık" }, { label: "Başlangıç" }, { label: "Oluşturulma" }]}>
        {all.map((s) => (
          <tr key={s.id}>
            <td className="font-medium">{s.package.name}</td>
            <td><StatusBadge map={SUBSCRIPTION_STATUS} value={s.status} /></td>
            <td>{formatTL0(s.setupFeeAmount)} {s.setupFeePaid ? "✓" : ""}</td>
            <td>{formatTL0(s.monthlyFeeAmount)}</td>
            <td>{formatDate(s.startDate)}</td>
            <td>{formatDate(s.createdAt)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
