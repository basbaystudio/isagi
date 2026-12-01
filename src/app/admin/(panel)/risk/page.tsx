import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { Card, EmptyState, Notice, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { COMPANY_TYPE, RISK_LEVEL, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { riskSignals } from "@/lib/risk";

export const metadata = { title: "Risk ve Güven Yönetimi" };

export default async function RiskPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("risk.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { ad: "name", tarih: "updatedAt" }, defaultSort: "tarih:desc" });
  const level = enumOrUndef(lp.get("seviye"), RISK_LEVEL);
  const type = enumOrUndef(lp.get("tur"), COMPANY_TYPE);
  const onlySignals = lp.get("sinyal") === "1";
  const where: Prisma.CompanyWhereInput = { status: { not: "NEW" }, ...(level ? { riskLevel: level } : {}), ...(type ? { type } : {}), ...(lp.q ? { name: ilike(lp.q) } : {}) };
  const all = await db.company.findMany({ where, orderBy: lp.orderBy, select: { id: true, name: true, type: true, riskLevel: true, updatedAt: true } });
  const withSignals = await Promise.all(all.map(async (c) => ({ ...c, signals: (await riskSignals(c.id, c.type)).filter((s) => s.triggered) })));
  const filtered = onlySignals ? withSignals.filter((c) => c.signals.length || c.riskLevel !== "NORMAL") : withSignals;
  filtered.sort((a, b) => b.signals.length - a.signals.length || (a.riskLevel === "NORMAL" ? 1 : 0) - (b.riskLevel === "NORMAL" ? 1 : 0));
  const rows = filtered.slice(lp.skip, lp.skip + lp.take);
  const [counts, appeals, events] = await Promise.all([
    db.company.groupBy({ by: ["riskLevel"], _count: true }),
    db.riskAppeal.findMany({ where: { status: "OPEN" }, include: { company: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } }),
    db.riskEvent.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { company: { select: { id: true, name: true } } } }),
  ]);
  const c = (l: string) => counts.find((x) => x.riskLevel === l)?._count ?? 0;
  return (
    <>
      <PageHeader title="Risk ve Güven Yönetimi" description="Sinyaller yalnızca tekrarlanan davranışları gösterir ve risk seviyesini otomatik değiştirmez. Kararlar kanıta dayalı, gerekçeli ve kayıt altındadır; firmaların itiraz hakkı vardır." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Normal" value={c("NORMAL")} tone="green" />
        <StatCard label="Dikkat" value={c("ATTENTION")} tone="orange" />
        <StatCard label="Yüksek risk" value={c("HIGH")} tone="red" />
        <StatCard label="İnceleme altında" value={c("UNDER_REVIEW")} tone="orange" />
        <StatCard label="Açık itiraz" value={appeals.length} />
      </div>
      {appeals.length > 0 && (
        <Card title="Değerlendirme bekleyen itirazlar" className="mb-6">
          <ul className="space-y-2 text-sm">{appeals.map((a) => <li key={a.id} className="flex items-center justify-between gap-2"><span><b>{a.company.name}</b> – {a.message.slice(0, 120)}…</span><Link href={`/admin/risk/${a.company.id}`} className="btn btn-outline btn-sm">İncele</Link></li>)}</ul>
        </Card>
      )}
      <ListToolbar placeholder="Firma ara…" filters={[{ name: "seviye", label: "Seviye", options: options(RISK_LEVEL) }, { name: "tur", label: "Tür", options: options(COMPANY_TYPE) }, { name: "sinyal", label: "Kapsam", options: [{ value: "1", label: "Sinyali veya riski olanlar" }] }]} />
      <Table sp={sp} cols={[{ label: "Firma", sort: "ad" }, { label: "Tür" }, { label: "Seviye" }, { label: "Aktif sinyaller" }, { label: "" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-medium">{r.name}</td>
            <td><StatusBadge map={COMPANY_TYPE} value={r.type} /></td>
            <td><StatusBadge map={RISK_LEVEL} value={r.riskLevel} /></td>
            <td className="text-xs">{r.signals.length ? r.signals.map((s) => <p key={s.key}>⚠ {s.label} ({s.value})</p>) : <span className="text-slate-400">—</span>}</td>
            <td><Link href={`/admin/risk/${r.id}`} className="btn btn-outline btn-sm">Değerlendir</Link></td>
          </tr>
        ))}
      </Table>
      <Pagination total={filtered.length} page={lp.page} pageSize={lp.take} sp={sp} />
      <Card title="Son risk kararları" className="mt-6">
        {events.length === 0 ? <p className="text-sm text-slate-500">Kayıt yok.</p> : (
          <ul className="space-y-2 text-sm">{events.map((e) => <li key={e.id}><Link className="link" href={`/admin/risk/${e.company.id}`}>{e.company.name}</Link>: <StatusBadge map={RISK_LEVEL} value={e.previousLevel} /> → <StatusBadge map={RISK_LEVEL} value={e.newLevel} /> <span className="text-xs text-slate-500">{e.actorName} · {formatDateTime(e.createdAt)}</span></li>)}</ul>
        )}
      </Card>
      <div className="mt-6"><Notice tone="info">Risk kayıtlarına yalnızca “risk.view” yetkisi olan personel erişebilir; seviye değişikliği “risk.manage” yetkisi gerektirir. İlgili firma kendi kaydını ve gerekçeyi görebilir, itiraz edebilir. Diğer firmalar risk bilgisini göremez.</Notice></div>
    </>
  );
}
