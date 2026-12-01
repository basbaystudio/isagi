import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatNumber } from "@/lib/format";
import { TENDER_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "İhale Yönetimi" };

export default async function AdminTenders({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("trade.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", son: "deadline" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), TENDER_STATUS);
  const where: Prisma.TenderWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { owner: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total] = await Promise.all([
    db.tender.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { owner: { select: { name: true } }, category: true, _count: { select: { bids: true } } } }),
    db.tender.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="İhale Yönetimi" description="Toptancıların açtığı tüm ihaleler. Kurallara aykırı ihaleleri gerekçeli olarak iptal edebilirsiniz." />
      <ListToolbar placeholder="İhale veya toptancı…" filters={[{ name: "durum", label: "Durum", options: options(TENDER_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "İhale" }, { label: "Toptancı (açan)" }, { label: "Kategori" }, { label: "Miktar" }, { label: "Teklif" }, { label: "Son katılım", sort: "son" }, { label: "Durum" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("IH", t.no)}</td>
            <td><Link className="link" href={`/admin/ihaleler/${t.id}`}>{t.title}</Link></td>
            <td>{t.owner.name}</td>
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
