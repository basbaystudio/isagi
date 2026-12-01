import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, PremiumBadge, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber } from "@/lib/format";
import { RFQ_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Teklif Talepleri" };

export default async function IncomingRfqs({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("quotes");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", alici: "buyer.name", miktar: "quantity", son: "expiresAt" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), RFQ_STATUS);
  const where = { supplierId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { buyer: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total] = await Promise.all([
    db.quoteRequest.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { buyer: { select: { name: true, city: true, isPremium: true } }, product: { select: { name: true } } } }),
    db.quoteRequest.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Teklif Talepleri" description="Alıcı firmaların size ilettiği teklif talepleri. Yanıtlanmayan talepler süresi dolunca kapanır." />
      <ListToolbar placeholder="Başlık veya alıcı ara…" filters={[{ name: "durum", label: "Durum", options: options(RFQ_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Talep" }, { label: "Alıcı firma", sort: "alici" }, { label: "Miktar", sort: "miktar" }, { label: "Teslimat" }, { label: "Son yanıt", sort: "son" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }]}
        empty={<EmptyState title="Teklif talebi yok" description="Ürünlerinizi ekleyip profilinizi tamamladıkça alıcılardan talep almaya başlarsınız." />}
      >
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-mono text-xs">{code("TT", r.no)}</td>
            <td><Link className="link" href={`/toptanci/teklif-talepleri/${r.id}`}>{r.title}</Link>{r.product && <p className="text-xs text-slate-500">{r.product.name}</p>}</td>
            <td>{r.buyer.name} {r.buyer.isPremium && <PremiumBadge label="Premium Alıcı" />}<p className="text-xs text-slate-500">{r.buyer.city}</p></td>
            <td className="whitespace-nowrap">{formatNumber(r.quantity)} {r.unit}</td>
            <td>{r.deliveryRegion}</td>
            <td className="whitespace-nowrap">{formatDate(r.expiresAt)}</td>
            <td><StatusBadge map={RFQ_STATUS} value={r.status} /></td>
            <td className="whitespace-nowrap">{formatDate(r.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
