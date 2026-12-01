import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { EmptyState, PageHeader, Pagination, Table } from "@/components/ui";
import { formatDate, formatTL } from "@/lib/format";
import { buildQuery, listParams, type SP } from "@/lib/list";
import Link from "next/link";

export const metadata = { title: "Müşterilerim" };

type Row = { id: string; name: string; city: string | null; rfqs: number; orders: number; revenue: number; last: Date };

export default async function Customers({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("orders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { ciro: "revenue" }, defaultSort: "ciro:desc" });
  const cid = u.company.id;
  const [rfqs, orders] = await Promise.all([
    db.quoteRequest.groupBy({ by: ["buyerId"], where: { supplierId: cid }, _count: true, _max: { createdAt: true } }),
    db.order.groupBy({ by: ["buyerId"], where: { supplierId: cid, status: { not: "CANCELLED" } }, _count: true, _sum: { totalAmount: true }, _max: { createdAt: true } }),
  ]);
  const ids = [...new Set([...rfqs.map((r) => r.buyerId), ...orders.map((o) => o.buyerId)])];
  const companies = await db.company.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, city: true } });
  let rows: Row[] = companies.map((c) => {
    const r = rfqs.find((x) => x.buyerId === c.id);
    const o = orders.find((x) => x.buyerId === c.id);
    const last = [r?._max.createdAt, o?._max.createdAt].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0]!;
    return { id: c.id, name: c.name, city: c.city, rfqs: r?._count ?? 0, orders: o?._count ?? 0, revenue: Number(o?._sum.totalAmount ?? 0), last };
  });
  if (lp.q) rows = rows.filter((r) => r.name.toLocaleLowerCase("tr").includes(lp.q.toLocaleLowerCase("tr")));
  const key = (lp.get("sort") || "ciro:desc").split(":");
  const dir = key[1] === "asc" ? 1 : -1;
  const f = { ciro: (r: Row) => r.revenue, siparis: (r: Row) => r.orders, talep: (r: Row) => r.rfqs, son: (r: Row) => r.last.getTime(), ad: (r: Row) => r.name }[key[0] as "ciro"] ?? ((r: Row) => r.revenue);
  rows.sort((a, b) => (f(a) > f(b) ? dir : f(a) < f(b) ? -dir : 0));
  const total = rows.length;
  const page = rows.slice(lp.skip, lp.skip + lp.take);
  return (
    <>
      <PageHeader title="Müşterilerim" description="Size teklif talebi gönderen veya sipariş veren alıcı firmalar." />
      <form className="mb-4"><input name="q" defaultValue={lp.q} placeholder="Firma ara…" className="input max-w-md" /></form>
      <Table sp={sp} cols={[{ label: "Firma", sort: "ad" }, { label: "Teklif talebi", sort: "talep" }, { label: "Sipariş", sort: "siparis" }, { label: "Toplam ciro", sort: "ciro", className: "text-right" }, { label: "Son etkileşim", sort: "son" }, { label: "" }]} empty={<EmptyState title="Henüz müşteriniz yok" description="Alıcılar teklif talebi gönderdiğinde burada listelenir." />}>
        {page.map((r) => (
          <tr key={r.id}>
            <td className="font-medium">{r.name}<p className="text-xs text-slate-500">{r.city}</p></td>
            <td>{r.rfqs}</td>
            <td>{r.orders}</td>
            <td className="text-right font-semibold">{formatTL(r.revenue)}</td>
            <td>{formatDate(r.last)}</td>
            <td><Link className="link text-xs" href={`/toptanci/siparisler${buildQuery({}, { q: r.name })}`}>Siparişler</Link></td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
