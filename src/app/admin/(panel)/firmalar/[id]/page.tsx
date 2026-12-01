import Link from "next/link";
import { notFound } from "next/navigation";
import type { CompanyStatus } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Avatar, Badge, Card, DL, DemoBadge, PageHeader, StatCard, StatusBadge, Timeline } from "@/components/ui";
import { formatDate, formatDateTime, formatTL } from "@/lib/format";
import { COMPANY_STATUS, COMPANY_TYPE, RISK_LEVEL, SUBSCRIPTION_STATUS } from "@/lib/labels";
import { ROLE_LABELS, hasAdminPermission } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { companyBalance } from "@/lib/subscription";
import { setCompanyStatusAction, toggleUserAction } from "@/server/admin-actions";

const ACTIONS: Record<CompanyStatus, { to: CompanyStatus; label: string; cls: string; note?: boolean }[]> = {
  NEW: [{ to: "IN_REVIEW", label: "İncelemeye al", cls: "btn btn-outline" }, { to: "APPROVED", label: "Onayla", cls: "btn btn-success" }, { to: "DOCS_REQUESTED", label: "Ek belge iste", cls: "btn btn-outline", note: true }, { to: "REJECTED", label: "Reddet", cls: "btn btn-danger", note: true }],
  IN_REVIEW: [{ to: "APPROVED", label: "Onayla", cls: "btn btn-success" }, { to: "DOCS_REQUESTED", label: "Ek belge iste", cls: "btn btn-outline", note: true }, { to: "REJECTED", label: "Reddet", cls: "btn btn-danger", note: true }],
  DOCS_REQUESTED: [{ to: "IN_REVIEW", label: "İncelemeye al", cls: "btn btn-outline" }, { to: "APPROVED", label: "Onayla", cls: "btn btn-success" }, { to: "REJECTED", label: "Reddet", cls: "btn btn-danger", note: true }],
  APPROVED: [{ to: "SUSPENDED", label: "Askıya al", cls: "btn btn-danger", note: true }],
  REJECTED: [{ to: "IN_REVIEW", label: "Yeniden incelemeye al", cls: "btn btn-outline" }, { to: "APPROVED", label: "Onayla", cls: "btn btn-success" }],
  SUSPENDED: [{ to: "APPROVED", label: "Hesabı tekrar aktif et", cls: "btn btn-success" }],
};

export default async function AdminCompanyDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireAdminPage("companies.view");
  const { id } = await params;
  const c = await db.company.findUnique({
    where: { id },
    include: {
      users: { orderBy: { createdAt: "asc" } },
      documents: { include: { file: true }, orderBy: { createdAt: "desc" } },
      statusHistory: { orderBy: { createdAt: "desc" } },
      subscriptions: { include: { package: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!c) notFound();
  const canManage = hasAdminPermission(u, "companies.manage");
  const [orders, rfqs, products, balance, complaints, logs] = await Promise.all([
    db.order.count({ where: c.type === "BUYER" ? { buyerId: c.id } : { supplierId: c.id } }),
    db.quoteRequest.count({ where: c.type === "BUYER" ? { buyerId: c.id } : { supplierId: c.id } }),
    db.product.count({ where: { supplierId: c.id } }),
    companyBalance(c.id),
    db.complaint.count({ where: { targetCompanyId: c.id } }),
    hasAdminPermission(u, "audit.view") ? db.auditLog.findMany({ where: { OR: [{ entityId: c.id }, { companyId: c.id }] }, orderBy: { createdAt: "desc" }, take: 15 }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader
        title={c.name}
        description={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge map={COMPANY_TYPE} value={c.type} /><StatusBadge map={COMPANY_STATUS} value={c.status} />{hasAdminPermission(u, "risk.view") && <StatusBadge map={RISK_LEVEL} value={c.riskLevel} />}{c.isDemo && <DemoBadge />}</span>}
        back={{ href: c.type === "BUYER" ? "/admin/firmalar" : "/admin/tedarikciler", label: c.type === "BUYER" ? "Firmalar" : "Tedarikçiler" }}
        actions={hasAdminPermission(u, "risk.view") && <Link href={`/admin/risk/${c.id}`} className="btn btn-outline">Risk kaydı</Link>}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Teklif talebi" value={rfqs} />
        <StatCard label="Sipariş" value={orders} />
        {c.type === "SUPPLIER" && <StatCard label="Ürün" value={products} />}
        <StatCard label="Bakiye" value={formatTL(balance)} />
        <StatCard label="Hakkındaki şikâyet" value={complaints} tone={complaints ? "red" : "navy"} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {canManage && ACTIONS[c.status].length > 0 && (
            <Card title="Başvuru / hesap işlemleri">
              {c.statusNote && <p className="mb-3 text-sm text-slate-600">Son not: {c.statusNote}</p>}
              <div className="flex flex-wrap gap-2">
                {ACTIONS[c.status].map((a) => (
                  <ActionButton key={a.to} action={setCompanyStatusAction} fields={{ id: c.id, to: a.to }} label={a.label} className={a.cls} confirm={`${c.name}: ${a.label}`} reason={a.note ? { label: "Firmaya iletilecek açıklama", required: true, minLength: 5 } : { label: "Not (opsiyonel)" }} />
                ))}
              </div>
            </Card>
          )}
          <Card title="Firma bilgileri">
            <div className="mb-4 flex items-center gap-3"><Avatar name={c.name} src={fileUrl(c.logoFileId)} size={56} /><p className="text-sm text-slate-600">{c.description ?? "Açıklama yok."}</p></div>
            <DL items={[["Vergi no", c.taxNumber], ["Vergi dairesi", c.taxOffice], ["İl", c.city], ["Adres", c.address], ["Telefon", c.phone], ["E-posta", c.email], ["Web", c.website], ["Kuruluş", c.foundedYear], ["Çalışan", c.employeeCount], ["Faaliyet alanları", c.sectors.join(", ")], ["Hizmet bölgeleri", c.serviceRegions.join(", ") || "—"], ["Kayıt", formatDateTime(c.createdAt)], ["Onay", formatDate(c.approvedAt)]]} />
          </Card>
          <Card title={`Belgeler (${c.documents.length})`}>
            {c.documents.length === 0 ? <p className="text-sm text-slate-500">Firma henüz belge yüklemedi.</p> : (
              <ul className="divide-y divide-slate-100">
                {c.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div><p className="font-medium">{d.docType}</p><p className="text-xs text-slate-500">{d.file.originalName} · {(d.file.size / 1024).toFixed(0)} KB · {formatDateTime(d.createdAt)}</p></div>
                    <a href={fileUrl(d.fileId)!} target="_blank" className="btn btn-outline btn-sm">Görüntüle</a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Kullanıcılar" pad={false}>
            <table className="tbl">
              <thead><tr><th>Ad</th><th>Rol</th><th>Son giriş</th><th>Durum</th><th></th></tr></thead>
              <tbody>
                {c.users.map((x) => (
                  <tr key={x.id}>
                    <td>{x.name}<p className="text-xs text-slate-500">{x.email}</p></td>
                    <td className="text-xs">{ROLE_LABELS[x.role]}</td>
                    <td className="text-xs">{formatDateTime(x.lastLoginAt)}</td>
                    <td>{x.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Pasif</Badge>}</td>
                    <td>{hasAdminPermission(u, "users.manage") && <ActionButton action={toggleUserAction} fields={{ id: x.id }} label={x.isActive ? "Pasife al" : "Aktifleştir"} confirm={`${x.email} ${x.isActive ? "pasife alınsın" : "aktifleştirilsin"} mi?`} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Abonelikler">
            <ul className="space-y-2 text-sm">
              {c.subscriptions.map((s) => (
                <li key={s.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between"><b>{s.package.name}</b><StatusBadge map={SUBSCRIPTION_STATUS} value={s.status} /></div>
                  <p className="text-xs text-slate-500">Kurulum {formatTL(s.setupFeeAmount)} {s.setupFeePaid ? "✓" : "(ödenmedi)"} · Aylık {formatTL(s.monthlyFeeAmount)}</p>
                </li>
              ))}
            </ul>
            {hasAdminPermission(u, "finance.view") && <Link href={`/admin/abonelikler?q=${encodeURIComponent(c.name)}`} className="link mt-3 inline-block text-sm">Abonelik yönetimi →</Link>}
          </Card>
          <Card title="Firma geçmişi">
            <Timeline items={c.statusHistory.map((h) => ({ title: <StatusBadge map={COMPANY_STATUS} value={h.toStatus} />, meta: `${formatDateTime(h.createdAt)} · ${h.actorName ?? "Sistem"}`, body: h.note }))} />
          </Card>
          {logs.length > 0 && (
            <Card title="Son işlem kayıtları">
              <ul className="space-y-2 text-xs">{logs.map((l) => <li key={l.id}><span className="font-mono text-navy-700">{l.action}</span> · {l.actorEmail ?? "sistem"} · {formatDateTime(l.createdAt)}</li>)}</ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
