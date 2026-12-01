import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatPercent, formatTL } from "@/lib/format";
import { QUOTE_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { withdrawQuoteAction } from "@/server/trade-actions";

export const metadata = { title: "Verdiğim Teklifler" };

export default async function SentQuotes({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("quotes");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "totalPrice", gecerlilik: "validUntil" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), QUOTE_STATUS);
  const where = { supplierId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { OR: [{ request: { title: ilike(lp.q) } }, { request: { buyer: { name: ilike(lp.q) } } }] } : {}) };
  const [rows, total, groups] = await Promise.all([
    db.quote.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { request: { include: { buyer: { select: { name: true } } } } } }),
    db.quote.count({ where }),
    db.quote.groupBy({ by: ["status"], where: { supplierId: u.company.id }, _count: true }),
  ]);
  const c = (s: string) => groups.find((g) => g.status === s)?._count ?? 0;
  const decided = c("ACCEPTED") + c("CONVERTED") + c("REJECTED");
  return (
    <>
      <PageHeader title="Verdiğim Teklifler" description="Gönderdiğiniz tekliflerin durumunu takip edin." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Yanıt bekleyen" value={c("SENT")} tone="orange" />
        <StatCard label="Kabul / siparişe dönen" value={c("ACCEPTED") + c("CONVERTED")} tone="green" />
        <StatCard label="Reddedilen" value={c("REJECTED")} tone="red" />
        <StatCard label="Kazanma oranı" value={decided ? formatPercent((c("ACCEPTED") + c("CONVERTED")) / decided) : "—"} />
      </div>
      <ListToolbar placeholder="Talep veya alıcı ara…" filters={[{ name: "durum", label: "Durum", options: options(QUOTE_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Talep" }, { label: "Alıcı" }, { label: "Toplam", sort: "tutar", className: "text-right" }, { label: "Geçerlilik", sort: "gecerlilik" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Henüz teklif vermediniz" description="Teklif talepleri sayfasından alıcılara teklif gönderebilirsiniz." action={<Link href="/toptanci/teklif-talepleri" className="btn btn-primary">Teklif talepleri</Link>} />}>
        {rows.map((q) => (
          <tr key={q.id}>
            <td className="font-mono text-xs">{code("TK", q.no)}</td>
            <td><Link className="link" href={`/toptanci/teklif-talepleri/${q.requestId}`}>{q.request.title}</Link></td>
            <td>{q.request.buyer.name}</td>
            <td className="whitespace-nowrap text-right font-semibold">{formatTL(q.totalPrice)}</td>
            <td className="whitespace-nowrap">{formatDate(q.validUntil)}</td>
            <td><StatusBadge map={QUOTE_STATUS} value={q.status} /></td>
            <td className="whitespace-nowrap">{formatDate(q.createdAt)}</td>
            <td>{q.status === "SENT" && <ActionButton action={withdrawQuoteAction} fields={{ id: q.id }} label="Geri çek" confirm="Teklif geri çekilsin mi?" />}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
