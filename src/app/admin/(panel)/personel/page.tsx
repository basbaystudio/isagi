import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { NewStaffForm, StaffPermForm } from "@/components/shared/staff";
import { formatDateTime } from "@/lib/format";
import { ADMIN_PERMISSIONS } from "@/lib/permissions";
import { createAdminStaffAction, toggleUserAction, updateAdminStaffAction } from "@/server/admin-actions";

export const metadata = { title: "Personel ve Yetkiler" };

export default async function AdminStaff() {
  const u = await requireAdminPage();
  if (u.role !== "SUPER_ADMIN") redirect("/admin/yetkisiz");
  const staff = await db.user.findMany({ where: { role: { in: ["SUPER_ADMIN", "ADMIN_STAFF"] } }, orderBy: { createdAt: "asc" } });
  const perms = Object.entries(ADMIN_PERMISSIONS).map(([value, label]) => ({ value, label }));
  return (
    <>
      <PageHeader title="Personel ve Yetkiler" description="ISAGI ekibinin yönetim paneli hesapları. Her personel yalnızca yetki verilen modüllere erişebilir; yetkiler sunucu tarafında her işlemde doğrulanır." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {staff.map((s) => (
            <Card key={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{s.name} {s.role === "SUPER_ADMIN" ? <Badge tone="orange">Süper Admin</Badge> : <Badge tone="navy">Admin personeli</Badge>} {!s.isActive && <Badge tone="red">Pasif</Badge>}</p>
                  <p className="text-sm text-slate-500">{s.email}{s.title ? ` · ${s.title}` : ""}</p>
                  <p className="text-xs text-slate-400">Son giriş: {formatDateTime(s.lastLoginAt)}</p>
                </div>
                {s.role === "ADMIN_STAFF" && <ActionButton action={toggleUserAction} fields={{ id: s.id }} label={s.isActive ? "Pasife al" : "Aktifleştir"} confirm="Emin misiniz?" />}
              </div>
              {s.role === "SUPER_ADMIN" ? <p className="mt-3 text-sm text-slate-500">Platform sahibi tüm yetkilere sahiptir.</p> : <div className="mt-3 border-t border-slate-100 pt-3"><StaffPermForm action={updateAdminStaffAction} id={s.id} perms={perms} current={s.permissions} /></div>}
            </Card>
          ))}
        </div>
        <Card title="Yeni personel">
          <Notice tone="info">Geçici şifre yalnızca bir kez gösterilir.</Notice>
          <div className="mt-4"><NewStaffForm action={createAdminStaffAction} perms={perms} schema="adminStaff" /></div>
        </Card>
      </div>
    </>
  );
}
