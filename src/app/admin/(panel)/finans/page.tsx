import { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { BarSeries, Donut } from "@/components/charts";
import { Card, PageHeader, StatCard, Table } from "@/components/ui";
import { formatTL, toNum } from "@/lib/format";
import { monthly } from "@/lib/stats";

export const metadata = { title: "Finansal Raporlar" };

export default async function Finance() {
  await requireAdminPage("finance.view");
  const months = 12;
  const q = (type: string) => monthly("Transaction", { where: Prisma.sql`type = ${type}::"TransactionType" AND status = 'COMPLETED'`, sum: "revenue", months });
  const [setup, sub, ad, txf, totals, byPkg, topSpenders, mrr, balances] = await Promise.all([
    q("SETUP_FEE"),
    q("SUBSCRIPTION"),
    q("AD_PAYMENT"),
    q("TRANSACTION_FEE"),
    db.transaction.groupBy({ by: ["type"], where: { status: "COMPLETED" }, _sum: { revenue: true } }),
    db.subscription.groupBy({ by: ["packageId"], where: { status: "ACTIVE" }, _count: true, _sum: { monthlyFeeAmount: true } }),
    db.transaction.groupBy({ by: ["companyId"], where: { status: "COMPLETED", revenue: { gt: 0 } }, _sum: { revenue: true }, orderBy: { _sum: { revenue: "desc" } }, take: 8 }),
    db.subscription.aggregate({ where: { status: "ACTIVE" }, _sum: { monthlyFeeAmount: true } }),
    db.transaction.aggregate({ where: { status: "COMPLETED", affectsBalance: true }, _sum: { amount: true } }),
  ]);
  const [pkgs, companies] = await Promise.all([
    db.package.findMany({ where: { id: { in: byPkg.map((b) => b.packageId) } } }),
    db.company.findMany({ where: { id: { in: topSpenders.map((t) => t.companyId) } }, select: { id: true, name: true } }),
  ]);
  const t = (k: string) => toNum(totals.find((x) => x.type === k)?._sum.revenue);
  const total = t("SETUP_FEE") + t("SUBSCRIPTION") + t("AD_PAYMENT") + t("TRANSACTION_FEE");
  const series = setup.map((m, i) => ({ ay: m.label, kurulum: m.value, abonelik: sub[i].value, reklam: ad[i].value, islem: txf[i].value }));
  const last = series[series.length - 1];
  return (
    <>
      <PageHeader title="Finansal Raporlar" description="Platform gelirleri (tahsil edilmiş). Alıcı–tedarikçi arasındaki ticari ödemeler platform dışında gerçekleştiği için gelire dahil değildir." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <StatCard label="Toplam gelir" value={formatTL(total)} tone="green" />
        <StatCard label="Kurulum ücretleri" value={formatTL(t("SETUP_FEE"))} />
        <StatCard label="Abonelik gelirleri" value={formatTL(t("SUBSCRIPTION"))} />
        <StatCard label="Reklam gelirleri" value={formatTL(t("AD_PAYMENT"))} />
        <StatCard label="İşlem ücretleri" value={formatTL(t("TRANSACTION_FEE"))} />
        <StatCard label="MRR (aktif abonelik)" value={formatTL(mrr._sum.monthlyFeeAmount)} tone="orange" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Aylık gelir (son 12 ay)" className="lg:col-span-2"><BarSeries data={series} x="ay" series={[{ key: "abonelik", label: "Üyelik" }, { key: "islem", label: "İşlem ücreti" }, { key: "reklam", label: "Reklam" }, { key: "kurulum", label: "Kurulum" }]} money stacked height={300} /></Card>
        <Card title="Gelir dağılımı"><Donut money data={[{ name: "Üyelik", value: t("SUBSCRIPTION") }, { name: "İşlem ücreti", value: t("TRANSACTION_FEE") }, { name: "Reklam", value: t("AD_PAYMENT") }, { name: "Kurulum", value: t("SETUP_FEE") }]} /></Card>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Pakete göre aktif abonelik" pad={false}>
          <table className="tbl"><thead><tr><th>Paket</th><th>Abone</th><th className="text-right">Aylık gelir</th></tr></thead>
            <tbody>{byPkg.map((b) => <tr key={b.packageId}><td>{pkgs.find((p) => p.id === b.packageId)?.name}</td><td>{b._count}</td><td className="text-right">{formatTL(b._sum.monthlyFeeAmount)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="En çok gelir sağlayan firmalar" pad={false}>
          <table className="tbl"><thead><tr><th>Firma</th><th className="text-right">Toplam</th></tr></thead>
            <tbody>{topSpenders.map((s) => <tr key={s.companyId}><td>{companies.find((c) => c.id === s.companyId)?.name}</td><td className="text-right">{formatTL(s._sum.revenue)}</td></tr>)}</tbody></table>
        </Card>
      </div>
      <div className="mt-6">
        <Table cols={[{ label: "Ay" }, { label: "Üyelik", className: "text-right" }, { label: "İşlem ücreti", className: "text-right" }, { label: "Reklam", className: "text-right" }, { label: "Kurulum", className: "text-right" }, { label: "Toplam", className: "text-right" }]}>
          {[...series].reverse().map((r) => <tr key={r.ay}><td>{r.ay}</td><td className="text-right">{formatTL(r.abonelik)}</td><td className="text-right">{formatTL(r.islem)}</td><td className="text-right">{formatTL(r.reklam)}</td><td className="text-right">{formatTL(r.kurulum)}</td><td className="text-right font-semibold">{formatTL(r.kurulum + r.abonelik + r.reklam + r.islem)}</td></tr>)}
        </Table>
        <p className="mt-2 text-xs text-slate-500">Bu ay: {formatTL(last.kurulum + last.abonelik + last.reklam + last.islem)} · Firmalarda bekleyen toplam bakiye (yükümlülük): {formatTL(balances._sum.amount)}</p>
      </div>
    </>
  );
}
