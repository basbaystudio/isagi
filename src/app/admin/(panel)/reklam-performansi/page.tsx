import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { BarSeries, LineSeries } from "@/components/charts";
import { ListToolbar } from "@/components/list-toolbar";
import { Card, EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber, formatPercent, formatTL } from "@/lib/format";
import { AD_SLOT_TYPE, AD_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Reklam Performansı" };

export default async function AdPerformance({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("ads.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { gosterim: "impressions", tiklama: "clicks", tutar: "totalPrice", tarih: "startDate" }, defaultSort: "gosterim:desc" });
  const status = enumOrUndef(lp.get("durum"), AD_STATUS);
  const type = enumOrUndef(lp.get("tur"), AD_SLOT_TYPE);
  const where: Prisma.AdCampaignWhereInput = { status: status ?? { in: ["ACTIVE", "PAUSED", "COMPLETED", "APPROVED", "CANCELLED"] }, ...(type ? { slot: { type } } : {}), ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { supplier: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total, agg, daily, byCat] = await Promise.all([
    db.adCampaign.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { slot: { include: { category: true } }, supplier: { select: { name: true } } } }),
    db.adCampaign.count({ where }),
    db.adCampaign.aggregate({ where, _sum: { impressions: true, clicks: true, totalPrice: true } }),
    db.$queryRaw<{ d: string; i: number; c: number }[]>`SELECT to_char(date,'DD.MM') d, SUM(impressions)::int i, SUM(clicks)::int c FROM "AdDailyStat" WHERE date >= now() - interval '30 days' GROUP BY date ORDER BY date`,
    db.$queryRaw<{ name: string; i: number; c: number }[]>`SELECT cat.name, SUM(a.impressions)::int i, SUM(a.clicks)::int c FROM "AdCampaign" a JOIN "AdSlot" s ON s.id=a."slotId" JOIN "Category" cat ON cat.id=s."categoryId" GROUP BY cat.name HAVING SUM(a.impressions) > 0 ORDER BY 2 DESC`,
  ]);
  const imp = agg._sum.impressions ?? 0;
  const clk = agg._sum.clicks ?? 0;
  return (
    <>
      <PageHeader title="Reklam Performansı" description="Gösterim, tıklama ve tıklama oranı (CTR) verileri. Gösterimler kategori/arama sayfasında reklamın görüntülenmesiyle, tıklamalar yönlendirme bağlantısıyla gerçek zamanlı kaydedilir." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Gösterim" value={formatNumber(imp)} />
        <StatCard label="Tıklama" value={formatNumber(clk)} />
        <StatCard label="CTR" value={imp ? formatPercent(clk / imp) : "—"} tone="orange" />
        <StatCard label="Reklam geliri" value={formatTL(agg._sum.totalPrice)} tone="green" />
      </div>
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card title="Son 30 gün – günlük tıklama"><LineSeries data={daily.map((d) => ({ gun: d.d, tiklama: d.c }))} x="gun" series={[{ key: "tiklama", label: "Tıklama" }]} height={220} /></Card>
        <Card title="Kategorilere göre gösterim"><BarSeries data={byCat.map((r) => ({ kategori: r.name, gosterim: r.i }))} x="kategori" series={[{ key: "gosterim", label: "Gösterim" }]} height={220} /></Card>
      </div>
      <ListToolbar placeholder="Kampanya veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(AD_STATUS) }, { name: "tur", label: "Tür", options: options(AD_SLOT_TYPE) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Kampanya" }, { label: "Alan" }, { label: "Dönem", sort: "tarih" }, { label: "Gösterim", sort: "gosterim" }, { label: "Tıklama", sort: "tiklama" }, { label: "CTR" }, { label: "Tutar", sort: "tutar", className: "text-right" }, { label: "Durum" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="font-mono text-xs">{code("RK", a.no)}</td>
            <td>{a.title}<p className="text-xs text-slate-500">{a.supplier.name}</p></td>
            <td><StatusBadge map={AD_SLOT_TYPE} value={a.slot.type} /><p className="text-xs text-slate-500">{a.slot.category.name}</p></td>
            <td className="whitespace-nowrap text-xs">{formatDate(a.startDate)} – {formatDate(a.endDate)}</td>
            <td>{formatNumber(a.impressions)}</td>
            <td>{formatNumber(a.clicks)}</td>
            <td>{a.impressions ? formatPercent(a.clicks / a.impressions) : "—"}</td>
            <td className="whitespace-nowrap text-right">{formatTL(a.totalPrice)}</td>
            <td><StatusBadge map={AD_STATUS} value={a.status} /></td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
