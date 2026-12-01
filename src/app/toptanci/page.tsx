import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { code, formatDate, formatNumber, formatPercent, formatRelative, formatTL } from "@/lib/format";
import { RFQ_STATUS } from "@/lib/labels";
import { Icon } from "@/components/icons";

export default async function SupplierDashboard() {
  const u = await requireSupplierPage();
  const cid = u.company.id;
  const [totalProducts, activeProducts, rfqIn, rfqPending, quotesSent, samplesPending, ordersActive, bids, ads, recentRfqs, notifs, revenue] = await Promise.all([
    db.product.count({ where: { supplierId: cid, status: { not: "REMOVED" } } }),
    db.product.count({ where: { supplierId: cid, status: "ACTIVE" } }),
    db.quoteRequest.count({ where: { supplierId: cid } }),
    db.quoteRequest.count({ where: { supplierId: cid, status: "PENDING" } }),
    db.quote.count({ where: { supplierId: cid } }),
    db.sampleRequest.count({ where: { supplierId: cid, status: { in: ["CREATED", "IN_REVIEW", "APPROVED"] } } }),
    db.order.count({ where: { supplierId: cid, status: { in: ["PENDING_APPROVAL", "APPROVED", "PREPARING", "SHIPPED", "DISPUTED"] } } }),
    db.tenderBid.count({ where: { supplierId: cid, status: { not: "WITHDRAWN" } } }),
    db.adCampaign.aggregate({ where: { supplierId: cid }, _sum: { impressions: true, clicks: true } }),
    db.quoteRequest.findMany({ where: { supplierId: cid }, include: { buyer: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.notification.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.order.aggregate({ where: { supplierId: cid, status: { in: ["DELIVERED", "COMPLETED"] } }, _sum: { totalAmount: true } }),
  ]);
  const imp = ads._sum.impressions ?? 0;
  const clk = ads._sum.clicks ?? 0;
  return (
    <>
      <PageHeader title="Genel Bakış" description={`${u.company.name} · Satış ve teklif performansınız`} actions={<Link href="/toptanci/urunler/yeni" className="btn btn-accent">Yeni ürün ekle</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Toplam ürün" value={totalProducts} hint={`${activeProducts} aktif`} href="/toptanci/urunler" />
        <StatCard label="Gelen teklif talebi" value={rfqIn} hint={`${rfqPending} yanıt bekliyor`} tone="orange" href="/toptanci/teklif-talepleri" />
        <StatCard label="Verilen teklif" value={quotesSent} href="/toptanci/verilen-teklifler" />
        <StatCard label="Bekleyen numune" value={samplesPending} href="/toptanci/numuneler" />
        <StatCard label="Aktif sipariş" value={ordersActive} tone="green" href="/toptanci/siparisler" />
        <StatCard label="Katılınan ihale" value={bids} href="/toptanci/katildigim-ihaleler" />
        <StatCard label="Profil görüntülenme" value={formatNumber(u.company.profileViews)} href="/toptanci/raporlar" />
        <StatCard label="Reklam gösterimi" value={formatNumber(imp)} hint={`${formatNumber(clk)} tıklama · CTR ${imp ? formatPercent(clk / imp) : "—"}`} href="/toptanci/reklamlar" />
        <StatCard label="Teslim edilen satış" value={formatTL(revenue._sum.totalAmount)} tone="green" />
        <StatCard label="Değerlendirme puanı" value={u.company.rating ? u.company.rating.toFixed(1) : "—"} hint={`${u.company.ratingCount} değerlendirme`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Son teklif talepleri" className="lg:col-span-2" pad={false} actions={<Link href="/toptanci/teklif-talepleri" className="link text-xs">Tümü</Link>}>
          <table className="tbl">
            <tbody>
              {recentRfqs.length === 0 && <tr><td className="text-slate-500">Henüz teklif talebi yok.</td></tr>}
              {recentRfqs.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs">{code("TT", r.no)}</td>
                  <td><Link href={`/toptanci/teklif-talepleri/${r.id}`} className="link">{r.title}</Link><p className="text-xs text-slate-500">{r.buyer.name}</p></td>
                  <td className="whitespace-nowrap">{formatNumber(r.quantity)} {r.unit}</td>
                  <td><StatusBadge map={RFQ_STATUS} value={r.status} /></td>
                  <td className="hidden whitespace-nowrap text-xs text-slate-500 sm:table-cell">{formatDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Son aktiviteler" pad={false}>
          <ul className="divide-y divide-slate-100">
            {notifs.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <p className="text-sm font-medium">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
                <p className="truncate text-xs text-slate-500">{n.body}</p>
                <p className="text-[11px] text-slate-400">{formatRelative(n.createdAt)}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["plus", "Ürün ekle", "/toptanci/urunler/yeni"], ["gavel", "Açık ihaleler", "/toptanci/ihaleler"], ["megaphone", "Reklam ver", "/toptanci/reklam-ver"], ["chart", "Raporlar", "/toptanci/raporlar"]].map(([i, l, h]) => (
          <Link key={h} href={h} className="card flex items-center gap-3 p-4 hover:shadow-sm"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon name={i} /></span><span className="text-sm font-semibold text-navy-900">{l}</span></Link>
        ))}
      </div>
    </>
  );
}
