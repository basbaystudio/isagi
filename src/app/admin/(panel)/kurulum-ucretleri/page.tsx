import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatCard, StatusBadge, Table, Badge } from "@/components/ui";
import { formatDate, formatTL } from "@/lib/format";
import { SUBSCRIPTION_STATUS } from "@/lib/labels";
import { ilike, listParams, type SP } from "@/lib/list";
import { hasAdminPermission } from "@/lib/permissions";
import { markSetupFeePaidAction } from "@/server/admin-actions";

export const metadata = { title: "Kurulum Ücretleri" };

export default async function SetupFees({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireAdminPage("finance.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt" }, defaultSort: "tarih:desc" });
  const paid = lp.get("odeme");
  const where: Prisma.SubscriptionWhereInput = { setupFeeAmount: { gt: 0 }, status: { not: "CANCELLED" }, ...(paid ? { setupFeePaid: paid === "odendi" } : {}), ...(lp.q ? { company: { name: ilike(lp.q) } } : {}) };
  const [rows, total, collected, pending] = await Promise.all([
    db.subscription.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { company: { select: { id: true, name: true } }, package: true } }),
    db.subscription.count({ where }),
    db.transaction.aggregate({ where: { type: "SETUP_FEE", status: "COMPLETED" }, _sum: { revenue: true }, _count: true }),
    db.subscription.aggregate({ where: { setupFeePaid: false, setupFeeAmount: { gt: 0 }, status: "PENDING_PAYMENT" }, _sum: { setupFeeAmount: true }, _count: true }),
  ]);
  return (
    <>
      <PageHeader title="Kurulum Ücretleri" description="Tek seferlik kurulum ücretleri abonelik ücretinden ayrı izlenir." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Tahsil edilen kurulum geliri" value={formatTL(collected._sum.revenue)} hint={`${collected._count} tahsilat`} tone="green" />
        <StatCard label="Bekleyen kurulum ücreti" value={formatTL(pending._sum.setupFeeAmount)} hint={`${pending._count} firma`} tone="orange" />
      </div>
      <ListToolbar placeholder="Firma ara…" filters={[{ name: "odeme", label: "Ödeme", options: [{ value: "odendi", label: "Ödendi" }, { value: "bekliyor", label: "Bekliyor" }] }]} />
      <Table sp={sp} cols={[{ label: "Firma" }, { label: "Paket" }, { label: "Kurulum ücreti", className: "text-right" }, { label: "Ödeme" }, { label: "Abonelik" }, { label: "Tarih", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((s) => (
          <tr key={s.id}>
            <td><Link className="link" href={`/admin/firmalar/${s.company.id}`}>{s.company.name}</Link></td>
            <td>{s.package.name}</td>
            <td className="text-right font-semibold">{formatTL(s.setupFeeAmount)}</td>
            <td>{s.setupFeePaid ? <Badge tone="green">Ödendi</Badge> : <Badge tone="yellow">Bekliyor</Badge>}</td>
            <td><StatusBadge map={SUBSCRIPTION_STATUS} value={s.status} /></td>
            <td className="whitespace-nowrap">{formatDate(s.createdAt)}</td>
            <td>{!s.setupFeePaid && hasAdminPermission(u, "finance.manage") && <ActionButton action={markSetupFeePaidAction} fields={{ id: s.id }} label="Tahsil edildi" className="btn btn-success btn-sm" confirm={`${s.company.name} – ${formatTL(s.setupFeeAmount)} kurulum ücreti tahsil edildi olarak kaydedilsin mi?`} reason={{ label: "Havale/EFT referansı" }} />}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
