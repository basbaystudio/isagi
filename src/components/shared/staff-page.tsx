import type { Company, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { formatDateTime } from "@/lib/format";
import { BUYER_STAFF_PERMISSIONS, ROLE_LABELS, SUPPLIER_STAFF_PERMISSIONS } from "@/lib/permissions";
import { createStaffAction, toggleStaffAction, updateStaffAction } from "@/server/company-actions";
import { NewStaffForm, StaffPermForm } from "./staff";
import { currentSubscription } from "@/lib/subscription";

export async function StaffPage({ company, title = "Personel Yönetimi" }: { company: Company; title?: string }) {
  const permMap = company.type === "BUYER" ? BUYER_STAFF_PERMISSIONS : SUPPLIER_STAFF_PERMISSIONS;
  const perms = Object.entries(permMap).map(([value, label]) => ({ value, label }));
  const [users, sub] = await Promise.all([db.user.findMany({ where: { companyId: company.id }, orderBy: { createdAt: "asc" } }), currentSubscription(company.id)]);
  const active = users.filter((u) => u.isActive).length;
  return (
    <>
      <PageHeader title={title} description={`Aktif kullanıcı: ${active}${sub ? ` / ${sub.package.maxStaff} (paket limiti)` : ""}. Personel yalnızca yetki verilen bölümlere erişebilir.`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {users.map((u) => (
            <Card key={u.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-navy-900">{u.name} {!u.isActive && <Badge tone="red">Pasif</Badge>}</p>
                  <p className="text-sm text-slate-500">{u.email}{u.title ? ` · ${u.title}` : ""}</p>
                  <p className="mt-1 text-xs text-slate-400">{ROLE_LABELS[u.role as Role]} · Son giriş: {formatDateTime(u.lastLoginAt)}</p>
                </div>
                {!u.role.endsWith("OWNER") && (
                  <ActionButton action={toggleStaffAction} fields={{ id: u.id }} label={u.isActive ? "Pasife al" : "Aktifleştir"} className={`btn btn-sm ${u.isActive ? "btn-outline" : "btn-success"}`} confirm={u.isActive ? `${u.name} pasife alınsın mı? Oturumları sonlandırılacak.` : undefined} />
                )}
              </div>
              {u.role.endsWith("OWNER") ? (
                <p className="mt-3 text-sm text-slate-500">Firma sahibi tüm yetkilere sahiptir.</p>
              ) : (
                <div className="mt-3 border-t border-slate-100 pt-3"><StaffPermForm action={updateStaffAction} id={u.id} perms={perms} current={u.permissions} /></div>
              )}
            </Card>
          ))}
        </div>
        <Card title="Yeni personel ekle"><NewStaffForm action={createStaffAction} perms={perms} /></Card>
      </div>
    </>
  );
}
