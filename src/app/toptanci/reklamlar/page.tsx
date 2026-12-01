import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { LineSeries } from "@/components/charts";
import { Card, EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber, formatPercent, formatTL } from "@/lib/format";
import { AD_SLOT_TYPE, AD_STATUS, options } from "@/lib/labels";
import { enumOrUndef, listParams, type SP } from "@/lib/list";
import { cancelAdAction } from "@/server/company-actions";

export const metadata = { title: "Reklam Yönetimi" };

export default async function MyAds({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("ads");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", baslangic: "startDate", gosterim: "impressions" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), AD_STATUS);
  const where = { supplierId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { title: { contains: lp.q, mode: "insensitive" as const } } : {}) };
  const [rows, total, agg, daily] = await Promise.all([
    db.adCampaign.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { slot: { include: { category: true } }, product: { select: { name: true } } } }),
    db.adCampaign.count({ where }),
    db.adCampaign.aggregate({ where: { supplierId: u.company.id }, _sum: { impressions: true, clicks: true, totalPrice: true } }),
    db.$queryRaw<{ d: string; i: number; c: number }[]>`
      SELECT to_char(s.date, 'DD.MM') d, SUM(s.impressions)::int i, SUM(s.clicks)::int c
      FROM "AdDailyStat" s JOIN "AdCampaign" a ON a.id = s."campaignId"
      WHERE a."supplierId" = ${u.company.id} AND s.date >= now() - interval '30 days'
      GROUP BY s.date ORDER BY s.date`,
  ]);
  const imp = agg._sum.impressions ?? 0;
  const clk = agg._sum.clicks ?? 0;
  return (
    <>
      <PageHeader title="Reklam Yönetimi" description="Reklam kampanyalarınız ve performansları." actions={<Link href="/toptanci/reklam-ver" className="btn btn-accent">Yeni reklam ver</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Toplam gösterim" value={formatNumber(imp)} />
        <StatCard label="Toplam tıklama" value={formatNumber(clk)} />
        <StatCard label="Tıklama oranı (CTR)" value={imp ? formatPercent(clk / imp) : "—"} tone="orange" />
        <StatCard label="Toplam harcama" value={formatTL(agg._sum.totalPrice)} />
      </div>
      {daily.length > 0 && <Card title="Son 30 gün – günlük gösterim" className="mb-6"><LineSeries data={daily.map((d) => ({ gun: d.d, gosterim: d.i }))} x="gun" series={[{ key: "gosterim", label: "Gösterim" }]} height={220} /></Card>}
      <ListToolbar placeholder="Kampanya ara…" filters={[{ name: "durum", label: "Durum", options: options(AD_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Kampanya" }, { label: "Alan" }, { label: "Dönem", sort: "baslangic" }, { label: "Tutar", className: "text-right" }, { label: "Gösterim / Tıklama", sort: "gosterim" }, { label: "Durum" }, { label: "" }]} empty={<EmptyState title="Henüz reklam kampanyanız yok" action={<Link href="/toptanci/reklam-ver" className="btn btn-primary">Reklam ver</Link>} />}>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="font-mono text-xs">{code("RK", a.no)}</td>
            <td className="font-medium">{a.title}{a.product && <p className="text-xs font-normal text-slate-500">{a.product.name}</p>}{a.rejectionReason && <p className="text-xs text-red-600">Ret: {a.rejectionReason}</p>}</td>
            <td><StatusBadge map={AD_SLOT_TYPE} value={a.slot.type} /><p className="text-xs text-slate-500">{a.slot.category.name}</p></td>
            <td className="whitespace-nowrap text-xs">{formatDate(a.startDate)} – {formatDate(a.endDate)}<br />{a.days} gün</td>
            <td className="whitespace-nowrap text-right">{formatTL(a.totalPrice)}</td>
            <td className="whitespace-nowrap">{formatNumber(a.impressions)} / {formatNumber(a.clicks)}<p className="text-xs text-slate-500">CTR {a.impressions ? formatPercent(a.clicks / a.impressions) : "—"}</p></td>
            <td><StatusBadge map={AD_STATUS} value={a.status} /></td>
            <td>{a.status === "PENDING_REVIEW" && <ActionButton action={cancelAdAction} fields={{ id: a.id }} label="İptal" confirm="Başvuru iptal edilsin mi?" />}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
