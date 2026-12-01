import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Input, SubmitButton, Textarea } from "@/components/forms";
import { Card, DL, Notice, PageHeader } from "@/components/ui";
import { code, formatNumber, formatTL, toDateInput } from "@/lib/format";
import { spGet, type SP } from "@/lib/list";
import { createOrderFromBidAction, createOrderFromQuoteAction } from "@/server/trade-actions";

export const metadata = { title: "Sipariş Oluştur" };

export default async function NewOrder({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("orders");
  const sp = await searchParams;
  const quoteId = spGet(sp, "teklif");
  const bidId = spGet(sp, "ihale-teklif");
  let src: { title: string; supplier: string; qty: number; unit: string; unitPrice: number; lead: number; payment: string; hidden: [string, string]; ref: string } | null = null;
  if (quoteId) {
    const q = await db.quote.findFirst({ where: { id: quoteId, status: "ACCEPTED", request: { buyerId: u.company.id } }, include: { request: true, supplier: true } });
    if (q) src = { title: q.request.title, supplier: q.supplier.name, qty: q.request.quantity, unit: q.request.unit, unitPrice: Number(q.unitPrice), lead: q.leadTimeDays, payment: q.paymentTerms, hidden: ["quoteId", q.id], ref: `Teklif ${code("TK", q.no)}` };
  } else if (bidId) {
    // Kazanan teklif bu alıcıya ait olmalı; satıcı ihaleyi açan toptancıdır.
    const b = await db.tenderBid.findFirst({ where: { id: bidId, status: "WON", bidderId: u.company.id, order: null }, include: { tender: { include: { owner: true } } } });
    const lead = b ? b.leadTimeDays ?? (b.tender.estimatedDelivery ? Math.max(1, Math.ceil((b.tender.estimatedDelivery.getTime() - Date.now()) / 864e5)) : 14) : 14;
    if (b) src = { title: b.tender.title, supplier: b.tender.owner.name, qty: b.quantity, unit: b.tender.unit, unitPrice: Number(b.unitPrice), lead, payment: b.paymentTerms ?? b.tender.paymentTerms, hidden: ["bidId", b.id], ref: `İhale ${code("IH", b.tender.no)}` };
  }
  if (!src) notFound();
  return (
    <>
      <PageHeader title="Sipariş oluştur" description={`${src.ref} üzerinden sipariş kaydı`} back={{ href: "/firma/siparisler", label: "Siparişlerim" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Sipariş detayları" className="lg:col-span-2">
          <ActionForm action={quoteId ? createOrderFromQuoteAction : createOrderFromBidAction} schema="order" className="space-y-4">
            <input type="hidden" name={src.hidden[0]} value={src.hidden[1]} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="quantity" type="number" min={1} label={`Miktar (${src.unit})`} defaultValue={src.qty} required hint={`Birim fiyat: ${formatTL(src.unitPrice)} (teklifteki fiyat)`} />
              <Input name="estimatedDelivery" type="date" label="Tahmini teslimat" defaultValue={toDateInput(new Date(Date.now() + src.lead * 864e5))} />
            </div>
            <Textarea name="deliveryAddress" label="Teslimat adresi" required rows={2} defaultValue={u.company.address ?? ""} />
            <Input name="paymentTerms" label="Ödeme koşulları" required defaultValue={src.payment} />
            <Textarea name="notes" label="Açıklamalar" rows={3} />
            <Notice tone="info">Sipariş, tedarikçinin onayına gönderilir. Ödeme taraflar arasında platform dışında yapılır; ISAGI süreci kayıt ve koordinasyon amacıyla yönetir.</Notice>
            <div className="flex justify-end"><SubmitButton className="btn btn-accent">Siparişi oluştur</SubmitButton></div>
          </ActionForm>
        </Card>
        <Card title="Özet">
          <DL items={[["Konu", src.title], ["Tedarikçi", src.supplier], ["Teklif miktarı", `${formatNumber(src.qty)} ${src.unit}`], ["Birim fiyat", formatTL(src.unitPrice)], ["Teklif toplamı", formatTL(src.unitPrice * src.qty)], ["Teslim süresi", `${src.lead} gün`]]} />
        </Card>
      </div>
    </>
  );
}
