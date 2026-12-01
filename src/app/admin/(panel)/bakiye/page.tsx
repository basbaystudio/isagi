import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, Input, ModalForm, Select } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDateTime, formatTL } from "@/lib/format";
import { TX_STATUS, TX_TYPE, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { hasAdminPermission } from "@/lib/permissions";
import { manualAdjustmentAction, processTopupAction } from "@/server/admin-actions";

export const metadata = { title: "Bakiye ve İşlem Yönetimi" };

export default async function AdminBalance({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireAdminPage("finance.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "amount" }, defaultSort: "tarih:desc" });
  const type = enumOrUndef(lp.get("tur"), TX_TYPE);
  const status = enumOrUndef(lp.get("durum"), TX_STATUS);
  const where: Prisma.TransactionWhereInput = { ...(type ? { type } : {}), ...(status ? { status } : {}), ...(lp.q ? { OR: [{ company: { name: ilike(lp.q) } }, { reference: ilike(lp.q) }, { description: ilike(lp.q) }] } : {}) };
  const [rows, total, pending, balances, companies] = await Promise.all([
    db.transaction.findMany({ where, orderBy: [{ status: "desc" }, lp.orderBy], skip: lp.skip, take: lp.take, include: { company: { select: { id: true, name: true } } } }),
    db.transaction.count({ where }),
    db.transaction.aggregate({ where: { status: "PENDING" }, _sum: { amount: true }, _count: true }),
    db.transaction.aggregate({ where: { status: "COMPLETED", affectsBalance: true }, _sum: { amount: true } }),
    db.company.findMany({ where: { status: { not: "NEW" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const manage = hasAdminPermission(u, "finance.manage");
  return (
    <>
      <PageHeader
        title="Bakiye ve İşlem Yönetimi"
        description="Tüm finansal hareketler. Bakiye yükleme talepleri ödeme doğrulandıktan sonra onaylanır."
        actions={manage && (
          <ModalForm trigger="Manuel düzeltme / iade" title="Bakiye düzeltmesi" action={manualAdjustmentAction} schema="adjustment">
            <Select name="companyId" label="Firma" required placeholder="Seçin" options={companies.map((c) => ({ value: c.id, label: c.name }))} />
            <div className="grid grid-cols-2 gap-3">
              <Select name="type" label="Tür" options={[{ value: "ADJUSTMENT", label: "Düzeltme" }, { value: "REFUND", label: "İade" }]} />
              <Input name="amount" type="number" step="0.01" label="Tutar (TL, eksi değer düşer)" required />
            </div>
            <Input name="description" label="Açıklama" required />
          </ModalForm>
        )}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Onay bekleyen işlem" value={pending._count} hint={formatTL(pending._sum.amount)} tone="orange" href="?durum=PENDING" />
        <StatCard label="Firmalardaki toplam bakiye" value={formatTL(balances._sum.amount)} />
      </div>
      <ListToolbar placeholder="Firma, referans veya açıklama…" filters={[{ name: "tur", label: "Tür", options: options(TX_TYPE) }, { name: "durum", label: "Durum", options: options(TX_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Firma" }, { label: "Tür" }, { label: "Açıklama" }, { label: "Bakiye etkisi", sort: "tutar", className: "text-right" }, { label: "Gelir", className: "text-right" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("IS", t.no)}</td>
            <td><Link className="link" href={`/admin/firmalar/${t.company.id}`}>{t.company.name}</Link></td>
            <td><StatusBadge map={TX_TYPE} value={t.type} /></td>
            <td className="max-w-xs text-xs">{t.description}{t.reference && <p className="text-slate-500">Ref: {t.reference}</p>}</td>
            <td className="whitespace-nowrap text-right">{t.affectsBalance ? formatTL(t.amount) : "—"}</td>
            <td className="whitespace-nowrap text-right">{Number(t.revenue) ? formatTL(t.revenue) : "—"}</td>
            <td><StatusBadge map={TX_STATUS} value={t.status} /></td>
            <td className="whitespace-nowrap text-xs">{formatDateTime(t.createdAt)}</td>
            <td className="whitespace-nowrap">
              {manage && t.status === "PENDING" && (
                <div className="flex gap-1">
                  <ActionButton action={processTopupAction} fields={{ id: t.id, decision: "approve" }} label="Onayla" className="btn btn-success btn-sm" confirm={`${formatTL(t.amount)} ödemenin hesaba ulaştığını doğruladınız mı?`} />
                  <ActionButton action={processTopupAction} fields={{ id: t.id, decision: "reject" }} label="Reddet" className="btn btn-danger btn-sm" confirm="Talep reddedilsin mi?" reason={{ label: "Gerekçe", required: true }} />
                </div>
              )}
            </td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
