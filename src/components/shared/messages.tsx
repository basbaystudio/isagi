import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ActionForm, SubmitButton, Textarea } from "@/components/forms";
import { Avatar, Card, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/format";
import { ilike, listParams, type SP } from "@/lib/list";
import { sendMessageAction } from "@/server/trade-actions";

export async function ConversationList({ companyId, base, sp, side }: { companyId: string; base: string; sp: SP; side: "buyer" | "supplier" }) {
  const lp = listParams(sp, { sort: { last: "lastMessageAt" }, defaultSort: "last:desc" });
  const where = {
    ...(side === "buyer" ? { buyerId: companyId } : { supplierId: companyId }),
    ...(lp.q ? { OR: [{ subject: ilike(lp.q) }, { [side === "buyer" ? "supplier" : "buyer"]: { name: ilike(lp.q) } }] } : {}),
  };
  const [convs, total] = await Promise.all([
    db.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      skip: lp.skip,
      take: lp.take,
      include: {
        buyer: { select: { name: true } },
        supplier: { select: { name: true } },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: { select: { messages: { where: { readAt: null, senderCompanyId: { not: companyId } } } } },
      },
    }),
    db.conversation.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Mesajlar" description={side === "buyer" ? "Tedarikçilerle yazışmalarınız. Yeni konuşmayı tedarikçi sayfasından başlatabilirsiniz." : "Alıcı firmalarla yazışmalarınız."} />
      <form className="mb-4"><input name="q" defaultValue={lp.q} placeholder="Konu veya firma ara…" className="input max-w-md" /></form>
      {convs.length === 0 ? (
        <EmptyState
          title="Henüz mesajınız yok"
          description={side === "buyer" ? "Bir tedarikçinin sayfasındaki “Mesaj gönder” butonuyla konuşma başlatabilirsiniz." : "Alıcılar size mesaj gönderdiğinde burada görünecek."}
          action={side === "buyer" ? <Link href="/firma/tedarikciler" className="btn btn-primary">Tedarikçilere göz at</Link> : undefined}
        />
      ) : (
        <Card pad={false}>
          <ul className="divide-y divide-slate-100">
            {convs.map((c) => {
              const other = side === "buyer" ? c.supplier.name : c.buyer.name;
              const last = c.messages[0];
              return (
                <li key={c.id}>
                  <Link href={`${base}/mesajlar/${c.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                    <Avatar name={other} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-navy-900">{other}</p>
                        <span className="shrink-0 text-xs text-slate-400">{formatRelative(c.lastMessageAt)}</span>
                      </div>
                      <p className="truncate text-sm text-slate-700">{c.subject}</p>
                      {last && <p className="truncate text-xs text-slate-500">{last.body}</p>}
                    </div>
                    {c._count.messages > 0 && <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">{c._count.messages}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}

export async function ConversationView({ id, companyId, base }: { id: string; companyId: string; base: string }) {
  const conv = await db.conversation.findFirst({
    where: { id, OR: [{ buyerId: companyId }, { supplierId: companyId }] },
    include: { buyer: true, supplier: true, messages: { orderBy: { createdAt: "asc" }, include: { sender: { select: { name: true } } } } },
  });
  if (!conv) notFound();
  await db.message.updateMany({ where: { conversationId: conv.id, senderCompanyId: { not: companyId }, readAt: null }, data: { readAt: new Date() } });
  const other = conv.buyerId === companyId ? conv.supplier : conv.buyer;
  return (
    <>
      <PageHeader title={conv.subject} description={`Görüşülen firma: ${other.name}`} back={{ href: `${base}/mesajlar`, label: "Mesajlar" }} />
      <Card>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {conv.messages.map((m) => {
            const mine = m.senderCompanyId === companyId;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm sm:max-w-[70%] ${mine ? "rounded-br-sm bg-navy-900 text-white" : "rounded-bl-sm bg-slate-100 text-slate-800"}`}>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-[11px] ${mine ? "text-navy-200" : "text-slate-500"}`}>{m.sender.name} · {formatDateTime(m.createdAt)}{mine && m.readAt ? " · Okundu" : ""}</p>
                </div>
              </div>
            );
          })}
        </div>
        <ActionForm action={sendMessageAction} schema="message" resetOnSuccess className="mt-4 space-y-2 border-t border-slate-100 pt-4">
          <input type="hidden" name="conversationId" value={conv.id} />
          <Textarea name="body" rows={3} placeholder="Mesajınızı yazın…" required aria-label="Mesaj" />
          <div className="flex justify-end"><SubmitButton>Gönder</SubmitButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
