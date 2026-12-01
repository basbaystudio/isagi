import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatTL } from "@/lib/format";
import { BID_STATUS, TENDER_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Katıldığım İhaleler" };

export default async function MyBids({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("tenders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "totalPrice" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), BID_STATUS);
  const where = { supplierId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { tender: { title: ilike(lp.q) } } : {}) };
  const [rows, total] = await Promise.all([
    db.tenderBid.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { tender: { include: { buyer: { select: { name: true } } } } } }),
    db.tenderBid.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Katıldığım İhaleler" description="Teklif verdiğiniz ihaleler ve sonuçları." />
      <ListToolbar placeholder="İhale ara…" filters={[{ name: "durum", label: "Teklif durumu", options: options(BID_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "İhale" }, { label: "Alıcı" }, { label: "Teklifim", sort: "tutar", className: "text-right" }, { label: "İhale durumu" }, { label: "Sonuç" }, { label: "Son katılım" }, { label: "Teklif tarihi", sort: "tarih" }]} empty={<EmptyState title="Henüz bir ihaleye katılmadınız" action={<Link href="/toptanci/ihaleler" className="btn btn-primary">Açık ihaleler</Link>} />}>
        {rows.map((b) => (
          <tr key={b.id}>
            <td><Link className="link" href={`/toptanci/ihaleler/${b.tenderId}`}>{b.tender.title}</Link><p className="font-mono text-xs text-slate-500">{code("IH", b.tender.no)}</p></td>
            <td>{b.tender.buyer.name}</td>
            <td className="whitespace-nowrap text-right">{formatTL(b.totalPrice)}<p className="text-xs text-slate-500">{formatTL(b.unitPrice)}/{b.tender.unit}</p></td>
            <td><StatusBadge map={TENDER_STATUS} value={b.tender.status} /></td>
            <td><StatusBadge map={BID_STATUS} value={b.status} /></td>
            <td className="whitespace-nowrap">{formatDate(b.tender.deadline)}</td>
            <td className="whitespace-nowrap">{formatDate(b.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
