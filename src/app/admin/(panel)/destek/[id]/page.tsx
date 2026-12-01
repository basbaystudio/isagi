import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { code, formatDateTime } from "@/lib/format";
import { TICKET_STATUS, options } from "@/lib/labels";
import { adminReplyTicketAction } from "@/server/admin-actions";

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("support.manage");
  const { id } = await params;
  const t = await db.supportTicket.findUnique({ where: { id }, include: { company: true, user: true, messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } } } });
  if (!t) notFound();
  return (
    <>
      <PageHeader title={t.subject} description={<>{code("DS", t.no)} · {t.company?.name} · {t.user.name} ({t.user.email}) · <StatusBadge map={TICKET_STATUS} value={t.status} /></>} back={{ href: "/admin/destek", label: "Destek talepleri" }} />
      <Card>
        <div className="space-y-4">
          {t.messages.map((m) => (
            <div key={m.id} className={`rounded-xl border p-4 ${m.isStaff ? "border-navy-200 bg-navy-50" : "border-slate-200"}`}>
              <p className="text-xs text-slate-500"><b className="text-slate-700">{m.isStaff ? `ISAGI – ${m.author.name}` : m.author.name}</b> · {formatDateTime(m.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
            </div>
          ))}
        </div>
        <ActionForm action={adminReplyTicketAction} resetOnSuccess className="mt-5 space-y-3 border-t border-slate-100 pt-4">
          <input type="hidden" name="id" value={t.id} />
          <Textarea name="body" label="Yanıt" rows={4} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Select name="status" label="Durum" options={options(TICKET_STATUS)} defaultValue="ANSWERED" />
            <SubmitButton>Gönder / güncelle</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
