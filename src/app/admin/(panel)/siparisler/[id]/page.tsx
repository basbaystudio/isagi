import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge, Timeline } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { ORDER_STATUS, labelOf } from "@/lib/labels";
import { hasAdminPermission } from "@/lib/permissions";
import { adminOrderResolveAction } from "@/server/trade-actions";

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireAdminPage("trade.view");
  const { id } = await params;
  const o = await db.order.findUnique({ where: { id }, include: { buyer: true, supplier: true, events: { orderBy: { createdAt: "asc" } }, review: true } });
  if (!o) notFound();
  const canManage = hasAdminPermission(u, "trade.manage");
  return (
    <>
      <PageHeader title={`Sipariş ${code("SP", o.no)}`} description={<StatusBadge map={ORDER_STATUS} value={o.status} />} back={{ href: "/admin/siparisler", label: "Siparişler" }} />
      {o.status === "DISPUTED" && <div className="mb-4"><Notice tone="warn" title="Uyuşmazlık">Tarafların açıklamalarını sipariş geçmişinden inceleyin. Karar gerekçeli olarak kayda alınır ve iki tarafa bildirilir.</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Sipariş">
            <DL items={[["Ürün", o.productName], ["Miktar", `${formatNumber(o.quantity)} ${o.unit}`], ["Birim fiyat", formatTL(o.unitPrice)], ["Toplam", formatTL(o.totalAmount)], ["Alıcı", <Link key="b" className="link" href={`/admin/firmalar/${o.buyerId}`}>{o.buyer.name}</Link>], ["Tedarikçi", <Link key="s" className="link" href={`/admin/firmalar/${o.supplierId}`}>{o.supplier.name}</Link>], ["Teslimat adresi", o.deliveryAddress], ["Tahmini teslimat", formatDate(o.estimatedDelivery)], ["Ödeme koşulları", o.paymentTerms], ["Kargo", o.trackingInfo], ["İptal gerekçesi", o.cancelReason], ["Değerlendirme", o.review ? `${o.review.rating}/5 – ${o.review.comment ?? ""}` : "—"]]} />
          </Card>
          {canManage && !["COMPLETED", "CANCELLED"].includes(o.status) && (
            <Card title="ISAGI müdahalesi">
              <div className="flex flex-wrap gap-2">
                <ActionButton action={adminOrderResolveAction} fields={{ id: o.id, to: "COMPLETED" }} label="Tamamlandı olarak kapat" className="btn btn-success" confirm="Sipariş tamamlandı olarak kapatılsın mı?" reason={{ label: "Karar gerekçesi (iki tarafa iletilir)", required: true }} />
                <ActionButton action={adminOrderResolveAction} fields={{ id: o.id, to: "CANCELLED" }} label="İptal et" className="btn btn-danger" confirm="Sipariş iptal edilsin mi?" reason={{ label: "Karar gerekçesi (iki tarafa iletilir)", required: true }} />
                {o.status === "DISPUTED" && <ActionButton action={adminOrderResolveAction} fields={{ id: o.id, to: "APPROVED" }} label="Sürece geri al (Onaylandı)" className="btn btn-outline" confirm="Sipariş onaylandı durumuna geri alınsın mı?" reason={{ label: "Açıklama", required: true }} />}
              </div>
            </Card>
          )}
        </div>
        <Card title="Geçmiş"><Timeline items={o.events.map((e) => ({ title: labelOf(ORDER_STATUS, e.status), meta: `${formatDateTime(e.createdAt)} · ${e.actorName ?? ""}`, body: e.note }))} /></Card>
      </div>
    </>
  );
}
