import { z } from "zod";

/**
 * FormData -> düz nesne. "anahtar[]" biçimindeki alanlar dizi olarak toplanır.
 * Hem istemci hem sunucu tarafında aynı şemalarla doğrulama yapmak için kullanılır.
 */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (v instanceof File) continue;
    if (k.endsWith("[]")) {
      const key = k.slice(0, -2);
      ((out[key] as string[]) ??= []).push(String(v));
    } else out[k] = v;
  }
  return out;
}

export function zodFieldErrors(err: z.ZodError) {
  const fe: Record<string, string> = {};
  for (const issue of err.issues) {
    const k = issue.path.join(".") || "_";
    if (!fe[k]) fe[k] = issue.message;
  }
  return fe;
}

// ───────── Ortak alan tipleri (Türkçe mesajlarla) ─────────

const req = (label: string, min = 1, max = 200) =>
  z
    .string({ required_error: `${label} zorunludur.` })
    .trim()
    .min(min, min <= 1 ? `${label} zorunludur.` : `${label} en az ${min} karakter olmalıdır.`)
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

const opt = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max, `En fazla ${max} karakter girilebilir.`)
    .optional()
    .transform((v) => (v ? v : undefined));

const int = (label: string, min = 0, max = 1_000_000_000) =>
  z.coerce
    .number({ invalid_type_error: `${label} sayı olmalıdır.` })
    .int(`${label} tam sayı olmalıdır.`)
    .min(min, `${label} en az ${min} olmalıdır.`)
    .max(max, `${label} en fazla ${max} olabilir.`);

const money = (label: string, min = 0.01) =>
  z.coerce
    .number({ invalid_type_error: `${label} geçerli bir tutar olmalıdır.` })
    .min(min, `${label} en az ${min} TL olmalıdır.`)
    .max(999_999_999, `${label} çok yüksek.`);

const optMoney = z
  .union([z.literal(""), z.coerce.number().min(0, "Tutar negatif olamaz.")])
  .optional()
  .transform((v) => (v === "" || v === undefined ? undefined : Number(v)));

const date = (label: string) =>
  z
    .string({ required_error: `${label} zorunludur.` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} geçerli bir tarih olmalıdır.`)
    .transform((v) => new Date(`${v}T12:00:00+03:00`));

const optDate = z
  .string()
  .optional()
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00+03:00`) : undefined));

const email = z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi girin.").max(120);
const password = z
  .string()
  .min(10, "Şifre en az 10 karakter olmalıdır.")
  .max(100)
  .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Şifre en az bir harf içermelidir.")
  .regex(/\d/, "Şifre en az bir rakam içermelidir.");
const phone = z
  .string()
  .trim()
  .regex(/^[0-9+()\s-]{10,20}$/, "Geçerli bir telefon numarası girin.");
const taxNumber = z
  .string()
  .trim()
  .regex(/^\d{10,11}$/, "Vergi / TC kimlik numarası 10 veya 11 haneli olmalıdır.");
const strArr = z.array(z.string().trim().min(1)).optional().default([]);
const looseArr = z.array(z.string()).optional().default([]);
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("1"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true" || v === "1");

// ───────── Şemalar ─────────

export const schemas = {
  login: z.object({ email, password: z.string().min(1, "Şifre zorunludur.") }),

  register: z
    .object({
      type: z.enum(["BUYER", "SUPPLIER"], { errorMap: () => ({ message: "Firma türü seçin." }) }),
      companyName: req("Firma unvanı", 3, 150),
      taxNumber,
      taxOffice: req("Vergi dairesi", 2, 80),
      city: req("İl", 2, 40),
      sectors: z.array(z.string()).min(1, "En az bir faaliyet alanı seçin."),
      name: req("Ad soyad", 3, 80),
      email,
      phone,
      password,
      passwordConfirm: z.string(),
      packageId: req("Üyelik paketi"),
      billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
      kvkk: z.literal("on", { errorMap: () => ({ message: "Kullanım koşullarını ve KVKK metnini onaylamalısınız." }) }),
    })
    .refine((v) => v.password === v.passwordConfirm, { path: ["passwordConfirm"], message: "Şifreler eşleşmiyor." }),

  product: z.object({
    name: req("Ürün adı", 3, 150),
    categoryId: req("Alt kategori"),
    description: req("Ürün açıklaması", 20, 5000),
    stock: int("Stok miktarı", 0),
    unit: req("Birim", 1, 20),
    moq: int("Minimum sipariş miktarı", 1),
    regions: z.array(z.string()).min(1, "En az bir teslimat bölgesi seçin."),
    specKey: looseArr,
    specValue: looseArr,
    varName: looseArr,
    varOptions: looseArr,
    tierQty: z.array(z.string()).optional().default([]),
    tierPrice: z.array(z.string()).optional().default([]),
    status: z.enum(["ACTIVE", "PASSIVE"]).optional().default("ACTIVE"),
  }),

  rfq: z.object({
    supplierId: req("Tedarikçi"),
    productId: opt(50),
    title: req("Talep başlığı", 5, 150),
    quantity: int("Miktar", 1),
    unit: req("Birim", 1, 20),
    targetPrice: optMoney,
    deliveryRegion: req("Teslimat bölgesi", 2, 80),
    neededBy: optDate,
    notes: opt(2000),
  }),

  quote: z.object({
    requestId: req("Talep"),
    unitPrice: money("Birim fiyat"),
    leadTimeDays: int("Teslimat süresi", 1, 365),
    paymentTerms: req("Ödeme koşulları", 3, 300),
    validUntil: date("Geçerlilik tarihi"),
    notes: opt(2000),
  }),

  sample: z.object({
    productId: req("Ürün"),
    quantity: int("Numune miktarı", 1, 10000),
    address: req("Teslimat adresi", 10, 500),
    notes: opt(1000),
  }),

  order: z.object({
    quantity: int("Miktar", 1),
    deliveryAddress: req("Teslimat adresi", 10, 500),
    estimatedDelivery: optDate,
    paymentTerms: req("Ödeme koşulları", 3, 300),
    notes: opt(2000),
  }),

  tender: z.object({
    title: req("İhale başlığı", 5, 150),
    categoryId: req("Kategori"),
    description: req("Açıklama", 20, 5000),
    specs: opt(5000),
    quantity: int("Miktar", 1),
    unit: req("Birim", 1, 20),
    deliveryRegion: req("Teslimat / sevk bölgesi", 2, 80),
    startPrice: optMoney,
    deadline: date("Son katılım tarihi"),
    estimatedDelivery: optDate,
    paymentTerms: req("Ödeme koşulları", 3, 300),
    specialTerms: opt(3000),
  }),

  bid: z.object({
    tenderId: req("İhale"),
    unitPrice: money("Birim alım fiyatı"),
    quantity: int("Alınmak istenen miktar", 1),
    leadTimeDays: z
      .union([z.literal(""), z.coerce.number().int().min(1, "En az 1 gün olmalıdır.").max(365)])
      .optional()
      .transform((v) => (v === "" || v === undefined ? undefined : Number(v))),
    paymentTerms: opt(300),
    productSpecs: opt(3000),
    notes: opt(2000),
  }),

  message: z.object({ body: req("Mesaj", 1, 4000) }),
  newConversation: z.object({ supplierId: req("Tedarikçi"), subject: req("Konu", 3, 150), body: req("Mesaj", 1, 4000) }),

  companyProfile: z.object({
    name: req("Firma unvanı", 3, 150),
    taxOffice: req("Vergi dairesi", 2, 80),
    description: opt(3000),
    city: req("İl", 2, 40),
    address: opt(500),
    phone: z.union([phone, z.literal("")]).optional(),
    email: z.union([email, z.literal("")]).optional(),
    website: z.union([z.string().trim().url("Geçerli bir web adresi girin (https://...)."), z.literal("")]).optional(),
    foundedYear: z
      .union([z.literal(""), z.coerce.number().int().min(1850, "Geçerli bir yıl girin.").max(2100)])
      .optional(),
    employeeCount: opt(30),
    sectors: z.array(z.string()).min(1, "En az bir faaliyet alanı seçin."),
    serviceRegions: strArr,
  }),

  staff: z.object({
    name: req("Ad soyad", 3, 80),
    email,
    title: opt(80),
    permissions: strArr,
  }),

  changePassword: z
    .object({ current: z.string().min(1, "Mevcut şifre zorunludur."), password, passwordConfirm: z.string() })
    .refine((v) => v.password === v.passwordConfirm, { path: ["passwordConfirm"], message: "Şifreler eşleşmiyor." }),

  ticket: z.object({
    subject: req("Konu", 5, 150),
    category: req("Kategori", 2, 50),
    priority: z.enum(["LOW", "NORMAL", "HIGH"]).default("NORMAL"),
    body: req("Açıklama", 10, 4000),
  }),

  complaint: z.object({
    targetCompanyId: req("Şikâyet edilen firma"),
    subject: req("Konu", 5, 150),
    description: req("Açıklama", 20, 4000),
    relatedRef: opt(100),
  }),

  topup: z.object({
    amount: money("Tutar", 100),
    reference: req("Havale/EFT açıklama veya dekont no", 3, 100),
  }),

  adApplication: z.object({
    slotId: req("Reklam alanı"),
    productId: opt(50),
    title: req("Kampanya adı", 3, 100),
    headline: opt(140),
    startDate: date("Başlangıç tarihi"),
    endDate: date("Bitiş tarihi"),
  }),

  appeal: z.object({ riskEventId: req("Risk kaydı"), message: req("İtiraz metni", 30, 3000) }),

  review: z.object({ rating: int("Puan", 1, 5), comment: opt(1000) }),

  sampleFeedback: z.object({ feedbackRating: int("Puan", 1, 5), feedback: req("Geri bildirim", 5, 2000) }),

  // ───── Admin ─────
  adminStaff: z.object({ name: req("Ad soyad", 3, 80), email, title: opt(80), permissions: strArr }),

  category: z.object({
    name: req("Kategori adı", 2, 80),
    parentId: opt(50),
    description: opt(500),
    sortOrder: int("Sıra", 0, 9999).default(0),
    isActive: checkbox,
  }),

  package: z.object({
    name: req("Paket adı", 2, 80),
    description: opt(500),
    audience: z.enum(["BUYER", "SUPPLIER", "BOTH"]),
    tier: z.enum(["STANDARD", "PREMIUM"]).default("STANDARD"),
    setupFee: money("Kurulum ücreti", 0),
    monthlyFee: money("Aylık abonelik ücreti", 0),
    yearlyFee: money("Yıllık abonelik ücreti", 0),
    trialDays: int("Ücretsiz deneme süresi", 0, 365),
    tenderCreateFee: money("İhale oluşturma ücreti", 0),
    tenderBidFee: money("İhaleye teklif ücreti", 0),
    rfqCreateFee: money("Teklif talebi ücreti", 0),
    quoteFee: money("Teklif verme ücreti", 0),
    orderCreateFee: money("Sipariş oluşturma ücreti", 0),
    features: z.string().optional().default(""),
    maxProducts: int("Ürün limiti", 0, 100000),
    maxStaff: int("Personel limiti", 0, 1000),
    maxRfqPerMonth: int("Aylık teklif talebi limiti", 0, 100000),
    maxActiveTenders: int("Aktif ihale limiti", 0, 1000),
    sortOrder: int("Sıra", 0, 999).default(0),
    isActive: checkbox,
    isFeatured: checkbox,
  }),

  addon: z.object({
    name: req("Hizmet adı", 2, 100),
    description: opt(500),
    price: money("Fiyat", 0),
    unit: req("Birim", 2, 40),
    isActive: checkbox,
  }),

  adSlot: z.object({
    name: req("Alan adı", 3, 100),
    type: z.enum(["CATEGORY_TOP_BANNER", "CATEGORY_INLINE", "SPONSORED_PRODUCT", "FEATURED_SUPPLIER", "FEATURED_PRODUCT_LIST"]),
    categoryId: req("Kategori"),
    pricePerDay: money("Günlük fiyat", 0),
    minDays: int("Minimum gün", 1, 365),
    maxDays: int("Maksimum gün", 1, 365),
    capacity: int("Kapasite", 1, 50),
    description: opt(500),
    isActive: checkbox,
  }),

  adBlock: z.object({ slotId: req("Alan"), startDate: date("Başlangıç"), endDate: date("Bitiş"), reason: opt(200) }),

  riskChange: z.object({
    companyId: req("Firma"),
    newLevel: z.enum(["NORMAL", "ATTENTION", "HIGH", "UNDER_REVIEW"]),
    reason: req("Gerekçe", 20, 3000),
    evidence: opt(3000),
    signals: strArr,
  }),

  adjustment: z.object({
    companyId: req("Firma"),
    type: z.enum(["ADJUSTMENT", "REFUND"]),
    amount: z.coerce.number({ invalid_type_error: "Tutar sayı olmalıdır." }).refine((v) => v !== 0, "Tutar 0 olamaz."),
    description: req("Açıklama", 5, 300),
  }),

  settings: z.object({
    platformName: req("Platform adı", 2, 60),
    supportEmail: email,
    supportPhone: req("Destek telefonu", 5, 30),
    rfqExpiryDays: int("Teklif talebi geçerlilik süresi", 1, 90),
    registrationOpen: checkbox,
    announcement: opt(300),
  }),
};

export type SchemaName = keyof typeof schemas;
