import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, CheckboxGroup, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { code, formatDateTime } from "@/lib/format";
import { APPEAL_STATUS, COMPLAINT_STATUS, RISK_LEVEL, options } from "@/lib/labels";
import { hasAdminPermission } from "@/lib/permissions";
import { riskSignals } from "@/lib/risk";
import { changeRiskLevelAction, decideAppealAction } from "@/server/admin-actions";

export default async function RiskDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireAdminPage("risk.view");
  const { id } = await params;
  const c = await db.company.findUnique({ where: { id } });
  if (!c) notFound();
  const [signals, events, complaints, appeals] = await Promise.all([
    riskSignals(c.id, c.type),
    db.riskEvent.findMany({ where: { companyId: c.id }, orderBy: { createdAt: "desc" } }),
    db.complaint.findMany({ where: { targetCompanyId: c.id }, orderBy: { createdAt: "desc" }, include: { reporter: { select: { name: true } } } }),
    db.riskAppeal.findMany({ where: { companyId: c.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const canManage = hasAdminPermission(u, "risk.manage");
  return (
    <>
      <PageHeader title={c.name} description={<>Mevcut seviye: <StatusBadge map={RISK_LEVEL} value={c.riskLevel} /></>} back={{ href: "/admin/risk", label: "Risk ve Güven" }} actions={<Link href={`/admin/firmalar/${c.id}`} className="btn btn-outline">Firma detayı</Link>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Davranış sinyalleri (son 180 gün)">
            <Notice tone="info">Sinyaller kanıt değil, inceleme göstergesidir. Sektör pratikleri (ör. numune maliyeti düşük ürünlerde çok sayıda numune normal olabilir) dikkate alınmalıdır.</Notice>
            <table className="tbl mt-3">
              <thead><tr><th>Sinyal</th><th>Değer</th><th>Eşik</th><th>Açıklama</th></tr></thead>
              <tbody>{signals.map((s) => <tr key={s.key} className={s.triggered ? "bg-amber-50/60" : ""}><td className="font-medium">{s.triggered ? "⚠ " : ""}{s.label}</td><td>{s.value}</td><td>≥ {s.threshold}</td><td className="text-xs text-slate-600">{s.note}</td></tr>)}</tbody>
            </table>
          </Card>
          <Card title={`Şikâyetler (${complaints.length})`}>
            {complaints.length === 0 ? <p className="text-sm text-slate-500">Bu firma hakkında şikâyet yok.</p> : (
              <ul className="space-y-3">{complaints.map((x) => <li key={x.id} className="rounded-lg border border-slate-200 p-3 text-sm"><div className="flex items-center justify-between"><b>{code("SK", x.no)} – {x.subject}</b><StatusBadge map={COMPLAINT_STATUS} value={x.status} /></div><p className="mt-1 text-slate-600">{x.description}</p><p className="mt-1 text-xs text-slate-400">Bildiren: {x.reporter.name} · {formatDateTime(x.createdAt)}</p>{x.resolution && <p className="mt-1 text-xs">Sonuç: {x.resolution}</p>}</li>)}</ul>
            )}
            <Link href="/admin/sikayetler" className="link mt-3 inline-block text-sm">Şikâyet yönetimi →</Link>
          </Card>
          <Card title="Risk kayıt geçmişi">
            {events.length === 0 ? <p className="text-sm text-slate-500">Kayıt yok.</p> : (
              <ul className="space-y-3">{events.map((e) => <li key={e.id} className="border-b border-slate-100 pb-3 text-sm last:border-0"><StatusBadge map={RISK_LEVEL} value={e.previousLevel} /> → <StatusBadge map={RISK_LEVEL} value={e.newLevel} /><p className="mt-1">{e.reason}</p>{e.evidence && <p className="text-xs text-slate-600">Kanıt: {e.evidence}</p>}{e.signals.length > 0 && <p className="text-xs text-slate-500">Sinyaller: {e.signals.join(", ")}</p>}<p className="text-xs text-slate-400">{e.actorName} · {formatDateTime(e.createdAt)}</p></li>)}</ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          {canManage ? (
            <Card title="Risk seviyesini değiştir">
              <ActionForm action={changeRiskLevelAction} schema="riskChange" className="space-y-3">
                <input type="hidden" name="companyId" value={c.id} />
                <Select name="newLevel" label="Yeni seviye" options={options(RISK_LEVEL)} defaultValue={c.riskLevel} />
                <CheckboxGroup name="signals" label="Dayanak sinyaller" columns={2} options={signals.map((s) => ({ value: s.label, label: `${s.label} (${s.value})` }))} defaultValues={signals.filter((s) => s.triggered).map((s) => s.label)} />
                <Textarea name="reason" label="Gerekçe (firmaya gösterilir)" required rows={4} hint="En az 20 karakter. Kanıta dayalı, nesnel bir açıklama yazın." />
                <Textarea name="evidence" label="Kanıt / iç not" rows={3} />
                <SubmitButton className="btn btn-primary w-full">Kaydet</SubmitButton>
              </ActionForm>
            </Card>
          ) : <Notice tone="info">Seviye değiştirmek için “risk.manage” yetkisi gerekir.</Notice>}
          <Card title="İtirazlar">
            {appeals.length === 0 ? <p className="text-sm text-slate-500">İtiraz yok.</p> : (
              <ul className="space-y-3">{appeals.map((a) => (
                <li key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <StatusBadge map={APPEAL_STATUS} value={a.status} />
                  <p className="mt-1">{a.message}</p>
                  <p className="text-xs text-slate-400">{formatDateTime(a.createdAt)}</p>
                  {a.response && <p className="mt-1 text-xs">Yanıt: {a.response}</p>}
                  {a.status === "OPEN" && canManage && (
                    <div className="mt-2 flex gap-2">
                      <ActionButton action={decideAppealAction} fields={{ id: a.id, decision: "accept" }} label="Kabul et" className="btn btn-success btn-sm" confirm="İtiraz kabul edilsin mi? Risk seviyesi önceki duruma döner." reason={{ label: "Firmaya yanıt", required: true, minLength: 10 }} />
                      <ActionButton action={decideAppealAction} fields={{ id: a.id, decision: "reject" }} label="Reddet" className="btn btn-danger btn-sm" confirm="İtiraz reddedilsin mi?" reason={{ label: "Firmaya yanıt (gerekçe)", required: true, minLength: 10 }} />
                    </div>
                  )}
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
