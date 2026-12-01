import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ActionForm, Input, ModalForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, EmptyState, Notice, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDateTime } from "@/lib/format";
import { COMPLAINT_STATUS, TICKET_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { createComplaintAction, createTicketAction, replyTicketAction } from "@/server/company-actions";
import { getSettings } from "@/lib/settings";

const CATS = ["Hesap ve giriş", "Firma doğrulama", "Üyelik ve ödeme", "Teklif / sipariş süreci", "İhale", "Reklam", "Teknik sorun", "Diğer"].map((c) => ({ value: c, label: c }));

export async function SupportPage({ companyId, base, sp }: { companyId: string; base: string; sp: SP }) {
  const lp = listParams(sp, { sort: { createdAt: "createdAt", updatedAt: "updatedAt" }, defaultSort: "updatedAt:desc" });
  const status = enumOrUndef(lp.get("durum"), TICKET_STATUS);
  const where = { companyId, ...(status ? { status } : {}), ...(lp.q ? { subject: ilike(lp.q) } : {}) };
  const [tickets, total, complaints, partners, settings] = await Promise.all([
    db.supportTicket.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take }),
    db.supportTicket.count({ where }),
    db.complaint.findMany({ where: { reporterCompanyId: companyId }, orderBy: { createdAt: "desc" }, take: 10, include: { target: { select: { name: true } } } }),
    partnerCompanies(companyId),
    getSettings(),
  ]);
  return (
    <>
      <PageHeader
        title="Destek"
        description={`ISAGI destek ekibi: ${settings.supportEmail} · ${settings.supportPhone}`}
        actions={
          <>
            <ModalForm trigger="Şikâyet bildir" triggerClassName="btn btn-outline" title="Firma hakkında şikâyet bildir" action={createComplaintAction} schema="complaint" submitLabel="Şikâyeti gönder">
              <Notice tone="info">Şikâyetler gizli tutulur ve yalnızca ISAGI ekibi tarafından incelenir. Değerlendirme kanıtlara dayalı yapılır.</Notice>
              <Select name="targetCompanyId" label="Firma" required placeholder="Seçin" options={partners.map((p) => ({ value: p.id, label: p.name }))} hint="Yalnızca ticari ilişkiniz olan firmalar listelenir." />
              <Input name="subject" label="Konu" required />
              <Input name="relatedRef" label="İlgili kayıt no (opsiyonel)" placeholder="SP-000012, TT-000034…" />
              <Textarea name="description" label="Açıklama" required rows={5} />
            </ModalForm>
            <ModalForm trigger="Yeni destek talebi" title="Yeni destek talebi" action={createTicketAction} schema="ticket" submitLabel="Talebi oluştur">
              <Input name="subject" label="Konu" required />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select name="category" label="Kategori" required options={CATS} />
                <Select name="priority" label="Öncelik" defaultValue="NORMAL" options={[{ value: "LOW", label: "Düşük" }, { value: "NORMAL", label: "Normal" }, { value: "HIGH", label: "Yüksek" }]} />
              </div>
              <Textarea name="body" label="Açıklama" required rows={5} />
            </ModalForm>
          </>
        }
      />
      <h2 className="mb-3 text-sm font-semibold text-slate-600">Destek talepleri</h2>
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Konu" }, { label: "Kategori" }, { label: "Durum" }, { label: "Son güncelleme", sort: "updatedAt" }]}
        empty={<EmptyState title="Destek talebiniz yok" description="Sorununuzu “Yeni destek talebi” butonuyla iletebilirsiniz." />}
      >
        {tickets.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("DS", t.no)}</td>
            <td><Link className="link" href={`${base}/destek/${t.id}`}>{t.subject}</Link></td>
            <td>{t.category}</td>
            <td><StatusBadge map={TICKET_STATUS} value={t.status} /></td>
            <td>{formatDateTime(t.updatedAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
      {complaints.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-sm font-semibold text-slate-600">Bildirdiğim şikâyetler</h2>
          <Table cols={[{ label: "No" }, { label: "Firma" }, { label: "Konu" }, { label: "Durum" }, { label: "Tarih" }]}>
            {complaints.map((c) => (
              <tr key={c.id}>
                <td className="font-mono text-xs">{code("SK", c.no)}</td>
                <td>{c.target.name}</td>
                <td>{c.subject}{c.resolution && <p className="text-xs text-slate-500">ISAGI: {c.resolution}</p>}</td>
                <td><StatusBadge map={COMPLAINT_STATUS} value={c.status} /></td>
                <td>{formatDateTime(c.createdAt)}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </>
  );
}

async function partnerCompanies(me: string) {
  const [rfq, ord, conv] = await Promise.all([
    db.quoteRequest.findMany({ where: { OR: [{ buyerId: me }, { supplierId: me }] }, select: { buyer: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } } } }),
    db.order.findMany({ where: { OR: [{ buyerId: me }, { supplierId: me }] }, select: { buyer: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } } } }),
    db.conversation.findMany({ where: { OR: [{ buyerId: me }, { supplierId: me }] }, select: { buyer: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } } } }),
  ]);
  const m = new Map<string, string>();
  for (const r of [...rfq, ...ord, ...conv]) for (const c of [r.buyer, r.supplier]) if (c.id !== me) m.set(c.id, c.name);
  return [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function TicketView({ id, companyId, base }: { id: string; companyId: string; base: string }) {
  const t = await db.supportTicket.findFirst({ where: { id, companyId }, include: { messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } } } });
  if (!t) notFound();
  return (
    <>
      <PageHeader title={t.subject} description={<>{code("DS", t.no)} · {t.category} · <StatusBadge map={TICKET_STATUS} value={t.status} /></>} back={{ href: `${base}/destek`, label: "Destek" }} />
      <Card>
        <div className="space-y-4">
          {t.messages.map((m) => (
            <div key={m.id} className={`rounded-xl border p-4 ${m.isStaff ? "border-navy-200 bg-navy-50" : "border-slate-200"}`}>
              <p className="text-xs text-slate-500"><b className="text-slate-700">{m.isStaff ? "ISAGI Destek" : m.author.name}</b> · {formatDateTime(m.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
            </div>
          ))}
        </div>
        {t.status !== "CLOSED" ? (
          <ActionForm action={replyTicketAction} resetOnSuccess className="mt-4 space-y-2">
            <input type="hidden" name="id" value={t.id} />
            <Textarea name="body" label="Yanıtınız" required rows={3} />
            <div className="flex justify-end"><SubmitButton>Gönder</SubmitButton></div>
          </ActionForm>
        ) : (
          <p className="mt-4 text-sm text-slate-500">Bu talep kapatılmıştır.</p>
        )}
      </Card>
    </>
  );
}

