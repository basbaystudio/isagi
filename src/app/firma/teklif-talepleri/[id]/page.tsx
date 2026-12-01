import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { QUOTE_STATUS, RFQ_STATUS } from "@/lib/labels";
import { acceptQuoteAction, cancelAcceptedQuoteAction, cancelRfqAction, rejectQuoteAction } from "@/server/trade-actions";

export default async function RfqDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage("rfq");
  const { id } = await params;
  const r = await db.quoteRequest.findFirst({
    where: { id, buyerId: u.company.id },
    include: { supplier: true, product: true, quotes: { orderBy: { createdAt: "desc" }, include: { orders: { select: { id: true, no: true } } } } },
  });
  if (!r) notFound();
  return (
    <>
      <PageHeader
        title={r.title}
        description={<>{code("TT", r.no)} · <StatusBadge map={RFQ_STATUS} value={r.status} /></>}
        back={{ href: "/firma/teklif-talepleri", label: "Teklif taleplerim" }}
        actions={["PENDING", "QUOTED"].includes(r.status) && <ActionButton action={cancelRfqAction} fields={{ id: r.id }} label="Talebi kapat" className="btn btn-outline" confirm="Teklif talebi kapatılsın mı? Bekleyen teklifler reddedilmiş sayılır." />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-bold">Gelen teklifler</h2>
          {r.quotes.length === 0 && <Notice tone="info">Tedarikçinin teklifi bekleniyor. Teklif geldiğinde bildirim alacaksınız. Talep geçerliliği: {formatDate(r.expiresAt)}</Notice>}
          {r.quotes.map((q) => (
            <Card key={q.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-slate-500">{code("TK", q.no)} · {formatDateTime(q.createdAt)}</p>
                  <p className="mt-1 text-2xl font-bold text-navy-900">{formatTL(q.totalPrice)}</p>
                  <p className="text-sm text-slate-500">Birim fiyat {formatTL(q.unitPrice)} × {formatNumber(r.quantity)} {r.unit}</p>
                </div>
                <StatusBadge map={QUOTE_STATUS} value={q.status} />
              </div>
              <div className="mt-4"><DL items={[["Teslimat süresi", `${q.leadTimeDays} gün`], ["Ödeme koşulları", q.paymentTerms], ["Geçerlilik", formatDate(q.validUntil)], ["Açıklama", q.notes]]} /></div>
              {q.buyerCancelReason && <p className="mt-3 text-sm text-red-700">Vazgeçme gerekçesi: {q.buyerCancelReason}</p>}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {q.status === "SENT" && (
                  <>
                    <ActionButton action={acceptQuoteAction} fields={{ id: q.id }} label="Teklifi kabul et" className="btn btn-success" confirm="Bu teklifi kabul etmek istiyor musunuz? Aynı talepteki diğer teklifler reddedilecektir." />
                    <ActionButton action={rejectQuoteAction} fields={{ id: q.id }} label="Reddet" className="btn btn-danger" confirm="Teklifi reddet" reason={{ label: "Gerekçe (tedarikçiye iletilir, opsiyonel)" }} />
                  </>
                )}
                {q.status === "ACCEPTED" && (
                  <>
                    <Link href={`/firma/siparisler/yeni?teklif=${q.id}`} className="btn btn-accent">Siparişe dönüştür</Link>
                    {r.productId && <Link href={`/firma/urunler/${r.productId}`} className="btn btn-outline">Numune talep et</Link>}
                    <ActionButton action={cancelAcceptedQuoteAction} fields={{ id: q.id }} label="Tekliften vazgeç" className="btn btn-ghost text-red-600" confirm="Kabul ettiğiniz tekliften vazgeçmek istediğinize emin misiniz?" reason={{ label: "Vazgeçme gerekçesi", required: true, minLength: 10 }} />
                  </>
                )}
                {q.orders.map((o) => <Link key={o.id} href={`/firma/siparisler/${o.id}`} className="btn btn-outline">Sipariş {code("SP", o.no)}</Link>)}
              </div>
            </Card>
          ))}
        </div>
        <Card title="Talep detayı">
          <DL items={[
            ["Tedarikçi", <Link key="s" className="link" href={`/firma/tedarikciler/${r.supplierId}`}>{r.supplier.name}</Link>],
            ["Ürün", r.product ? <Link key="p" className="link" href={`/firma/urunler/${r.product.id}`}>{r.product.name}</Link> : "Genel talep"],
            ["Miktar", `${formatNumber(r.quantity)} ${r.unit}`],
            ["Hedef fiyat", r.targetPrice ? formatTL(r.targetPrice) : "—"],
            ["Teslimat", r.deliveryRegion],
            ["İhtiyaç tarihi", formatDate(r.neededBy)],
            ["Oluşturulma", formatDateTime(r.createdAt)],
            ["Geçerlilik", formatDate(r.expiresAt)],
          ]} />
          {r.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{r.notes}</p>}
        </Card>
      </div>
    </>
  );
}
