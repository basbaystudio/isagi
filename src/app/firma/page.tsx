import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { code, formatDate, formatRelative, formatTL } from "@/lib/format";
import { ORDER_STATUS, QUOTE_STATUS } from "@/lib/labels";
import { Icon } from "@/components/icons";

export default async function BuyerDashboard() {
  const u = await requireBuyerPage();
  const cid = u.company.id;
  const [rfqTotal, quotesIn, samplesPending, ordersActive, tendersJoined, recentQuotes, recentOrders, notifs, spend] = await Promise.all([
    db.quoteRequest.count({ where: { buyerId: cid } }),
    db.quote.count({ where: { request: { buyerId: cid }, status: "SENT" } }),
    db.sampleRequest.count({ where: { buyerId: cid, status: { in: ["CREATED", "IN_REVIEW", "APPROVED", "SHIPPED"] } } }),
    db.order.count({ where: { buyerId: cid, status: { in: ["PENDING_APPROVAL", "APPROVED", "PREPARING", "SHIPPED", "DELIVERED", "DISPUTED"] } } }),
    db.tenderBid.count({ where: { bidderId: cid, status: { in: ["SUBMITTED", "WON"] }, tender: { status: { in: ["OPEN", "EVALUATION", "AWARDED"] } } } }),
    db.quote.findMany({ where: { request: { buyerId: cid } }, include: { supplier: { select: { name: true } }, request: { select: { id: true, title: true } } }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.order.findMany({ where: { buyerId: cid }, include: { supplier: { select: { name: true } } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.notification.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.order.aggregate({ where: { buyerId: cid, status: { in: ["COMPLETED", "DELIVERED"] } }, _sum: { totalAmount: true } }),
  ]);
  const quick = [
    ["search", "Ürün ara", "/firma/urunler"],
    ["doc", "Teklif iste", "/firma/teklif-talepleri/yeni"],
    ["gavel", "Açık ihaleler", "/firma/ihaleler"],
    ["building", "Tedarikçi bul", "/firma/tedarikciler"],
  ];
  return (
    <>
      <PageHeader title="Genel Bakış" description={`${u.company.name} · Tedarik süreçlerinizin özeti`} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Teklif talebi" value={rfqTotal} href="/firma/teklif-talepleri" />
        <StatCard label="Yanıt bekleyen teklif" value={quotesIn} tone="orange" href="/firma/gelen-teklifler" />
        <StatCard label="Bekleyen numune" value={samplesPending} href="/firma/numuneler" />
        <StatCard label="Aktif sipariş" value={ordersActive} tone="green" href="/firma/siparisler" />
        <StatCard label="Katıldığım ihale" value={tendersJoined} href="/firma/katildigim-ihaleler" />
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quick.map(([i, l, h]) => (
          <Link key={h} href={h} className="card flex items-center gap-3 p-4 transition hover:border-navy-300 hover:shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon name={i} /></span>
            <span className="text-sm font-semibold text-navy-900">{l}</span>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Son gelen teklifler" actions={<Link href="/firma/gelen-teklifler" className="link text-xs">Tümü</Link>} className="lg:col-span-2" pad={false}>
          {recentQuotes.length === 0 ? <div className="p-5"><EmptyState title="Henüz teklif yok" description="Bir ürün sayfasından teklif isteyerek başlayın." /></div> : (
            <ul className="divide-y divide-slate-100">
              {recentQuotes.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/firma/teklif-talepleri/${q.request.id}`} className="block truncate text-sm font-medium text-navy-900 hover:underline">{q.request.title}</Link>
                    <p className="truncate text-xs text-slate-500">{q.supplier.name} · {formatTL(q.totalPrice)}</p>
                  </div>
                  <StatusBadge map={QUOTE_STATUS} value={q.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Son aktiviteler" pad={false}>
          <ul className="divide-y divide-slate-100">
            {notifs.length === 0 && <li className="p-5 text-sm text-slate-500">Henüz aktivite yok.</li>}
            {notifs.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <p className="text-sm font-medium text-slate-800">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
                <p className="truncate text-xs text-slate-500">{n.body}</p>
                <p className="text-[11px] text-slate-400">{formatRelative(n.createdAt)}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Son siparişler" actions={<Link href="/firma/siparisler" className="link text-xs">Tümü</Link>} className="lg:col-span-2" pad={false}>
          {recentOrders.length === 0 ? <div className="p-5 text-sm text-slate-500">Henüz sipariş yok.</div> : (
            <table className="tbl">
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono text-xs"><Link className="link" href={`/firma/siparisler/${o.id}`}>{code("SP", o.no)}</Link></td>
                    <td className="max-w-[14rem] truncate">{o.productName}<p className="text-xs text-slate-500">{o.supplier.name}</p></td>
                    <td className="whitespace-nowrap text-right">{formatTL(o.totalAmount)}</td>
                    <td><StatusBadge map={ORDER_STATUS} value={o.status} /></td>
                    <td className="hidden text-xs text-slate-500 sm:table-cell">{formatDate(o.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <StatCard label="Tamamlanan alımların toplamı" value={formatTL(spend._sum.totalAmount)} hint="Teslim edilen ve tamamlanan siparişler" tone="green" />
      </div>
    </>
  );
}
