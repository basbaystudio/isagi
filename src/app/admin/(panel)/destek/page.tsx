import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table, Badge } from "@/components/ui";
import { code, formatDateTime } from "@/lib/format";
import { TICKET_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Destek Talepleri" };

export default async function AdminTickets({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("support.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", guncelleme: "updatedAt" }, defaultSort: "guncelleme:desc" });
  const status = enumOrUndef(lp.get("durum"), TICKET_STATUS);
  const where: Prisma.SupportTicketWhereInput = { ...(status ? { status } : {}), ...(lp.get("oncelik") ? { priority: lp.get("oncelik") } : {}), ...(lp.q ? { OR: [{ subject: ilike(lp.q) }, { company: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total] = await Promise.all([
    db.supportTicket.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { company: { select: { name: true } }, user: { select: { name: true } } } }),
    db.supportTicket.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Destek Talepleri" description="Firmalardan gelen destek talepleri." />
      <ListToolbar placeholder="Konu veya firma…" filters={[{ name: "durum", label: "Durum", options: options(TICKET_STATUS) }, { name: "oncelik", label: "Öncelik", options: [{ value: "HIGH", label: "Yüksek" }, { value: "NORMAL", label: "Normal" }, { value: "LOW", label: "Düşük" }] }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Konu" }, { label: "Firma" }, { label: "Kategori" }, { label: "Öncelik" }, { label: "Durum" }, { label: "Güncelleme", sort: "guncelleme" }]} empty={<EmptyState title="Destek talebi yok" />}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("DS", t.no)}</td>
            <td><Link className="link" href={`/admin/destek/${t.id}`}>{t.subject}</Link></td>
            <td>{t.company?.name ?? "—"}<p className="text-xs text-slate-500">{t.user.name}</p></td>
            <td className="text-xs">{t.category}</td>
            <td>{t.priority === "HIGH" ? <Badge tone="red">Yüksek</Badge> : t.priority === "LOW" ? <Badge>Düşük</Badge> : <Badge tone="blue">Normal</Badge>}</td>
            <td><StatusBadge map={TICKET_STATUS} value={t.status} /></td>
            <td className="whitespace-nowrap text-xs">{formatDateTime(t.updatedAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
