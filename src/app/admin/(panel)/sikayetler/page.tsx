import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { Card, EmptyState, PageHeader, Pagination, StatCard, StatusBadge } from "@/components/ui";
import { code, formatDateTime } from "@/lib/format";
import { COMPLAINT_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { updateComplaintAction } from "@/server/admin-actions";

export const metadata = { title: "Mesaj ve Şikâyet Yönetimi" };

export default async function Complaints({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("complaints.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt" }, defaultSort: "tarih:desc", pageSize: 10 });
  const status = enumOrUndef(lp.get("durum"), COMPLAINT_STATUS);
  const where: Prisma.ComplaintWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ subject: ilike(lp.q) }, { target: { name: ilike(lp.q) } }, { reporter: { name: ilike(lp.q) } }] } : {}) };
  const monthAgo = new Date(Date.now() - 30 * 864e5);
  const [rows, total, convs, msgs, msgs30] = await Promise.all([
    db.complaint.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { reporter: { select: { id: true, name: true } }, target: { select: { id: true, name: true } } } }),
    db.complaint.count({ where }),
    db.conversation.count(),
    db.message.count(),
    db.message.count({ where: { createdAt: { gte: monthAgo } } }),
  ]);
  return (
    <>
      <PageHeader title="Mesaj ve Şikâyet Yönetimi" description="Firmalar arası şikâyetlerin incelenmesi. Gizlilik gereği firma yazışmalarının içeriği listelenmez; yalnızca istatistikler gösterilir." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Konuşma" value={convs} />
        <StatCard label="Toplam mesaj" value={msgs} />
        <StatCard label="Son 30 gün mesaj" value={msgs30} />
        <StatCard label="Filtreye uyan şikâyet" value={total} tone="orange" />
      </div>
      <ListToolbar placeholder="Konu veya firma…" filters={[{ name: "durum", label: "Durum", options: options(COMPLAINT_STATUS) }]} />
      {rows.length === 0 ? <EmptyState title="Şikâyet yok" /> : (
        <div className="space-y-4">
          {rows.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-slate-500">{code("SK", c.no)} · {formatDateTime(c.createdAt)}{c.relatedRef ? ` · İlgili: ${c.relatedRef}` : ""}</p>
                  <p className="mt-1 font-semibold text-navy-900">{c.subject}</p>
                  <p className="text-sm text-slate-600"><Link className="link" href={`/admin/firmalar/${c.reporter.id}`}>{c.reporter.name}</Link> → <Link className="link" href={`/admin/risk/${c.target.id}`}>{c.target.name}</Link></p>
                </div>
                <StatusBadge map={COMPLAINT_STATUS} value={c.status} />
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{c.description}</p>
              {c.resolution && <p className="mt-2 rounded bg-slate-50 p-2 text-sm">Sonuç: {c.resolution}</p>}
              {!["DISMISSED", "RESOLVED"].includes(c.status) && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {c.status === "OPEN" && <ActionButton action={updateComplaintAction} fields={{ id: c.id, to: "IN_REVIEW" }} label="İncelemeye al" />}
                  <ActionButton action={updateComplaintAction} fields={{ id: c.id, to: "VERIFIED" }} label="Doğrulandı" className="btn btn-sm btn-danger" confirm="Şikâyet doğrulandı olarak işaretlensin mi? Doğrulanmış şikâyetler risk sinyali oluşturur." reason={{ label: "Bulgular / sonuç", required: true }} />
                  <ActionButton action={updateComplaintAction} fields={{ id: c.id, to: "DISMISSED" }} label="Asılsız" confirm="Şikâyet kapatılsın mı?" reason={{ label: "Gerekçe", required: true }} />
                  <ActionButton action={updateComplaintAction} fields={{ id: c.id, to: "RESOLVED" }} label="Çözüldü" className="btn btn-sm btn-success" confirm="Şikâyet çözüldü olarak kapatılsın mı?" reason={{ label: "Çözüm açıklaması", required: true }} />
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
