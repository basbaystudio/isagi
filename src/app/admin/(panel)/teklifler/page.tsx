import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber, formatTL } from "@/lib/format";
import { QUOTE_STATUS, RFQ_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Teklif Yönetimi" };

export default async function AdminQuotes({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("trade.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", miktar: "quantity" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), RFQ_STATUS);
  const where: Prisma.QuoteRequestWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { buyer: { name: ilike(lp.q) } }, { supplier: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total, groups] = await Promise.all([
    db.quoteRequest.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { buyer: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } }, quotes: { orderBy: { createdAt: "desc" }, take: 1 } } }),
    db.quoteRequest.count({ where }),
    db.quoteRequest.groupBy({ by: ["status"], _count: true }),
  ]);
  const g = (s: string) => groups.find((x) => x.status === s)?._count ?? 0;
  return (
    <>
      <PageHeader title="Teklif Yönetimi" description="Platformdaki tüm teklif talepleri ve son teklifleri." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Bekleyen" value={g("PENDING")} tone="orange" />
        <StatCard label="Teklif verildi" value={g("QUOTED")} />
        <StatCard label="Kabul" value={g("ACCEPTED")} tone="green" />
        <StatCard label="Siparişe dönen" value={g("CONVERTED")} tone="green" />
        <StatCard label="Süresi dolan" value={g("EXPIRED")} tone="red" />
      </div>
      <ListToolbar placeholder="Başlık, alıcı veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(RFQ_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Talep" }, { label: "Alıcı" }, { label: "Tedarikçi" }, { label: "Miktar", sort: "miktar" }, { label: "Son teklif" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-mono text-xs">{code("TT", r.no)}</td>
            <td className="max-w-[14rem]">{r.title}</td>
            <td><Link className="link" href={`/admin/firmalar/${r.buyer.id}`}>{r.buyer.name}</Link></td>
            <td><Link className="link" href={`/admin/firmalar/${r.supplier.id}`}>{r.supplier.name}</Link></td>
            <td className="whitespace-nowrap">{formatNumber(r.quantity)} {r.unit}</td>
            <td className="whitespace-nowrap">{r.quotes[0] ? <>{formatTL(r.quotes[0].totalPrice)} <StatusBadge map={QUOTE_STATUS} value={r.quotes[0].status} /></> : "—"}</td>
            <td><StatusBadge map={RFQ_STATUS} value={r.status} /></td>
            <td className="whitespace-nowrap">{formatDate(r.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
