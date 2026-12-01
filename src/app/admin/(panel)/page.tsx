import Link from "next/link";
import { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { AreaSeries, BarSeries, Donut, LineSeries } from "@/components/charts";
import { formatNumber, formatPercent, formatTL, formatTL0, toNum } from "@/lib/format";
import { monthly } from "@/lib/stats";
import { hasAdminPermission } from "@/lib/permissions";

export default async function AdminDashboard() {
  const u = await requireAdminPage();
  const finance = hasAdminPermission(u, "finance.view");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const m0 = new Date(today.getFullYear(), today.getMonth(), 1);
  const rev = (type: string, since?: Date) => db.transaction.aggregate({ where: { type: type as never, status: "COMPLETED", ...(since ? { createdAt: { gte: since } } : {}) }, _sum: { revenue: true } });
  const [companies, approved, pending, suppliers, products, quotesToday, quotesMonth, samples, ordersActive, ordersDone, tenders, subs, setupRev, subRevMonth, adRev, risky, complaints, regM, quoteM, rfqM, adM, revSetupM, revSubM, revAdM, txRev, revTxM, trials] = await Promise.all([
    db.company.count(),
    db.company.count({ where: { status: "APPROVED" } }),
    db.company.count({ where: { status: { in: ["NEW", "IN_REVIEW", "DOCS_REQUESTED"] } } }),
    db.company.count({ where: { type: "SUPPLIER" } }),
    db.product.count({ where: { status: { not: "REMOVED" } } }),
    db.quote.count({ where: { createdAt: { gte: today } } }),
    db.quote.count({ where: { createdAt: { gte: m0 } } }),
    db.sampleRequest.count(),
    db.order.count({ where: { status: { in: ["PENDING_APPROVAL", "APPROVED", "PREPARING", "SHIPPED", "DELIVERED", "DISPUTED"] } } }),
    db.order.count({ where: { status: "COMPLETED" } }),
    db.tender.count({ where: { status: "OPEN" } }),
    db.subscription.count({ where: { status: "ACTIVE" } }),
    rev("SETUP_FEE"),
    rev("SUBSCRIPTION", m0),
    rev("AD_PAYMENT"),
    db.company.count({ where: { riskLevel: { in: ["HIGH", "UNDER_REVIEW", "ATTENTION"] } } }),
    db.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    monthly("Company"),
    monthly("Quote"),
    monthly("QuoteRequest"),
    db.$queryRaw<{ m: string; i: number; c: number }[]>`SELECT to_char(date_trunc('month', date), 'YYYY-MM') m, SUM(impressions)::int i, SUM(clicks)::int c FROM "AdDailyStat" WHERE date >= date_trunc('month', now()) - interval '5 months' GROUP BY 1`,
    monthly("Transaction", { where: Prisma.sql`type = 'SETUP_FEE' AND status = 'COMPLETED'`, sum: "revenue" }),
    monthly("Transaction", { where: Prisma.sql`type = 'SUBSCRIPTION' AND status = 'COMPLETED'`, sum: "revenue" }),
    monthly("Transaction", { where: Prisma.sql`type = 'AD_PAYMENT' AND status = 'COMPLETED'`, sum: "revenue" }),
    rev("TRANSACTION_FEE"),
    monthly("Transaction", { where: Prisma.sql`type = 'TRANSACTION_FEE' AND status = 'COMPLETED'`, sum: "revenue" }),
    db.subscription.count({ where: { status: "TRIALING" } }),
  ]);
  const growth = regM.map((m, i) => ({ ay: m.label, firma: m.value, talep: rfqM[i].value, teklif: quoteM[i].value }));
  const revenue = revSetupM.map((m, i) => ({ ay: m.label, kurulum: m.value, abonelik: revSubM[i].value, reklam: revAdM[i].value, islem: revTxM[i].value }));
  const adSeries = regM.map((m) => { const r = adM.find((x) => x.m === m.key); return { ay: m.label, gosterim: r?.i ?? 0, tiklama: r?.c ?? 0 }; });
  const totalImp = adSeries.reduce((a, x) => a + x.gosterim, 0);
  const totalClk = adSeries.reduce((a, x) => a + x.tiklama, 0);
  return (
    <>
      <PageHeader title="Genel Bakış" description="Platformun tamamına ait anlık göstergeler" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Kayıtlı firma" value={companies} href="/admin/firmalar" />
        <StatCard label="Onaylı firma" value={approved} tone="green" />
        <StatCard label="Bekleyen başvuru" value={pending} tone="orange" href="/admin/dogrulama" />
        <StatCard label="Toplam tedarikçi" value={suppliers} href="/admin/tedarikciler" />
        <StatCard label="Toplam ürün" value={products} href="/admin/urunler" />
        <StatCard label="Teklif (bugün / ay)" value={`${quotesToday} / ${quotesMonth}`} href="/admin/teklifler" />
        <StatCard label="Numune talebi" value={samples} href="/admin/numuneler" />
        <StatCard label="Aktif sipariş" value={ordersActive} href="/admin/siparisler" />
        <StatCard label="Tamamlanan sipariş" value={ordersDone} tone="green" />
        <StatCard label="Aktif ihale" value={tenders} href="/admin/ihaleler" />
        <StatCard label="Aktif abonelik / deneme" value={`${subs} / ${trials}`} href="/admin/abonelikler" />
        <StatCard label="Riskli firma" value={risky} tone="red" href="/admin/risk" />
        {finance && <StatCard label="Kurulum geliri (toplam)" value={formatTL0(setupRev._sum.revenue)} tone="green" href="/admin/kurulum-ucretleri" />}
        {finance && <StatCard label="Abonelik geliri (bu ay)" value={formatTL0(subRevMonth._sum.revenue)} tone="green" href="/admin/abonelikler" />}
        {finance && <StatCard label="Reklam geliri (toplam)" value={formatTL0(adRev._sum.revenue)} tone="green" href="/admin/reklam-performansi" />}
        {finance && <StatCard label="İşlem ücreti geliri" value={formatTL0(txRev._sum.revenue)} tone="green" href="/admin/finans" />}
        <StatCard label="Bekleyen şikâyet" value={complaints} tone="orange" href="/admin/sikayetler" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Aylık büyüme – yeni firma kayıtları"><BarSeries data={growth} x="ay" series={[{ key: "firma", label: "Yeni firma" }]} /></Card>
        <Card title="Aylık teklif talebi ve teklif sayısı"><LineSeries data={growth} x="ay" series={[{ key: "talep", label: "Teklif talebi" }, { key: "teklif", label: "Verilen teklif" }]} /></Card>
        {finance && <Card title="Aylık gelir (üyelik + işlem ücreti + reklam + kurulum)"><BarSeries data={revenue} x="ay" series={[{ key: "abonelik", label: "Üyelik" }, { key: "islem", label: "İşlem ücreti" }, { key: "reklam", label: "Reklam" }, { key: "kurulum", label: "Kurulum" }]} money stacked /></Card>}
        {finance && (
          <Card title="Gelir dağılımı (tüm zamanlar)">
            <Donut money data={[{ name: "Üyelikler", value: revSubM.reduce((a, x) => a + x.value, 0) }, { name: "İşlem ücretleri", value: toNum(txRev._sum.revenue) }, { name: "Reklamlar", value: toNum(adRev._sum.revenue) }, { name: "Kurulum ücretleri", value: toNum(setupRev._sum.revenue) }]} />
            <p className="mt-2 text-xs text-slate-500">Üyelik dilimi son 6 ayı kapsar. Ayrıntı için <Link href="/admin/finans" className="link">Finansal Raporlar</Link>.</p>
          </Card>
        )}
        <Card title={`Reklam performansı – gösterim (CTR ${totalImp ? formatPercent(totalClk / totalImp) : "—"})`} className="xl:col-span-2">
          <AreaSeries data={adSeries} x="ay" series={[{ key: "gosterim", label: "Gösterim" }]} height={220} />
          <p className="mt-2 text-xs text-slate-500">Son 6 ay: {formatNumber(totalImp)} gösterim, {formatNumber(totalClk)} tıklama. Tıklama verileri gösterimle aynı ölçekte olmadığından ayrı raporlanır: <Link className="link" href="/admin/reklam-performansi">Reklam Performansı</Link>.</p>
        </Card>
      </div>
    </>
  );
}
