import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber } from "@/lib/format";
import { RFQ_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Teklif Taleplerim" };

export default async function MyRfqs({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("rfq");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", baslik: "title", tedarikci: "supplier.name", miktar: "quantity" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), RFQ_STATUS);
  const where = {
    buyerId: u.company.id,
    ...(status ? { status } : {}),
    ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { supplier: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.quoteRequest.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { supplier: { select: { name: true } }, _count: { select: { quotes: true } } } }),
    db.quoteRequest.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Teklif Taleplerim" description="Tedarikçilere gönderdiğiniz teklif talepleri ve durumları." actions={<Link href="/firma/teklif-talepleri/yeni" className="btn btn-accent">Yeni teklif talebi</Link>} />
      <ListToolbar placeholder="Başlık veya tedarikçi ara…" filters={[{ name: "durum", label: "Durum", options: options(RFQ_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Başlık", sort: "baslik" }, { label: "Tedarikçi", sort: "tedarikci" }, { label: "Miktar", sort: "miktar" }, { label: "Teklif" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }]}
        empty={<EmptyState title="Henüz teklif talebiniz yok" description="Ürün arama sayfasından bir ürün seçip “Teklif iste” butonuyla ilk talebinizi oluşturun." action={<Link href="/firma/urunler" className="btn btn-primary">Ürün ara</Link>} />}
      >
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-mono text-xs">{code("TT", r.no)}</td>
            <td><Link href={`/firma/teklif-talepleri/${r.id}`} className="link">{r.title}</Link></td>
            <td>{r.supplier.name}</td>
            <td className="whitespace-nowrap">{formatNumber(r.quantity)} {r.unit}</td>
            <td>{r._count.quotes}</td>
            <td><StatusBadge map={RFQ_STATUS} value={r.status} /></td>
            <td className="whitespace-nowrap">{formatDate(r.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
