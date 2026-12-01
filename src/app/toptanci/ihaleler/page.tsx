import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDateTime, formatNumber } from "@/lib/format";
import { TENDER_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "İhalelerim" };

export default async function SupplierTenders({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("tenders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", son: "deadline", baslik: "title" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), TENDER_STATUS);
  const where = { ownerId: u.company.id, ...(status ? { status } : {}), ...(lp.q ? { title: ilike(lp.q) } : {}) };
  const [rows, total] = await Promise.all([
    db.tender.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { category: true, _count: { select: { bids: { where: { status: { not: "WITHDRAWN" } } } } } } }),
    db.tender.count({ where }),
  ]);
  return (
    <>
      <PageHeader
        title="İhalelerim"
        description="Satmak istediğiniz ürün partileri için açtığınız ihaleler. Alıcı firmalar kapalı zarf teklif verir; teklifleri son tarihten sonra görürsünüz."
        actions={<Link href="/toptanci/ihaleler/yeni" className="btn btn-accent">Yeni ihale aç</Link>}
      />
      <ListToolbar placeholder="İhale başlığı ara…" filters={[{ name: "durum", label: "Durum", options: options(TENDER_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Başlık", sort: "baslik" }, { label: "Kategori" }, { label: "Miktar" }, { label: "Teklif" }, { label: "Son katılım", sort: "son" }, { label: "Durum" }]}
        empty={<EmptyState title="Henüz ihale açmadınız" description="Elinizdeki ürün partisini ihaleye çıkararak alıcı firmaların size kapalı zarf teklif vermesini sağlayın." action={<Link href="/toptanci/ihaleler/yeni" className="btn btn-primary">İhale aç</Link>} />}
      >
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("IH", t.no)}</td>
            <td><Link className="link" href={`/toptanci/ihaleler/${t.id}`}>{t.title}</Link></td>
            <td>{t.category.name}</td>
            <td className="whitespace-nowrap">{formatNumber(t.quantity)} {t.unit}</td>
            <td>{t._count.bids}</td>
            <td className="whitespace-nowrap">{formatDateTime(t.deadline)}</td>
            <td><StatusBadge map={TENDER_STATUS} value={t.status} /></td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
