/** Türkçe durum etiketleri ve renk tonları. */
export type Tone = "gray" | "blue" | "orange" | "green" | "red" | "navy" | "yellow";

type LabelMap = Record<string, [string, Tone]>;

export const COMPANY_STATUS: LabelMap = {
  NEW: ["Yeni başvuru", "blue"],
  IN_REVIEW: ["İnceleniyor", "yellow"],
  DOCS_REQUESTED: ["Ek belge bekleniyor", "orange"],
  APPROVED: ["Onaylandı", "green"],
  REJECTED: ["Reddedildi", "red"],
  SUSPENDED: ["Askıya alındı", "red"],
};

export const RISK_LEVEL: LabelMap = {
  NORMAL: ["Normal", "green"],
  ATTENTION: ["Dikkat", "yellow"],
  HIGH: ["Yüksek Risk", "red"],
  UNDER_REVIEW: ["İnceleme Altında", "orange"],
};

export const RFQ_STATUS: LabelMap = {
  PENDING: ["Bekliyor", "yellow"],
  QUOTED: ["Teklif verildi", "blue"],
  ACCEPTED: ["Kabul edildi", "green"],
  REJECTED: ["Reddedildi", "red"],
  EXPIRED: ["Süresi doldu", "gray"],
  CONVERTED: ["Siparişe dönüştürüldü", "navy"],
};

export const QUOTE_STATUS: LabelMap = {
  SENT: ["Yanıt bekliyor", "blue"],
  ACCEPTED: ["Kabul edildi", "green"],
  REJECTED: ["Reddedildi", "red"],
  EXPIRED: ["Süresi doldu", "gray"],
  WITHDRAWN: ["Geri çekildi", "gray"],
  CONVERTED: ["Siparişe dönüştürüldü", "navy"],
};

export const SAMPLE_STATUS: LabelMap = {
  CREATED: ["Talep oluşturuldu", "blue"],
  IN_REVIEW: ["İnceleniyor", "yellow"],
  APPROVED: ["Onaylandı", "green"],
  REJECTED: ["Reddedildi", "red"],
  SHIPPED: ["Gönderildi", "navy"],
  DELIVERED: ["Teslim edildi", "green"],
  FEEDBACK_PENDING: ["Geri bildirim bekleniyor", "orange"],
  COMPLETED: ["Tamamlandı", "gray"],
};

export const ORDER_STATUS: LabelMap = {
  CREATED: ["Oluşturuldu", "blue"],
  PENDING_APPROVAL: ["Onay bekliyor", "yellow"],
  APPROVED: ["Onaylandı", "green"],
  PREPARING: ["Hazırlanıyor", "blue"],
  SHIPPED: ["Kargoya verildi", "navy"],
  DELIVERED: ["Teslim edildi", "green"],
  COMPLETED: ["Tamamlandı", "gray"],
  CANCELLED: ["İptal edildi", "red"],
  DISPUTED: ["Uyuşmazlık", "orange"],
};

export const TENDER_STATUS: LabelMap = {
  OPEN: ["Teklife açık", "green"],
  EVALUATION: ["Değerlendirmede", "yellow"],
  AWARDED: ["Sonuçlandı", "navy"],
  CANCELLED: ["İptal edildi", "red"],
};

export const BID_STATUS: LabelMap = {
  SUBMITTED: ["Teklif verildi", "blue"],
  WON: ["Kazandı", "green"],
  LOST: ["Kazanamadı", "gray"],
  WITHDRAWN: ["Geri çekildi", "gray"],
};

export const SUBSCRIPTION_STATUS: LabelMap = {
  TRIALING: ["Ücretsiz deneme", "blue"],
  PENDING_PAYMENT: ["Ödeme bekliyor", "yellow"],
  ACTIVE: ["Aktif", "green"],
  CANCELLED: ["İptal edildi", "red"],
  EXPIRED: ["Süresi doldu", "gray"],
};

export const TX_TYPE: LabelMap = {
  SETUP_FEE: ["Kurulum ücreti", "navy"],
  SUBSCRIPTION: ["Abonelik", "blue"],
  AD_PAYMENT: ["Reklam ödemesi", "orange"],
  TRANSACTION_FEE: ["İşlem ücreti", "navy"],
  BALANCE_TOPUP: ["Bakiye yükleme", "green"],
  REFUND: ["İade", "yellow"],
  ADJUSTMENT: ["Düzeltme", "gray"],
};

export const TX_STATUS: LabelMap = {
  PENDING: ["Onay bekliyor", "yellow"],
  COMPLETED: ["Tamamlandı", "green"],
  CANCELLED: ["İptal edildi", "red"],
};

export const AD_SLOT_TYPE: LabelMap = {
  CATEGORY_TOP_BANNER: ["Kategori üst banner", "navy"],
  CATEGORY_INLINE: ["Kategori içi yatay alan", "blue"],
  SPONSORED_PRODUCT: ["Sponsorlu ürün", "orange"],
  FEATURED_SUPPLIER: ["Öne çıkan tedarikçi", "green"],
  FEATURED_PRODUCT_LIST: ["Öne çıkarılmış ürün listesi", "yellow"],
};

export const AD_STATUS: LabelMap = {
  PENDING_REVIEW: ["Onay bekliyor", "yellow"],
  APPROVED: ["Onaylandı (başlamadı)", "blue"],
  REJECTED: ["Reddedildi", "red"],
  ACTIVE: ["Yayında", "green"],
  PAUSED: ["Durduruldu", "orange"],
  COMPLETED: ["Tamamlandı", "gray"],
  CANCELLED: ["İptal edildi", "gray"],
};

export const COMPLAINT_STATUS: LabelMap = {
  OPEN: ["Yeni", "blue"],
  IN_REVIEW: ["İnceleniyor", "yellow"],
  VERIFIED: ["Doğrulandı", "red"],
  DISMISSED: ["Asılsız / Kapatıldı", "gray"],
  RESOLVED: ["Çözüldü", "green"],
};

export const APPEAL_STATUS: LabelMap = {
  OPEN: ["Değerlendiriliyor", "yellow"],
  ACCEPTED: ["Kabul edildi", "green"],
  REJECTED: ["Reddedildi", "red"],
};

export const TICKET_STATUS: LabelMap = {
  OPEN: ["Açık", "blue"],
  IN_PROGRESS: ["İşlemde", "yellow"],
  ANSWERED: ["Yanıtlandı", "green"],
  CLOSED: ["Kapatıldı", "gray"],
};

export const PRODUCT_STATUS: LabelMap = {
  ACTIVE: ["Yayında", "green"],
  PASSIVE: ["Pasif", "gray"],
  REMOVED: ["Admin tarafından kaldırıldı", "red"],
};

export const COMPANY_TYPE: LabelMap = {
  BUYER: ["Alıcı", "blue"],
  SUPPLIER: ["Tedarikçi", "orange"],
};

export const PACKAGE_TIER: LabelMap = {
  STANDARD: ["Standart", "gray"],
  PREMIUM: ["Premium", "orange"],
};

export const BILLING_CYCLE: Record<string, string> = { MONTHLY: "Aylık", YEARLY: "Yıllık" };

export const options = (m: LabelMap) => Object.entries(m).map(([value, [label]]) => ({ value, label }));
export const labelOf = (m: LabelMap, k: string) => m[k]?.[0] ?? k;
