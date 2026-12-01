import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, Table } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "İşlem Kayıtları" };

const GROUPS = [
  ["auth.", "Oturum"], ["admin.company", "Firma yönetimi"], ["admin.risk", "Risk"], ["admin.ad", "Reklam"], ["admin.finance", "Finans"], ["admin.subscription", "Abonelik"], ["admin.package", "Paket"], ["admin.settings", "Ayarlar"], ["admin.user", "Kullanıcı"], ["admin.staff", "Personel"], ["order.", "Sipariş"], ["quote.", "Teklif"], ["rfq.", "Teklif talebi"], ["tender.", "İhale"], ["product.", "Ürün"],
];

export default async function AuditLogs({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("audit.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt" }, defaultSort: "tarih:desc", pageSize: 30 });
  const group = lp.get("grup");
  const where: Prisma.AuditLogWhereInput = {
    ...(group ? { action: { startsWith: group } } : {}),
    ...(lp.q ? { OR: [{ action: ilike(lp.q) }, { actorEmail: ilike(lp.q) }, { entityId: lp.q }, { entityType: ilike(lp.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take }), db.auditLog.count({ where })]);
  return (
    <>
      <PageHeader title="İşlem Kayıtları" description="Kim, ne zaman, hangi işlemi yaptı. Kayıtlar değiştirilemez ve silinemez (arayüzde silme işlemi yoktur)." />
      <ListToolbar placeholder="İşlem, e-posta veya kayıt ID…" filters={[{ name: "grup", label: "Grup", options: GROUPS.map(([value, label]) => ({ value, label })) }]} />
      <Table sp={sp} cols={[{ label: "Zaman", sort: "tarih" }, { label: "Kullanıcı" }, { label: "İşlem" }, { label: "Kayıt" }, { label: "Detay" }, { label: "IP" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((l) => (
          <tr key={l.id}>
            <td className="whitespace-nowrap text-xs">{formatDateTime(l.createdAt)}</td>
            <td className="text-xs">{l.actorEmail ?? "sistem"}<p className="text-slate-400">{l.actorRole}</p></td>
            <td className="font-mono text-xs text-navy-700">{l.action}</td>
            <td className="text-xs">{l.entityType}<p className="font-mono text-slate-400">{l.entityId?.slice(0, 12)}</p></td>
            <td className="max-w-xs text-xs">{l.details ? <details><summary className="cursor-pointer text-navy-600">Göster</summary><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(l.details, null, 2)}</pre></details> : "—"}</td>
            <td className="font-mono text-xs">{l.ip ?? "—"}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
