import { notFound } from "next/navigation";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Input, SubmitButton, Textarea } from "@/components/forms";
import { Card, DL, Notice, PageHeader, PremiumBadge, StatusBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL, toDateInput } from "@/lib/format";
import { QUOTE_STATUS, RFQ_STATUS } from "@/lib/labels";
import { unitPriceFor } from "@/lib/catalog";
import { createQuoteAction, withdrawQuoteAction } from "@/server/trade-actions";

export default async function RfqForSupplier({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("quotes");
  const { id } = await params;
  const r = await db.quoteRequest.findFirst({
    where: { id, supplierId: u.company.id },
    include: { buyer: true, product: { include: { priceTiers: { orderBy: { minQty: "asc" } } } }, quotes: { where: { supplierId: u.company.id }, orderBy: { createdAt: "desc" } } },
  });
  if (!r) notFound();
  const listPrice = r.product ? unitPriceFor(r.product.priceTiers, r.quantity) : null;
  const canQuote = ["PENDING", "QUOTED"].includes(r.status);
  const active = r.quotes.find((q) => q.status === "SENT");
  return (
    <>
      <PageHeader title={r.title} description={<>{code("TT", r.no)} · <StatusBadge map={RFQ_STATUS} value={r.status} /></>} back={{ href: "/toptanci/teklif-talepleri", label: "Teklif talepleri" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Talep detayı">
            <DL items={[
              ["Alıcı firma", <span key="b">{r.buyer.name} ({r.buyer.city ?? "—"}) {r.buyer.isPremium && <PremiumBadge label="Premium Alıcı" />}</span>],
              ["Ürün", r.product?.name ?? "Genel talep"],
              ["Miktar", `${formatNumber(r.quantity)} ${r.unit}`],
              ["Hedef birim fiyat", r.targetPrice ? formatTL(r.targetPrice) : "Belirtilmedi"],
              ["Teslimat", r.deliveryRegion],
              ["İhtiyaç tarihi", formatDate(r.neededBy)],
              ["Talep tarihi", formatDateTime(r.createdAt)],
              ["Son yanıt tarihi", formatDate(r.expiresAt)],
            ]} />
            {r.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm">{r.notes}</p>}
          </Card>
          {r.quotes.length > 0 && (
            <Card title="Verdiğiniz teklifler" pad={false}>
              <table className="tbl">
                <thead><tr><th>No</th><th className="text-right">Birim</th><th className="text-right">Toplam</th><th>Teslim</th><th>Geçerlilik</th><th>Durum</th><th></th></tr></thead>
                <tbody>
                  {r.quotes.map((q) => (
                    <tr key={q.id}>
                      <td className="font-mono text-xs">{code("TK", q.no)}</td>
                      <td className="text-right">{formatTL(q.unitPrice)}</td>
                      <td className="text-right font-semibold">{formatTL(q.totalPrice)}</td>
                      <td>{q.leadTimeDays} gün</td>
                      <td>{formatDate(q.validUntil)}</td>
                      <td><StatusBadge map={QUOTE_STATUS} value={q.status} />{q.buyerCancelReason && <p className="mt-1 text-xs text-red-600">{q.buyerCancelReason}</p>}</td>
                      <td>{q.status === "SENT" && <ActionButton action={withdrawQuoteAction} fields={{ id: q.id }} label="Geri çek" confirm="Teklif geri çekilsin mi?" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        <Card title={active ? "Teklifi güncelle" : "Teklif ver"}>
          {!canQuote ? (
            <Notice tone="info">Bu talep artık teklif kabul etmiyor.</Notice>
          ) : (
            <ActionForm action={createQuoteAction} schema="quote" className="space-y-4">
              <input type="hidden" name="requestId" value={r.id} />
              {active && <Notice tone="warn">Yeni teklif gönderdiğinizde mevcut teklifiniz ({code("TK", active.no)}) otomatik geri çekilir.</Notice>}
              <Input name="unitPrice" type="number" step="0.01" min={0.01} label="Birim fiyat (TL, KDV hariç)" required defaultValue={listPrice ?? ""} hint={listPrice ? `Liste fiyatınız bu miktar için ${formatTL(listPrice)}` : undefined} />
              <Input name="leadTimeDays" type="number" min={1} max={365} label="Teslimat süresi (gün)" required defaultValue={7} />
              <Input name="paymentTerms" label="Ödeme koşulları" required placeholder="Örn. 30 gün vadeli" />
              <Input name="validUntil" type="date" label="Geçerlilik tarihi" required defaultValue={toDateInput(new Date(Date.now() + 14 * 864e5))} />
              <Textarea name="notes" label="Açıklama" rows={3} placeholder="Nakliye, ambalaj, KDV gibi bilgiler…" />
              <SubmitButton className="btn btn-accent w-full">Teklifi gönder</SubmitButton>
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
