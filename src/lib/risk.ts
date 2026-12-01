import "server-only";
import { db } from "./db";

export type Signal = { key: string; label: string; value: number; threshold: number; triggered: boolean; note: string };

/**
 * Risk sinyalleri — yalnızca TEKRARLANAN davranışları ve doğrulanmış şikâyetleri dikkate alır.
 * Sinyaller otomatik olarak risk seviyesini değiştirmez; yetkili personel kanıtları değerlendirip
 * gerekçeli karar verir. Tek başına bir numune talebinin siparişe dönmemesi kötü niyet göstergesi değildir.
 */
export async function riskSignals(companyId: string, type: "BUYER" | "SUPPLIER"): Promise<Signal[]> {
  const since = new Date(Date.now() - 180 * 864e5);
  const verified = await db.complaint.count({ where: { targetCompanyId: companyId, status: "VERIFIED" } });
  const open = await db.complaint.count({ where: { targetCompanyId: companyId, status: { in: ["OPEN", "IN_REVIEW"] } } });
  const s = (key: string, label: string, value: number, threshold: number, note: string): Signal => ({ key, label, value, threshold, triggered: value >= threshold, note });
  if (type === "BUYER") {
    const [samples, orders, unanswered, cancelledAccepted, cancelledOrders] = await Promise.all([
      db.sampleRequest.count({ where: { buyerId: companyId, createdAt: { gte: since }, status: { in: ["DELIVERED", "FEEDBACK_PENDING", "COMPLETED"] } } }),
      db.order.count({ where: { buyerId: companyId, createdAt: { gte: since } } }),
      db.quote.count({ where: { request: { buyerId: companyId }, status: "EXPIRED", createdAt: { gte: since } } }),
      db.quote.count({ where: { request: { buyerId: companyId }, buyerCancelledAt: { gte: since } } }),
      db.order.count({ where: { buyerId: companyId, cancelledBy: "BUYER", createdAt: { gte: since } } }),
    ]);
    return [
      s("samples_no_order", "Sipariş olmadan tekrarlanan numune talepleri", orders === 0 ? samples : 0, 4, `${samples} teslim alınmış numune, ${orders} sipariş (son 180 gün). Sektöre göre değerlendirilmelidir.`),
      s("unanswered_quotes", "Yanıtsız bırakılan teklifler", unanswered, 3, "Gelen teklifler geçerlilik süresi içinde yanıtlanmadı."),
      s("cancel_after_accept", "Kabul edilen tekliflerden vazgeçme", cancelledAccepted, 2, "Kabul edilen tekliflerden sonradan vazgeçildi."),
      s("buyer_cancel_orders", "Alıcı tarafından iptal edilen siparişler", cancelledOrders, 2, "Onay sürecindeki siparişler alıcı tarafından iptal edildi."),
      s("verified_complaints", "Doğrulanmış şikâyetler", verified, 1, `${open} şikâyet de incelemede.`),
    ];
  }
  const [expired, cancelled, disputes, removed] = await Promise.all([
    db.quoteRequest.count({ where: { supplierId: companyId, status: "EXPIRED", quotes: { none: {} }, createdAt: { gte: since } } }),
    db.order.count({ where: { supplierId: companyId, cancelledBy: "SUPPLIER", createdAt: { gte: since } } }),
    db.order.count({ where: { supplierId: companyId, status: "DISPUTED" } }),
    db.product.count({ where: { supplierId: companyId, status: "REMOVED" } }),
  ]);
  return [
    s("unanswered_rfqs", "Yanıtsız bırakılan teklif talepleri", expired, 3, "Teklif talepleri süresi dolana kadar yanıtlanmadı."),
    s("supplier_cancel_orders", "Tedarikçi tarafından iptal edilen siparişler", cancelled, 2, "Stok/kapasite beyanı ile uyumsuzluk göstergesi olabilir."),
    s("disputes", "Açık uyuşmazlıklar", disputes, 1, "Siparişlerde uyuşmazlık bildirildi."),
    s("removed_products", "Yayından kaldırılan ürünler", removed, 2, "Kurallara aykırı / gerçek dışı ürün bildirimleri."),
    s("verified_complaints", "Doğrulanmış şikâyetler", verified, 1, `${open} şikâyet de incelemede.`),
  ];
}
