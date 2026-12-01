import type { Role } from "@prisma/client";

/**
 * Yetki tanımları. Sunucu tarafında her sayfa ve işlemde kontrol edilir;
 * menüde gizlemek tek başına güvenlik değildir.
 */

export const ADMIN_PERMISSIONS = {
  "companies.view": "Firma ve tedarikçileri görüntüleme",
  "companies.manage": "Firma başvurularını onaylama / reddetme / askıya alma",
  "users.manage": "Kullanıcı hesaplarını yönetme",
  "products.manage": "Ürünleri yayından kaldırma / geri alma",
  "categories.manage": "Kategori yönetimi",
  "trade.view": "Teklif, numune, sipariş ve ihaleleri görüntüleme",
  "trade.manage": "Sipariş uyuşmazlıkları ve ihale müdahaleleri",
  "complaints.manage": "Mesaj ve şikâyet yönetimi",
  "risk.view": "Risk kayıtlarını görüntüleme",
  "risk.manage": "Risk seviyesi değiştirme ve itiraz değerlendirme",
  "packages.manage": "Üyelik paketleri ve ek hizmet fiyatları",
  "finance.view": "Abonelik, bakiye ve finansal raporları görüntüleme",
  "finance.manage": "Ödeme onaylama, bakiye düzeltme",
  "ads.manage": "Reklam alanları, fiyatları ve onayları",
  "reports.view": "Platform raporları",
  "settings.manage": "Sistem ayarları",
  "audit.view": "İşlem kayıtları (audit log)",
  "support.manage": "Destek talepleri",
} as const;
export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;

export const BUYER_STAFF_PERMISSIONS = {
  rfq: "Teklif talepleri ve gelen teklifler",
  samples: "Numune talepleri",
  orders: "Siparişler",
  tenders: "İhalelere katılım (teklif verme)",
  messages: "Mesajlar",
  finance: "Bakiye işlemleri",
} as const;

export const SUPPLIER_STAFF_PERMISSIONS = {
  products: "Ürün yönetimi",
  quotes: "Teklif talepleri ve teklif verme",
  tenders: "İhale açma ve yönetimi",
  samples: "Numune talepleri",
  orders: "Siparişler",
  messages: "Mesajlar",
  ads: "Reklam yönetimi",
  finance: "Bakiye işlemleri",
} as const;

export type CompanyPermission =
  | keyof typeof BUYER_STAFF_PERMISSIONS
  | keyof typeof SUPPLIER_STAFF_PERMISSIONS
  | "owner"; // yalnızca firma sahibi: firma bilgileri, personel, abonelik, risk itirazı

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Süper Admin",
  ADMIN_STAFF: "Admin Personeli",
  BUYER_OWNER: "Alıcı Firma Sahibi",
  BUYER_STAFF: "Alıcı Firma Personeli",
  SUPPLIER_OWNER: "Tedarikçi Firma Sahibi",
  SUPPLIER_STAFF: "Tedarikçi Firma Personeli",
};

export const isAdminRole = (r: Role) => r === "SUPER_ADMIN" || r === "ADMIN_STAFF";
export const isBuyerRole = (r: Role) => r === "BUYER_OWNER" || r === "BUYER_STAFF";
export const isSupplierRole = (r: Role) => r === "SUPPLIER_OWNER" || r === "SUPPLIER_STAFF";
export const isOwnerRole = (r: Role) => r === "BUYER_OWNER" || r === "SUPPLIER_OWNER";

export function hasAdminPermission(user: { role: Role; permissions: string[] }, p: AdminPermission) {
  if (user.role === "SUPER_ADMIN") return true;
  if (user.role !== "ADMIN_STAFF") return false;
  return user.permissions.includes(p);
}

export function hasCompanyPermission(user: { role: Role; permissions: string[] }, p: CompanyPermission) {
  if (isOwnerRole(user.role)) return true;
  if (p === "owner") return false;
  if (user.role === "BUYER_STAFF" || user.role === "SUPPLIER_STAFF") return user.permissions.includes(p);
  return false;
}

export function homePathForRole(role: Role) {
  if (isAdminRole(role)) return "/admin";
  if (isBuyerRole(role)) return "/firma";
  return "/toptanci";
}
