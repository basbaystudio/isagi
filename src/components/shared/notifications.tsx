import Link from "next/link";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/format";
import { listParams, type SP } from "@/lib/list";
import { markNotificationsReadAction } from "@/server/company-actions";

export async function NotificationsPage({ where, sp }: { where: { companyId?: string; forAdmins?: boolean }; sp: SP }) {
  const lp = listParams(sp, { sort: { createdAt: "createdAt" }, defaultSort: "createdAt:desc", pageSize: 20 });
  const filter = lp.get("durum");
  const w = { ...where, ...(filter === "okunmamis" ? { readAt: null } : {}) };
  const [items, total, unread] = await Promise.all([
    db.notification.findMany({ where: w, orderBy: { createdAt: "desc" }, skip: lp.skip, take: lp.take }),
    db.notification.count({ where: w }),
    db.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return (
    <>
      <PageHeader
        title="Bildirimler"
        description={`${unread} okunmamış bildirim`}
        actions={unread > 0 && <ActionButton action={markNotificationsReadAction} label="Tümünü okundu işaretle" className="btn btn-outline" />}
      />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="?" className={`btn btn-sm ${filter ? "btn-outline" : "btn-primary"}`}>Tümü</Link>
        <Link href="?durum=okunmamis" className={`btn btn-sm ${filter ? "btn-primary" : "btn-outline"}`}>Okunmamış</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Bildirim yok" description="Teklif, sipariş, ihale ve hesap hareketlerinizle ilgili bildirimler burada görünür." />
      ) : (
        <Card pad={false}>
          <ul className="divide-y divide-slate-100">
            {items.map((n) => (
              <li key={n.id} className={`flex items-start gap-3 px-5 py-3.5 ${n.readAt ? "" : "bg-brand-50/40"}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-slate-200" : "bg-brand-500"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-navy-900">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400" title={formatDateTime(n.createdAt)}>{formatRelative(n.createdAt)}</p>
                </div>
                {!n.readAt && <ActionButton action={markNotificationsReadAction} fields={{ id: n.id }} label="Okundu" className="btn btn-ghost btn-sm" />}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
