import { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { BarSeries, Donut, LineSeries } from "@/components/charts";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { formatPercent, formatTL } from "@/lib/format";
import { monthly } from "@/lib/stats";
import { ORDER_STATUS, labelOf } from "@/lib/labels";

export const metadata = { title: "Platform Raporları" };

export default async function PlatformReports() {
  await requireAdminPage("reports.view");
  const m = 12;
  const [buyers, suppliers, rfqs, orders, tenders, gmv, orderStatus, catProducts, quotes, rfqTotal] = await Promise.all([
    monthly("Company", { where: Prisma.sql`type = 'BUYER'`, months: m }),
    monthly("Company", { where: Prisma.sql`type = 'SUPPLIER'`, months: m }),
    monthly("QuoteRequest", { months: m }),
    monthly("Order", { months: m }),
    monthly("Tender", { months: m }),
    monthly("Order", { where: Prisma.sql`status <> 'CANCELLED'`, sum: "totalAmount", months: m }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.$queryRaw<{ name: string; n: number }[]>`SELECT p.name, COUNT(pr.id)::int n FROM "Product" pr JOIN "Category" c ON c.id = pr."categoryId" JOIN "Category" p ON p.id = c."parentId" WHERE pr.status = 'ACTIVE' GROUP BY p.name ORDER BY n DESC LIMIT 8`,
    db.quote.count(),
    db.quoteRequest.count(),
  ]);
  const converted = await db.quoteRequest.count({ where: { status: "CONVERTED" } });
  const growth = buyers.map((b, i) => ({ ay: b.label, alici: b.value, tedarikci: suppliers[i].value }));
  const activity = rfqs.map((r, i) => ({ ay: r.label, talep: r.value, siparis: orders[i].value, ihale: tenders[i].value }));
  return (
    <>
      <PageHeader title="Platform Raporları" description="Kullanıcı büyümesi, ticari aktivite ve dönüşüm oranları (son 12 ay)." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Teklif talebi → teklif" value={rfqTotal ? formatPercent(Math.min(1, quotes / rfqTotal)) : "—"} hint={`${quotes} teklif / ${rfqTotal} talep`} />
        <StatCard label="Talep → sipariş dönüşümü" value={rfqTotal ? formatPercent(converted / rfqTotal) : "—"} tone="green" />
        <StatCard label="Platform üzerinden yönetilen sipariş hacmi" value={formatTL(gmv.reduce((a, x) => a + x.value, 0))} hint="İptaller hariç, son 12 ay (ödemeler platform dışı)" tone="orange" />
        <StatCard label="Toplam sipariş" value={orderStatus.reduce((a, x) => a + x._count, 0)} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Yeni firma kayıtları"><BarSeries data={growth} x="ay" series={[{ key: "alici", label: "Alıcı" }, { key: "tedarikci", label: "Tedarikçi" }]} /></Card>
        <Card title="Ticari aktivite (adet)"><LineSeries data={activity} x="ay" series={[{ key: "talep", label: "Teklif talebi" }, { key: "siparis", label: "Sipariş" }, { key: "ihale", label: "İhale" }]} /></Card>
        <Card title="Aylık sipariş hacmi"><BarSeries data={gmv.map((g) => ({ ay: g.label, hacim: g.value }))} x="ay" series={[{ key: "hacim", label: "Sipariş hacmi" }]} money /></Card>
        <Card title="Sipariş durum dağılımı"><Donut data={orderStatus.sort((a, b) => b._count - a._count).slice(0, 4).map((s) => ({ name: labelOf(ORDER_STATUS, s.status), value: s._count })).concat(orderStatus.length > 4 ? [{ name: "Diğer", value: orderStatus.sort((a, b) => b._count - a._count).slice(4).reduce((a, x) => a + x._count, 0) }] : []).slice(0, 4)} /></Card>
        <Card title="Kategorilere göre aktif ürün" className="lg:col-span-2"><BarSeries data={catProducts.map((c) => ({ kategori: c.name, urun: c.n }))} x="kategori" series={[{ key: "urun", label: "Ürün" }]} /></Card>
      </div>
    </>
  );
}
