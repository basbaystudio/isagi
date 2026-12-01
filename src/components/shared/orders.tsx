import Link from "next/link";
import { notFound } from "next/navigation";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { Card, DL, EmptyState, Notice, PageHeader, Pagination, Stars, StatusBadge, Table, Timeline } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { ORDER_STATUS, labelOf, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { orderTransitionAction, reviewOrderAction } from "@/server/trade-actions";

type Side = "buyer" | "supplier";
const base = (s: Side) => (s === "buyer" ? "/firma" : "/toptanci");

export async function OrderList({ side, companyId, sp }: { side: Side; companyId: string; sp: SP }) {
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "totalAmount", teslim: "estimatedDelivery" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), ORDER_STATUS);
  const other = side === "buyer" ? "supplier" : "buyer";
  const where: Prisma.OrderWhereInput = {
    ...(side === "buyer" ? { buyerId: companyId } : { supplierId: companyId }),
    ...(status ? { status } : {}),
    ...(lp.q ? { OR: [{ productName: ilike(lp.q) }, { [other]: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total, sum] = await Promise.all([
    db.order.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { buyer: { select: { name: true } }, supplier: { select: { name: true } } } }),
    db.order.count({ where }),
    db.order.aggregate({ where: { ...where, status: { notIn: ["CANCELLED"] } }, _sum: { totalAmount: true } }),
  ]);
  return (
    <>
      <PageHeader title={side === "buyer" ? "Siparişlerim" : "Siparişler"} description={`Filtreye uyan siparişlerin toplam tutarı (iptaller hariç): ${formatTL(sum._sum.totalAmount)}. Ödemeler taraflar arasında platform dışında yapılır.`} />
      <ListToolbar placeholder={`Ürün veya ${side === "buyer" ? "tedarikçi" : "alıcı"} ara…`} filters={[{ name: "durum", label: "Durum", options: options(ORDER_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Ürün" }, { label: side === "buyer" ? "Tedarikçi" : "Alıcı" }, { label: "Miktar" }, { label: "Tutar", sort: "tutar", className: "text-right" }, { label: "Tahmini teslim", sort: "teslim" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }]}
        empty={<EmptyState title="Sipariş bulunamadı" description={side === "buyer" ? "Kabul ettiğiniz bir teklifi veya kazanan ihale teklifini siparişe dönüştürebilirsiniz." : "Alıcılar tekliflerinizi siparişe dönüştürdüğünde burada görünür."} />}
      >
        {rows.map((o) => (
          <tr key={o.id}>
            <td className="font-mono text-xs"><Link className="link" href={`${base(side)}/siparisler/${o.id}`}>{code("SP", o.no)}</Link></td>
            <td className="max-w-[16rem]"><Link className="link" href={`${base(side)}/siparisler/${o.id}`}>{o.productName}</Link></td>
            <td>{side === "buyer" ? o.supplier.name : o.buyer.name}</td>
            <td className="whitespace-nowrap">{formatNumber(o.quantity)} {o.unit}</td>
            <td className="whitespace-nowrap text-right font-semibold">{formatTL(o.totalAmount)}</td>
            <td className="whitespace-nowrap">{formatDate(o.estimatedDelivery)}</td>
            <td><StatusBadge map={ORDER_STATUS} value={o.status} /></td>
            <td className="whitespace-nowrap">{formatDate(o.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}

type Btn = { to: OrderStatus; label: string; cls: string; reason?: { label: string; required?: boolean; minLength?: number }; confirm?: string };
const BUTTONS: Record<Side, Partial<Record<OrderStatus, Btn[]>>> = {
  supplier: {
    PENDING_APPROVAL: [
      { to: "APPROVED", label: "Siparişi onayla", cls: "btn btn-success", confirm: "Siparişi onaylıyor musunuz?" },
      { to: "CANCELLED", label: "Reddet", cls: "btn btn-danger", reason: { label: "Ret gerekçesi", required: true, minLength: 10 } },
    ],
    APPROVED: [{ to: "PREPARING", label: "Hazırlanıyor", cls: "btn btn-primary" }],
    PREPARING: [{ to: "SHIPPED", label: "Kargoya verildi", cls: "btn btn-primary", reason: { label: "Kargo firması ve takip numarası", required: true } }],
    SHIPPED: [{ to: "DELIVERED", label: "Teslim edildi", cls: "btn btn-success", confirm: "Sipariş teslim edildi olarak işaretlensin mi?" }],
  },
  buyer: {
    PENDING_APPROVAL: [{ to: "CANCELLED", label: "Siparişi iptal et", cls: "btn btn-danger", reason: { label: "İptal gerekçesi", required: true, minLength: 10 } }],
    APPROVED: [{ to: "CANCELLED", label: "Siparişi iptal et", cls: "btn btn-danger", reason: { label: "İptal gerekçesi", required: true, minLength: 10 } }],
    SHIPPED: [{ to: "COMPLETED", label: "Teslim aldım, tamamla", cls: "btn btn-success", confirm: "Siparişi teslim aldığınızı onaylıyor musunuz?" }],
    DELIVERED: [{ to: "COMPLETED", label: "Teslim aldım, tamamla", cls: "btn btn-success", confirm: "Siparişi teslim aldığınızı onaylıyor musunuz?" }],
  },
};
const DISPUTABLE: OrderStatus[] = ["APPROVED", "PREPARING", "SHIPPED", "DELIVERED"];

export async function OrderDetail({ side, companyId, id, canManage }: { side: Side; companyId: string; id: string; canManage: boolean }) {
  const o = await db.order.findFirst({
    where: { id, ...(side === "buyer" ? { buyerId: companyId } : { supplierId: companyId }) },
    include: { buyer: true, supplier: true, quote: { include: { request: true } }, tenderBid: { include: { tender: true } }, events: { orderBy: { createdAt: "asc" } }, review: true },
  });
  if (!o) notFound();
  const btns = BUTTONS[side][o.status] ?? [];
  const canDispute = DISPUTABLE.includes(o.status);
  return (
    <>
      <PageHeader title={`Sipariş ${code("SP", o.no)}`} description={<><StatusBadge map={ORDER_STATUS} value={o.status} /> · {formatDateTime(o.createdAt)}</>} back={{ href: `${base(side)}/siparisler`, label: "Siparişler" }} />
      {o.status === "DISPUTED" && <div className="mb-4"><Notice tone="warn" title="Uyuşmazlık bildirildi">ISAGI ekibi konuyu inceliyor. Taraflar mesajlaşma üzerinden de iletişim kurabilir.</Notice></div>}
      {o.status === "CANCELLED" && o.cancelReason && <div className="mb-4"><Notice tone="error">İptal gerekçesi ({o.cancelledBy === "BUYER" ? "alıcı" : o.cancelledBy === "SUPPLIER" ? "tedarikçi" : "ISAGI"}): {o.cancelReason}</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Sipariş bilgileri">
            <DL items={[
              ["Ürün", o.productName],
              ["Miktar", `${formatNumber(o.quantity)} ${o.unit}`],
              ["Birim fiyat", formatTL(o.unitPrice)],
              ["Toplam tutar", <b key="t" className="text-lg text-navy-900">{formatTL(o.totalAmount)}</b>],
              ["Teslimat adresi", o.deliveryAddress],
              ["Tahmini teslimat", formatDate(o.estimatedDelivery)],
              ["Ödeme koşulları", o.paymentTerms],
              ["Kargo / takip", o.trackingInfo],
              ["Kaynak", o.quote ? `Teklif ${code("TK", o.quote.no)} (${o.quote.request.title})` : o.tenderBid ? `İhale ${code("IH", o.tenderBid.tender.no)}` : "—"],
              ["Açıklama", o.notes],
            ]} />
            <p className="mt-4 text-xs text-slate-500">ISAGI bu sürümde ödeme kuruluşu olarak çalışmaz; ödeme taraflar arasında platform dışında yapılır. Platform süreci kayıt ve koordinasyon amacıyla yönetir.</p>
          </Card>
          {canManage && (btns.length > 0 || DISPUTABLE.includes(o.status)) && (
            <Card title="İşlemler">
              <div className="flex flex-wrap gap-2">
                {btns.map((b) => <ActionButton key={b.to} action={orderTransitionAction} fields={{ id: o.id, to: b.to }} label={b.label} className={b.cls} confirm={b.confirm ?? (b.reason ? b.label : undefined)} reason={b.reason} />)}
                {canDispute && <ActionButton action={orderTransitionAction} fields={{ id: o.id, to: "DISPUTED" }} label="Uyuşmazlık bildir" className="btn btn-outline" confirm="ISAGI'ye uyuşmazlık bildirimi" reason={{ label: "Sorunu açıklayın", required: true, minLength: 10 }} />}
              </div>
            </Card>
          )}
          {side === "buyer" && o.status === "COMPLETED" && (
            <Card title="Tedarikçiyi değerlendirin">
              {o.review ? (
                <div><Stars value={o.review.rating} /><p className="mt-1 text-sm text-slate-700">{o.review.comment}</p></div>
              ) : canManage ? (
                <ActionForm action={reviewOrderAction} schema="review" className="space-y-3">
                  <input type="hidden" name="id" value={o.id} />
                  <Select name="rating" label="Puan" required defaultValue="5" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: "★".repeat(n) + ` (${n})` }))} />
                  <Textarea name="comment" label="Yorum (opsiyonel)" rows={3} />
                  <SubmitButton>Değerlendirmeyi gönder</SubmitButton>
                </ActionForm>
              ) : null}
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card title={side === "buyer" ? "Tedarikçi" : "Alıcı"}>
            <p className="font-semibold text-navy-900">{side === "buyer" ? o.supplier.name : o.buyer.name}</p>
            <p className="text-sm text-slate-500">{side === "buyer" ? o.supplier.city : o.buyer.city}</p>
            <Link href={`${base(side)}/mesajlar`} className="btn btn-outline btn-sm mt-3">Mesajlar</Link>
          </Card>
          <Card title="Sipariş geçmişi">
            <Timeline items={o.events.map((e) => ({ title: labelOf(ORDER_STATUS, e.status), meta: `${formatDateTime(e.createdAt)}${e.actorName ? ` · ${e.actorName}` : ""}`, body: e.note }))} />
          </Card>
        </div>
      </div>
    </>
  );
}
