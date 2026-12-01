import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { Badge, EmptyState, PageHeader, Pagination, Table } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { ROLE_LABELS } from "@/lib/permissions";
import { resetUserPasswordAction, toggleUserAction } from "@/server/admin-actions";

export const metadata = { title: "Kullanıcı Yönetimi" };

export default async function Users({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireAdminPage("users.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", ad: "name", giris: "lastLoginAt" }, defaultSort: "tarih:desc" });
  const role = enumOrUndef(lp.get("rol"), ROLE_LABELS);
  const active = lp.get("durum");
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(active ? { isActive: active === "aktif" } : {}),
    ...(lp.q ? { OR: [{ name: ilike(lp.q) }, { email: ilike(lp.q) }, { company: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { company: { select: { id: true, name: true } } } }),
    db.user.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Kullanıcı Yönetimi" description="Platformdaki tüm kullanıcı hesapları. Pasife alınan kullanıcıların oturumları anında sonlandırılır." />
      <ListToolbar placeholder="Ad, e-posta veya firma…" filters={[{ name: "rol", label: "Rol", options: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })) }, { name: "durum", label: "Durum", options: [{ value: "aktif", label: "Aktif" }, { value: "pasif", label: "Pasif" }] }]} />
      <Table sp={sp} cols={[{ label: "Kullanıcı", sort: "ad" }, { label: "Rol" }, { label: "Firma" }, { label: "Son giriş", sort: "giris" }, { label: "Durum" }, { label: "Kayıt", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Kullanıcı bulunamadı" />}>
        {rows.map((x) => {
          const locked = x.role === "SUPER_ADMIN" || (x.role === "ADMIN_STAFF" && u.role !== "SUPER_ADMIN");
          return (
            <tr key={x.id}>
              <td>{x.name}<p className="text-xs text-slate-500">{x.email}</p></td>
              <td className="text-xs">{ROLE_LABELS[x.role]}</td>
              <td>{x.company ? <Link className="link" href={`/admin/firmalar/${x.company.id}`}>{x.company.name}</Link> : "—"}</td>
              <td className="whitespace-nowrap text-xs">{formatDateTime(x.lastLoginAt)}</td>
              <td>{x.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Pasif</Badge>}{x.lockedUntil && x.lockedUntil > new Date() && <Badge tone="orange">Kilitli</Badge>}</td>
              <td className="whitespace-nowrap text-xs">{formatDateTime(x.createdAt)}</td>
              <td className="whitespace-nowrap">
                {!locked && (
                  <div className="flex gap-1">
                    <ActionButton action={toggleUserAction} fields={{ id: x.id }} label={x.isActive ? "Pasife al" : "Aktifleştir"} confirm={`${x.email} ${x.isActive ? "pasife alınsın" : "aktifleştirilsin"} mi?`} />
                    <ActionButton action={resetUserPasswordAction} fields={{ id: x.id }} label="Şifre sıfırla" confirm={`${x.email} için geçici şifre oluşturulsun mu? Mevcut oturumları kapatılır.`} />
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
