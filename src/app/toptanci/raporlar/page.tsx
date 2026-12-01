import { Prisma } from "@prisma/client";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { Card, Notice, PageHeader, PremiumBadge, StatCard } from "@/components/ui";
import { BarSeries, LineSeries } from "@/components/charts";
import { formatNumber, formatPercent, formatTL } from "@/lib/format";
import { monthly } from "@/lib/stats";

export const metadata = { title: "Performans Raporlarım" };

export default async function Reports() {
  const u = await requireSupplierPage();
  const cid = u.company.id;
  const w = Prisma.sql`"supplierId" = ${cid}`;
  const [rfqM, quoteM, orderM, revM, prodViews, quotes, bidStats, topProducts, adStats] = await Promise.all([
    monthly("QuoteRequest", { where: w }),
    monthly("Quote", { where: w }),
    monthly("Order", { where: Prisma.sql`"supplierId" = ${cid} AND status <> 'CANCELLED'` }),
    monthly("Order", { where: Prisma.sql`"supplierId" = ${cid} AND status IN ('DELIVERED','COMPLETED')`, sum: "totalAmount" }),
    db.product.aggregate({ where: { supplierId: cid }, _sum: { views: true } }),
    db.quote.groupBy({ by: ["status"], where: { supplierId: cid }, _count: true }),
    db.tender.groupBy({ by: ["status"], where: { ownerId: cid }, _count: true }),
    db.product.findMany({ where: { supplierId: cid }, orderBy: { views: "desc" }, take: 5, select: { name: true, views: true, _count: { select: { rfqs: true, orders: true } } } }),
    db.adCampaign.aggregate({ where: { supplierId: cid }, _sum: { impressions: true, clicks: true, totalPrice: true } }),
  ]);
  const qc = (s: string) => quotes.find((q) => q.status === s)?._count ?? 0;
  const bc = (s: string) => bidStats.find((q) => q.status === s)?._count ?? 0;
  const won = qc("ACCEPTED") + qc("CONVERTED");
  const decided = won + qc("REJECTED");
  const trend = rfqM.map((m, i) => ({ ay: m.label, talep: m.value, teklif: quoteM[i].value, siparis: orderM[i].value }));
  const imp = adStats._sum.impressions ?? 0;
  const clk = adStats._sum.clicks ?? 0;
  return (
    <>
      <PageHeader title="Performans Raporlarım" description="Son 6 ayın satış ve teklif performansı." actions={u.company.isPremium ? <PremiumBadge label="Premium raporlar" /> : undefined} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Profil görüntülenme" value={formatNumber(u.company.profileViews)} />
        <StatCard label="Ürün görüntülenme" value={formatNumber(prodViews._sum.views)} />
        <StatCard label="Teklif kazanma oranı" value={decided ? formatPercent(won / decided) : "—"} hint={`${won} kabul / ${decided} sonuçlanan`} tone="green" />
        <StatCard label="Sonuçlanan ihalelerim" value={`${bc("AWARDED")} / ${bidStats.reduce((a, x) => a + x._count, 0)}`} tone="orange" />
        <StatCard label="Reklam gösterimi" value={formatNumber(imp)} />
        <StatCard label="Reklam tıklaması" value={formatNumber(clk)} hint={`CTR ${imp ? formatPercent(clk / imp) : "—"}`} />
        <StatCard label="Reklam harcaması" value={formatTL(adStats._sum.totalPrice)} />
        <StatCard label="Puan" value={u.company.rating ? u.company.rating.toFixed(1) : "—"} hint={`${u.company.ratingCount} değerlendirme`} />
      </div>
      {!u.company.isPremium ? (
        <div className="mt-6"><Notice tone="info" title="Grafikli performans raporları Premium pakette">Aylık teklif hunisi, satış grafikleri ve ürün bazlı ilgi analizi Toptancı Premium paketine dahildir. <Link href="/toptanci/abonelik" className="font-semibold underline">Paketleri karşılaştır</Link></Notice></div>
      ) : (<>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Teklif hunisi (aylık adet)"><LineSeries data={trend} x="ay" series={[{ key: "talep", label: "Gelen talep" }, { key: "teklif", label: "Verilen teklif" }, { key: "siparis", label: "Sipariş" }]} /></Card>
        <Card title="Teslim edilen satış tutarı (aylık)"><BarSeries data={revM.map((m) => ({ ay: m.label, tutar: m.value }))} x="ay" series={[{ key: "tutar", label: "Satış" }]} money /></Card>
      </div>
      <Card title="En çok ilgi gören ürünler" className="mt-6" pad={false}>
        <table className="tbl">
          <thead><tr><th>Ürün</th><th>Görüntülenme</th><th>Teklif talebi</th><th>Sipariş</th></tr></thead>
          <tbody>{topProducts.map((p) => <tr key={p.name}><td>{p.name}</td><td>{formatNumber(p.views)}</td><td>{p._count.rfqs}</td><td>{p._count.orders}</td></tr>)}</tbody>
        </table>
      </Card>
      </>)}
    </>
  );
}
