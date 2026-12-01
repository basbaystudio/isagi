import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatTL } from "@/lib/format";
import { QUOTE_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { acceptQuoteAction } from "@/server/trade-actions";

export const metadata = { title: "Gelen Teklifler" };

export default async function IncomingQuotes({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("rfq");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "totalPrice", sure: "leadTimeDays", gecerlilik: "validUntil" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), QUOTE_STATUS);
  const where = {
    request: { buyerId: u.company.id },
    ...(status ? { status } : {}),
    ...(lp.q ? { OR: [{ request: { title: ilike(lp.q) } }, { supplier: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.quote.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { supplier: { select: { name: true, rating: true } }, request: { select: { id: true, title: true, quantity: true, unit: true } } } }),
    db.quote.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Gelen Teklifler" description="Tedarikçilerden gelen tüm teklifler. Detay için talep sayfasına gidin." />
      <ListToolbar placeholder="Talep veya tedarikçi ara…" filters={[{ name: "durum", label: "Durum", options: options(QUOTE_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Talep" }, { label: "Tedarikçi" }, { label: "Toplam", sort: "tutar", className: "text-right" }, { label: "Teslim", sort: "sure" }, { label: "Geçerlilik", sort: "gecerlilik" }, { label: "Durum" }, { label: "" }]}
        empty={<EmptyState title="Henüz teklif yok" description="Teklif talebi oluşturduğunuzda tedarikçilerin teklifleri burada listelenir." />}
      >
        {rows.map((q) => (
          <tr key={q.id}>
            <td className="font-mono text-xs">{code("TK", q.no)}</td>
            <td><Link className="link" href={`/firma/teklif-talepleri/${q.request.id}`}>{q.request.title}</Link><p className="text-xs text-slate-500">{q.request.quantity} {q.request.unit}</p></td>
            <td>{q.supplier.name}<p className="text-xs text-amber-600">★ {q.supplier.rating.toFixed(1)}</p></td>
            <td className="whitespace-nowrap text-right font-semibold">{formatTL(q.totalPrice)}<p className="text-xs font-normal text-slate-500">{formatTL(q.unitPrice)}/birim</p></td>
            <td>{q.leadTimeDays} gün</td>
            <td className="whitespace-nowrap">{formatDate(q.validUntil)}</td>
            <td><StatusBadge map={QUOTE_STATUS} value={q.status} /></td>
            <td>{q.status === "SENT" && <ActionButton action={acceptQuoteAction} fields={{ id: q.id }} label="Kabul et" className="btn btn-success btn-sm" confirm="Teklif kabul edilsin mi?" />}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
