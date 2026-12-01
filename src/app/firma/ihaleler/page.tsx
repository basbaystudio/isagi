import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber } from "@/lib/format";
import { TENDER_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "İhaleler" };

export default async function BuyerTenders({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("tenders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", son: "deadline", baslik: "title" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), TENDER_STATUS);
  const where = { buyerId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { title: ilike(lp.q) } : {}) };
  const [rows, total] = await Promise.all([
    db.tender.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { category: true, _count: { select: { bids: { where: { status: { not: "WITHDRAWN" } } } } } } }),
    db.tender.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="İhaleler" description="Kapalı teklif usulü ihaleleriniz. Tedarikçiler birbirlerinin fiyatlarını göremez." actions={<Link href="/firma/ihaleler/yeni" className="btn btn-accent">Yeni ihale oluştur</Link>} />
      <ListToolbar placeholder="İhale başlığı ara…" filters={[{ name: "durum", label: "Durum", options: options(TENDER_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Başlık", sort: "baslik" }, { label: "Kategori" }, { label: "Miktar" }, { label: "Teklif" }, { label: "Son katılım", sort: "son" }, { label: "Durum" }]}
        empty={<EmptyState title="Henüz ihale oluşturmadınız" description="Birden fazla tedarikçiden kapalı zarf usulüyle teklif almak için ihale açın." action={<Link href="/firma/ihaleler/yeni" className="btn btn-primary">İhale oluştur</Link>} />}
      >
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("IH", t.no)}</td>
            <td><Link className="link" href={`/firma/ihaleler/${t.id}`}>{t.title}</Link></td>
            <td>{t.category.name}</td>
            <td className="whitespace-nowrap">{formatNumber(t.quantity)} {t.unit}</td>
            <td>{t._count.bids}</td>
            <td className="whitespace-nowrap">{formatDate(t.deadline)}</td>
            <td><StatusBadge map={TENDER_STATUS} value={t.status} /></td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
