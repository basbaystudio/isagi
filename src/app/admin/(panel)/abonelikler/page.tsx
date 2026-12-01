import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, Notice, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { formatDate, formatTL, toNum } from "@/lib/format";
import { BILLING_CYCLE, SUBSCRIPTION_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { hasAdminPermission } from "@/lib/permissions";
import { activateSubscriptionAction, cancelSubscriptionAction, chargeSubscriptionAction } from "@/server/admin-actions";

export const metadata = { title: "Abonelik Yönetimi" };

export default async function Subscriptions({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireAdminPage("finance.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", fatura: "nextBillingDate" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), SUBSCRIPTION_STATUS);
  const pkg = lp.get("paket");
  const where: Prisma.SubscriptionWhereInput = { ...(status ? { status } : {}), ...(pkg ? { packageId: pkg } : {}), ...(lp.q ? { company: { name: ilike(lp.q) } } : {}) };
  const [rows, total, pkgs, active, mrr, due] = await Promise.all([
    db.subscription.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { company: { select: { id: true, name: true, type: true } }, package: true } }),
    db.subscription.count({ where }),
    db.package.findMany({ orderBy: { sortOrder: "asc" } }),
    db.subscription.count({ where: { status: "ACTIVE" } }),
    db.subscription.aggregate({ where: { status: "ACTIVE" }, _sum: { monthlyFeeAmount: true } }),
    db.subscription.count({ where: { status: "ACTIVE", nextBillingDate: { lte: new Date() } } }),
  ]);
  const manage = hasAdminPermission(u, "finance.manage");
  return (
    <>
      <PageHeader title="Abonelik Yönetimi" description="Abonelikleri aktifleştirin, dönem tahsilatlarını kaydedin." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Aktif abonelik" value={active} tone="green" />
        <StatCard label="Aylık tekrarlayan gelir (MRR, aylık bazda)" value={formatTL(mrr._sum.monthlyFeeAmount)} tone="green" />
        <StatCard label="Tahsilat günü gelmiş" value={due} tone="orange" />
        <StatCard label="Ödeme bekleyen / deneme" value={`${await db.subscription.count({ where: { status: "PENDING_PAYMENT" } })} / ${await db.subscription.count({ where: { status: "TRIALING" } })}`} tone="orange" />
      </div>
      <Notice tone="warn">Bu MVP&apos;de online ödeme entegrasyonu yoktur. Tahsilatlar havale/EFT ile alınır ve burada manuel olarak kaydedilir veya firma bakiyesinden düşülür.</Notice>
      <div className="mt-4"><ListToolbar placeholder="Firma ara…" filters={[{ name: "durum", label: "Durum", options: options(SUBSCRIPTION_STATUS) }, { name: "paket", label: "Paket", options: pkgs.map((p) => ({ value: p.id, label: p.name })) }]} /></div>
      <Table sp={sp} cols={[{ label: "Firma" }, { label: "Paket" }, { label: "Kurulum" }, { label: "Dönem / ücret" }, { label: "Durum" }, { label: "Sonraki fatura", sort: "fatura" }, { label: "Oluşturulma", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((s) => (
          <tr key={s.id}>
            <td><Link className="link" href={`/admin/firmalar/${s.company.id}`}>{s.company.name}</Link></td>
            <td>{s.package.name}</td>
            <td className="whitespace-nowrap">{formatTL(s.setupFeeAmount)} {s.setupFeePaid ? "✓" : toNum(s.setupFeeAmount) > 0 ? <span className="text-xs text-amber-700">(ödenmedi)</span> : ""}</td>
            <td className="whitespace-nowrap">{BILLING_CYCLE[s.billingCycle]} · {formatTL(toNum(s.periodFeeAmount) || s.monthlyFeeAmount)}</td>
            <td><StatusBadge map={SUBSCRIPTION_STATUS} value={s.status} />{s.status === "TRIALING" && <p className="text-xs text-slate-500">bitiş {formatDate(s.trialEndsAt)}</p>}</td>
            <td className={`whitespace-nowrap ${s.nextBillingDate && s.nextBillingDate <= new Date() && s.status === "ACTIVE" ? "font-semibold text-red-600" : ""}`}>{formatDate(s.nextBillingDate)}</td>
            <td className="whitespace-nowrap">{formatDate(s.createdAt)}</td>
            <td className="whitespace-nowrap">
              {manage && (
                <div className="flex flex-wrap gap-1">
                  {["PENDING_PAYMENT", "TRIALING"].includes(s.status) && <ActionButton action={activateSubscriptionAction} fields={{ id: s.id }} label="Ödeme alındı, aktifleştir" className="btn btn-success btn-sm" confirm={`${s.company.name} – ${s.package.name} aktifleştirilsin mi? ${BILLING_CYCLE[s.billingCycle]} ücret (${formatTL(toNum(s.periodFeeAmount) || s.monthlyFeeAmount)}) tahsil edildi olarak kaydedilir.`} reason={{ label: "Havale/EFT referansı" }} />}
                  {s.status === "ACTIVE" && <ActionButton action={chargeSubscriptionAction} fields={{ id: s.id, method: "external" }} label="Havale tahsilatı" confirm={`${formatTL(toNum(s.periodFeeAmount) || s.monthlyFeeAmount)} dönem tahsilatı kaydedilsin mi?`} />}
                  {s.status === "ACTIVE" && <ActionButton action={chargeSubscriptionAction} fields={{ id: s.id, method: "balance" }} label="Bakiyeden tahsil et" confirm={`${formatTL(toNum(s.periodFeeAmount) || s.monthlyFeeAmount)} firma bakiyesinden düşülsün mü?`} />}
                  {["ACTIVE", "PENDING_PAYMENT", "TRIALING"].includes(s.status) && <ActionButton action={cancelSubscriptionAction} fields={{ id: s.id }} label="İptal" className="btn btn-ghost btn-sm text-red-600" confirm="Abonelik iptal edilsin mi?" reason={{ label: "Gerekçe", required: true }} />}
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
