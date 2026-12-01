/**
 * ISAGI demo verisi.
 * - Tüm firma ve ürünler "isDemo" olarak işaretlenir ve adlarında gerçek kuruluşlarla karışmaması için "(Demo)" ifadesi bulunur.
 * - Şifreler kaynak kodda tutulmaz: SUPER_ADMIN_PASSWORD / DEMO_PASSWORD ortam değişkenlerinden alınır,
 *   verilmezse rastgele üretilir ve yalnızca .demo-credentials.txt (git'e dahil edilmez) dosyasına yazılır.
 * Çalıştırma: npm run db:seed   (veritabanındaki TÜM veriyi siler)
 */
import { PrismaClient, type AdSlotType, type OrderStatus, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";

const db = new PrismaClient();

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW !== "1") {
  console.error("Üretim ortamında seed çalıştırmak için SEED_ALLOW=1 ayarlayın (tüm veriler silinir).");
  process.exit(1);
}

const genPw = () => `Isg-${crypto.randomBytes(9).toString("base64url")}7`;
const SUPER_EMAIL = (process.env.SUPER_ADMIN_EMAIL || "owner@isagi.local").toLowerCase();
const SUPER_PW = process.env.SUPER_ADMIN_PASSWORD || genPw();
const DEMO_PW = process.env.DEMO_PASSWORD || genPw();
process.env.DEMO_PASSWORD = DEMO_PW; // demo-extra.ts aynı şifreyi kullanır

// Deterministik rastgelelik (tekrar çalıştırmalarda benzer veri)
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => Math.floor(rnd() * (b - a + 1)) + a;
const daysAgo = (d: number, h = 10) => new Date(Date.now() - d * 864e5 + (h - 12) * 3600e3);
const daysAhead = (d: number) => new Date(Date.now() + d * 864e5);
const slug = (s: string) =>
  s.toLowerCase().replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const CATEGORIES: [string, string[]][] = [
  ["Gıda", ["Kuru Gıda", "Unlu Mamuller", "İçecek", "Süt Ürünleri", "Konserve"]],
  ["Ambalaj", ["Karton Kutu", "Plastik Ambalaj", "Etiket", "Streç Film"]],
  ["Tekstil", ["Kumaş", "İş Kıyafetleri", "Ev Tekstili", "İplik"]],
  ["İnşaat", ["Yapı Kimyasalları", "Demir Çelik", "Seramik", "Yalıtım"]],
  ["Makine ve Ekipman", ["Endüstriyel Makine", "Pompa ve Kompresör", "Yedek Parça"]],
  ["Elektronik", ["Aydınlatma", "Kablo", "Elektrik Panosu"]],
  ["Temizlik", ["Endüstriyel Temizlik", "Kağıt Ürünleri", "Hijyen"]],
  ["Tarım", ["Gübre", "Tohum", "Sulama"]],
  ["Ofis Malzemeleri", ["Kırtasiye", "Ofis Mobilyası", "Kağıt"]],
  ["Otomotiv", ["Yedek Parça", "Madeni Yağ", "Lastik"]],
  ["Kimya", ["Endüstriyel Kimyasal", "Boya", "Plastik Hammadde"]],
  ["Mobilya", ["Ofis Mobilyası", "Otel Mobilyası", "Ahşap Panel"]],
];

const SUPPLIERS = [
  { name: "Anadolu Gıda Üretim A.Ş. (Demo)", city: "Konya", cat: "Gıda", desc: "1998'den bu yana kuru gıda ve bakliyat üretimi, paketleme ve toptan satışı." },
  { name: "Marmara Ambalaj San. Ltd. (Demo)", city: "Kocaeli", cat: "Ambalaj", desc: "Oluklu mukavva, karton kutu ve baskılı ambalaj çözümleri." },
  { name: "Ege Tekstil Dokuma A.Ş. (Demo)", city: "Denizli", cat: "Tekstil", desc: "Pamuklu kumaş, ev tekstili ve iş kıyafeti üretimi." },
  { name: "Başkent Yapı Malzemeleri (Demo)", city: "Ankara", cat: "İnşaat", desc: "Yapı kimyasalları, yalıtım ve seramik ürünlerinde bölge distribütörü." },
  { name: "Bursa Makine Sanayi (Demo)", city: "Bursa", cat: "Makine ve Ekipman", desc: "Endüstriyel pompa, kompresör ve özel makine imalatı." },
  { name: "Işık Elektrik Aydınlatma (Demo)", city: "İstanbul", cat: "Elektronik", desc: "LED aydınlatma armatürleri ve enerji kabloları." },
  { name: "Temiz Hijyen Ürünleri (Demo)", city: "İzmir", cat: "Temizlik", desc: "Endüstriyel temizlik kimyasalları ve kağıt ürünleri." },
  { name: "Toprak Tarım Girdileri (Demo)", city: "Adana", cat: "Tarım", desc: "Gübre, tohum ve damla sulama sistemleri." },
  { name: "Kalem Ofis Tedarik (Demo)", city: "İstanbul", cat: "Ofis Malzemeleri", desc: "Kurumsal kırtasiye ve ofis sarf malzemeleri." },
  { name: "Motorlu Parça Otomotiv (Demo)", city: "Kocaeli", cat: "Otomotiv", desc: "Otomotiv yedek parça ve madeni yağ toptan satışı." },
];

const BUYERS = [
  { name: "Lezzet Restoran Zinciri (Demo)", city: "İstanbul", sectors: ["Gıda", "Temizlik"] },
  { name: "Yıldız Market Grubu (Demo)", city: "Ankara", sectors: ["Gıda", "Ambalaj"] },
  { name: "Mavi Otel İşletmeleri (Demo)", city: "Antalya", sectors: ["Tekstil", "Mobilya", "Temizlik"] },
  { name: "Kuzey İnşaat Taahhüt (Demo)", city: "Trabzon", sectors: ["İnşaat", "Makine ve Ekipman"] },
  { name: "Güneş Lojistik Hizmetleri (Demo)", city: "Mersin", sectors: ["Ambalaj", "Otomotiv"] },
  { name: "Atlas Fabrika Yönetimi (Demo)", city: "Bursa", sectors: ["Makine ve Ekipman", "Kimya"] },
  { name: "Çınar Hastane Grubu (Demo)", city: "İzmir", sectors: ["Temizlik", "Tekstil"] },
  { name: "Doğa Tarım Kooperatifi (Demo)", city: "Şanlıurfa", sectors: ["Tarım"] },
  { name: "Merkez Kurumsal Ofis (Demo)", city: "İstanbul", sectors: ["Ofis Malzemeleri", "Mobilya"] },
  { name: "Hızlı Filo Kiralama (Demo)", city: "Kocaeli", sectors: ["Otomotiv"] },
];

// [ürün adı, alt kategori, birim, moq, taban fiyat, açıklama]
const PRODUCTS: Record<string, [string, string, string, number, number, string][]> = {
  Gıda: [
    ["Baldo Pirinç 25 kg Çuval", "Kuru Gıda", "çuval", 20, 1450, "Yerli üretim, taş ayıklanmış baldo pirinç. Restoran ve toplu tüketim için ideal."],
    ["Kırmızı Mercimek 50 kg", "Kuru Gıda", "çuval", 10, 2600, "Sortex makinesinde ayıklanmış, yüksek kaliteli kırmızı mercimek."],
    ["Domates Salçası 18 kg Teneke", "Konserve", "teneke", 30, 980, "Yüksek briks değerli, katkısız domates salçası."],
    ["Ayçiçek Yağı 18 L", "Kuru Gıda", "teneke", 40, 1250, "Rafine ayçiçek yağı, kızartma ve yemeklik kullanım."],
    ["Toz Şeker 50 kg", "Kuru Gıda", "çuval", 20, 1890, "Kristal beyaz toz şeker, endüstriyel ve toplu tüketim için."],
    ["Burgu Makarna 5 kg (4'lü koli)", "Kuru Gıda", "koli", 50, 420, "Durum buğdayı irmiğinden üretilmiş, restoran tipi makarna."],
  ],
  Ambalaj: [
    ["Oluklu Koli 40x30x30 cm", "Karton Kutu", "adet", 1000, 14.5, "3 katlı, kraft oluklu mukavva koli. Baskı seçeneği mevcuttur."],
    ["Streç Film 50 cm x 300 m", "Streç Film", "rulo", 100, 165, "23 mikron makine ve el tipi palet streç filmi."],
    ["Termal Etiket 100x100 mm", "Etiket", "rulo", 200, 72, "Kargo ve lojistik için direkt termal etiket, 1000 adet/rulo."],
    ["Pizza Kutusu 33 cm", "Karton Kutu", "adet", 2000, 6.8, "Gıdaya uygun, baskılı pizza kutusu."],
  ],
  Tekstil: [
    ["Pamuklu Otel Nevresim Takımı", "Ev Tekstili", "takım", 50, 890, "%100 pamuk saten, 300 TC, otel tipi beyaz nevresim takımı."],
    ["İş Tulumu (Reflektörlü)", "İş Kıyafetleri", "adet", 100, 640, "Gabardin kumaş, reflektör bantlı, EN ISO 13688 uyumlu."],
    ["Havlu 50x90 cm 500 gr", "Ev Tekstili", "adet", 200, 145, "Otel ve spa için yüksek emicilikli pamuk havlu."],
  ],
  İnşaat: [
    ["Çimento Esaslı Seramik Yapıştırıcı 25 kg", "Yapı Kimyasalları", "torba", 100, 210, "C1TE sınıfı, iç ve dış mekan seramik yapıştırıcı."],
    ["Taşyünü Levha 5 cm", "Yalıtım", "m²", 500, 118, "A1 yanmaz sınıf, ısı ve ses yalıtım levhası."],
    ["Nervürlü İnşaat Demiri Ø12", "Demir Çelik", "ton", 5, 24500, "B420C kalite nervürlü inşaat demiri."],
  ],
  "Makine ve Ekipman": [
    ["Santrifüj Su Pompası 7.5 kW", "Pompa ve Kompresör", "adet", 1, 48500, "Paslanmaz gövde, yüksek verimli endüstriyel santrifüj pompa."],
    ["Vidalı Hava Kompresörü 15 kW", "Pompa ve Kompresör", "adet", 1, 285000, "Frekans invertörlü, düşük gürültülü vidalı kompresör."],
    ["Rulman Seti (Endüstriyel)", "Yedek Parça", "takım", 10, 3200, "Konveyör ve motor uygulamaları için rulman seti."],
  ],
  Elektronik: [
    ["LED Panel 60x60 40W", "Aydınlatma", "adet", 50, 485, "4000K, UGR<19 ofis tipi LED panel armatür."],
    ["NYY Enerji Kablosu 3x2.5 mm²", "Kablo", "metre", 500, 58, "TSE belgeli, toprak altı uygulamalara uygun enerji kablosu."],
    ["Endüstriyel Yüksek Tavan Armatürü 150W", "Aydınlatma", "adet", 20, 2150, "Depo ve fabrika alanları için IP65 LED high-bay armatür."],
    ["Sıva Üstü Elektrik Panosu 24 Modül", "Elektrik Panosu", "adet", 20, 1350, "IP65 koruma sınıfı, metal gövdeli dağıtım panosu."],
  ],
  Temizlik: [
    ["Endüstriyel Yüzey Temizleyici 30 kg", "Endüstriyel Temizlik", "bidon", 10, 1150, "Konsantre, çok amaçlı alkali yüzey temizleyici."],
    ["Z Katlı Kağıt Havlu (12 paket)", "Kağıt Ürünleri", "koli", 50, 385, "2 katlı, 150 yaprak, dispenser uyumlu kağıt havlu."],
    ["El Dezenfektanı 5 L", "Hijyen", "bidon", 20, 420, "%70 alkol içerikli, Sağlık Bakanlığı onaylı biyosidal ürün."],
  ],
  Tarım: [
    ["Amonyum Sülfat Gübre 50 kg", "Gübre", "çuval", 40, 780, "%21 azot içerikli kristal gübre."],
    ["Damla Sulama Borusu 16 mm", "Sulama", "rulo", 20, 1850, "400 m rulo, 33 cm damlatıcı aralıklı."],
  ],
  "Ofis Malzemeleri": [
    ["A4 Fotokopi Kağıdı 80 gr (5'li koli)", "Kağıt", "koli", 20, 760, "Beyazlık %161 CIE, sıkışmayı önleyen yüksek kalite kağıt."],
    ["Toner Kartuş Uyumlu (Siyah)", "Kırtasiye", "adet", 20, 690, "Yaygın lazer yazıcılarla uyumlu muadil toner."],
  ],
  Otomotiv: [
    ["Motor Yağı 10W-40 20 L", "Madeni Yağ", "bidon", 10, 2450, "Ticari araçlar için yarı sentetik motor yağı."],
    ["Fren Balatası Seti (Ticari)", "Yedek Parça", "takım", 20, 1650, "ECE R90 sertifikalı ön fren balata seti."],
  ],
};

async function main() {
  console.log("→ Veritabanı temizleniyor…");
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);

  const superHash = await bcrypt.hash(SUPER_PW, 10);
  const demoHash = await bcrypt.hash(DEMO_PW, 10);

  // ── Ayarlar
  await db.systemSetting.create({
    data: { key: "platform", value: { platformName: "ISAGI", supportEmail: "destek@isagi.com.tr", supportPhone: "0850 000 00 00", rfqExpiryDays: 14, registrationOpen: true, announcement: "" } },
  });

  // ── Paketler (ücretsiz deneme sonrası ücretlendirme)
  const PKG = (d: Prisma.PackageCreateInput) => db.package.create({ data: d });
  const pkgBuyerStd = await PKG({
    name: "Firma Standart", slug: "firma-standart", audience: "BUYER", tier: "STANDARD", description: "Ürün ve toptancı arayan firmalar için temel paket.",
    monthlyFee: 149, yearlyFee: 1490, setupFee: 0, trialDays: 30, sortOrder: 1,
    tenderCreateFee: 100, tenderBidFee: 0, rfqCreateFee: 0, quoteFee: 0, orderCreateFee: 100,
    maxProducts: 0, maxStaff: 2, maxRfqPerMonth: 30, maxActiveTenders: 2,
    features: ["Ürün ve toptancı arama (yazım hatasına duyarsız)", "Ücretsiz teklif talebi (ayda 30)", "İhale oluşturma: işlem başı 100 TL", "Sipariş oluşturma: işlem başı 100 TL", "2 kullanıcı", "E-posta destek"],
  });
  const pkgBuyerPrem = await PKG({
    name: "Firma Premium", slug: "firma-premium", audience: "BUYER", tier: "PREMIUM", isFeatured: true, description: "Yoğun tedarik yapan, ekibiyle çalışan firmalar için.",
    monthlyFee: 799, yearlyFee: 7990, setupFee: 0, trialDays: 30, sortOrder: 2,
    tenderCreateFee: 50, tenderBidFee: 0, rfqCreateFee: 0, quoteFee: 0, orderCreateFee: 0,
    maxProducts: 0, maxStaff: 10, maxRfqPerMonth: 500, maxActiveTenders: 20,
    features: ["“Premium Alıcı” rozeti – toptancılar taleplerinizi öncelikli görür", "İhale oluşturma: işlem başı 50 TL (%50 indirimli)", "Sipariş oluşturma ücretsiz", "Ayda 500 teklif talebi, 20 aktif ihale", "10 kullanıcı ve yetkilendirme", "Öncelikli destek"],
  });
  const pkgSupStd = await PKG({
    name: "Toptancı Standart", slug: "toptanci-standart", audience: "SUPPLIER", tier: "STANDARD", description: "Ürünlerini platformda listelemek isteyen toptancılar için.",
    monthlyFee: 199, yearlyFee: 1990, setupFee: 0, trialDays: 30, sortOrder: 3,
    tenderCreateFee: 0, tenderBidFee: 5, rfqCreateFee: 0, quoteFee: 5, orderCreateFee: 0,
    maxProducts: 50, maxStaff: 2, maxRfqPerMonth: 0, maxActiveTenders: 0,
    features: ["50 ürün listeleme", "Teklif verme: işlem başı 5 TL", "İhaleye teklif verme: işlem başı 5 TL", "Temel performans göstergeleri", "2 kullanıcı", "E-posta destek"],
  });
  const pkgSupPrem = await PKG({
    name: "Toptancı Premium", slug: "toptanci-premium", audience: "SUPPLIER", tier: "PREMIUM", isFeatured: true, description: "Satışlarını büyütmek isteyen toptancı ve üreticiler için.",
    monthlyFee: 999, yearlyFee: 9990, setupFee: 0, trialDays: 30, sortOrder: 4,
    tenderCreateFee: 0, tenderBidFee: 0, rfqCreateFee: 0, quoteFee: 0, orderCreateFee: 0,
    maxProducts: 1000, maxStaff: 10, maxRfqPerMonth: 0, maxActiveTenders: 0,
    features: ["“Premium Toptancı” rozeti", "Arama ve kategori sonuçlarında üst sıralarda", "1.000 ürün listeleme", "Teklif ve ihale teklifleri ücretsiz", "Grafikli performans raporları", "10 kullanıcı, öncelikli destek"],
  });
  const buyerPkgs = [pkgBuyerStd, pkgBuyerPrem];
  const supplierPkgs = [pkgSupStd, pkgSupPrem];
  await db.addonService.createMany({
    data: [
      { name: "Ek kullanıcı", description: "Paket limitinin üzerinde ek personel hesabı", price: 49, unit: "kullanıcı / ay" },
      { name: "Profesyonel ürün fotoğrafı", description: "Ürün başına stüdyo çekimi ve düzenleme", price: 450, unit: "ürün" },
      { name: "Katalog yükleme hizmeti", description: "Ürün kataloğunuzun ekibimizce sisteme aktarılması", price: 3500, unit: "tek seferlik" },
      { name: "Doğrulama hızlandırma", description: "Firma doğrulamasının 24 saat içinde tamamlanması", price: 490, unit: "tek seferlik" },
    ],
  });

  // ── Kategoriler
  const catByName = new Map<string, { id: string }>();
  const subByKey = new Map<string, { id: string }>();
  for (const [i, [name, subs]] of CATEGORIES.entries()) {
    const c = await db.category.create({ data: { name, slug: slug(name), sortOrder: i + 1, description: `${name} sektörüne yönelik ürün ve tedarikçiler` } });
    catByName.set(name, c);
    for (const [j, s] of subs.entries()) {
      const sc = await db.category.create({ data: { name: s, slug: `${slug(name)}-${slug(s)}`, parentId: c.id, sortOrder: j + 1 } });
      subByKey.set(`${name}/${s}`, sc);
    }
  }

  // ── Reklam alanları (her ana kategori için 5 tür)
  const SLOT_DEF: [AdSlotType, string, number, number][] = [
    ["CATEGORY_TOP_BANNER", "Üst banner", 450, 1],
    ["CATEGORY_INLINE", "Kategori içi yatay alan", 250, 2],
    ["SPONSORED_PRODUCT", "Sponsorlu ürün", 150, 4],
    ["FEATURED_SUPPLIER", "Öne çıkan tedarikçi", 200, 3],
    ["FEATURED_PRODUCT_LIST", "Öne çıkarılmış ürün listesi", 120, 6],
  ];
  const slots = new Map<string, { id: string; pricePerDay: Prisma.Decimal }>();
  for (const [name, c] of catByName) {
    const mult = ["Makine ve Ekipman", "İnşaat", "Gıda"].includes(name) ? 1.4 : 1;
    for (const [type, label, price, cap] of SLOT_DEF) {
      const s = await db.adSlot.create({ data: { name: `${name} – ${label}`, type, categoryId: c.id, pricePerDay: Math.round(price * mult), capacity: cap, minDays: 7, maxDays: 90 } });
      slots.set(`${name}/${type}`, s);
    }
  }

  // ── Admin kullanıcıları
  const superAdmin = await db.user.create({ data: { email: SUPER_EMAIL, name: "Platform Sahibi", passwordHash: superHash, role: "SUPER_ADMIN", title: "Kurucu" } });
  await db.user.create({
    data: {
      email: "personel@demo.isagi.local", name: "Ayşe Demir (Demo)", passwordHash: demoHash, role: "ADMIN_STAFF", title: "Operasyon Uzmanı",
      permissions: ["companies.view", "companies.manage", "products.manage", "trade.view", "complaints.manage", "risk.view", "support.manage", "ads.manage", "reports.view"],
    },
  });

  // ── Firmalar
  type Pkg = typeof pkgBuyerStd;
  /** months: kaç ay önce başladı; mode: ACTIVE (ödenmiş), TRIAL (deneme sürüyor) */
  const mkSub = async (companyId: string, pkg: Pkg, months: number, mode: "ACTIVE" | "TRIAL" = "ACTIVE", cycle: "MONTHLY" | "YEARLY" = "MONTHLY") => {
    const start = daysAgo(months * 30 + (mode === "TRIAL" ? 0 : 30));
    const period = cycle === "YEARLY" ? pkg.yearlyFee : pkg.monthlyFee;
    const premium = pkg.tier === "PREMIUM";
    if (mode === "TRIAL") {
      await db.subscription.create({ data: { companyId, packageId: pkg.id, status: "TRIALING", trialEndsAt: daysAhead(int(3, 25)), billingCycle: cycle, setupFeeAmount: 0, setupFeePaid: true, monthlyFeeAmount: pkg.monthlyFee, periodFeeAmount: period, createdAt: start } });
      await db.company.update({ where: { id: companyId }, data: { isPremium: premium } });
      return;
    }
    // Önce 30 günlük ücretsiz deneme, ardından ücretli dönem(ler)
    const paidStart = new Date(start.getTime() + 30 * 864e5);
    const sub = await db.subscription.create({
      data: { companyId, packageId: pkg.id, status: "ACTIVE", billingCycle: cycle, setupFeeAmount: 0, setupFeePaid: true, monthlyFeeAmount: pkg.monthlyFee, periodFeeAmount: period, startDate: paidStart, nextBillingDate: new Date(paidStart.getTime() + (cycle === "YEARLY" ? 365 : (months + 1) * 30) * 864e5), createdAt: start },
    });
    await db.company.update({ where: { id: companyId }, data: { isPremium: premium } });
    const periods = cycle === "YEARLY" ? 1 : months + 1;
    for (let m = 0; m < periods; m++) {
      const d = new Date(paidStart.getTime() + m * 30 * 864e5);
      if (d > new Date()) break;
      await db.transaction.create({ data: { companyId, type: "SUBSCRIPTION", amount: 0, revenue: period, affectsBalance: false, status: "COMPLETED", description: `${pkg.name} ${cycle === "YEARLY" ? "yıllık" : "aylık"} üyelik (havale)`, subscriptionId: sub.id, createdAt: d, processedAt: d, processedById: superAdmin.id } });
    }
  };

  const suppliers: { id: string; name: string; cat: string }[] = [];
  for (const [i, s] of SUPPLIERS.entries()) {
    const months = int(1, 6);
    const c = await db.company.create({
      data: {
        type: "SUPPLIER", name: s.name, slug: slug(s.name), taxNumber: String(1000000000 + i * 7919), taxOffice: `${s.city} Vergi Dairesi`, city: s.city,
        description: s.desc, sectors: [s.cat], serviceRegions: i % 3 === 0 ? ["Tüm Türkiye"] : ["Marmara", "Ege", "İç Anadolu"].slice(0, int(1, 3)),
        phone: `0${int(212, 488)} ${int(100, 999)} ${int(10, 99)} ${int(10, 99)}`, email: `info@${slug(s.name).slice(0, 20)}.demo`, foundedYear: int(1985, 2018),
        employeeCount: pick(["10-49", "50-249", "250-999"]), status: "APPROVED", approvedAt: daysAgo(months * 30), isDemo: true, profileViews: int(120, 2400), createdAt: daysAgo(months * 30 + 3),
        statusHistory: { create: [{ toStatus: "NEW", note: "Kayıt oluşturuldu", actorName: "Sistem", createdAt: daysAgo(months * 30 + 3) }, { fromStatus: "NEW", toStatus: "APPROVED", note: "Belgeler doğrulandı", actorName: "Platform Sahibi", createdAt: daysAgo(months * 30) }] },
      },
    });
    suppliers.push({ id: c.id, name: s.name, cat: s.cat });
    await mkSub(c.id, i === 0 || i % 3 === 1 ? pkgSupPrem : pkgSupStd, months, i === 8 ? "TRIAL" : "ACTIVE", i % 4 === 2 ? "YEARLY" : "MONTHLY");
    await db.transaction.create({ data: { companyId: c.id, type: "BALANCE_TOPUP", amount: 25000, status: "COMPLETED", description: "Havale ile bakiye yükleme", reference: `EFT-${int(10000, 99999)}`, createdAt: daysAgo(months * 30 - 2), processedAt: daysAgo(months * 30 - 2), processedById: superAdmin.id } });
  }

  const buyers: { id: string; name: string }[] = [];
  for (const [i, b] of BUYERS.entries()) {
    const months = int(1, 6);
    const c = await db.company.create({
      data: {
        type: "BUYER", name: b.name, slug: slug(b.name), taxNumber: String(2000000000 + i * 6007), taxOffice: `${b.city} Vergi Dairesi`, city: b.city, sectors: b.sectors,
        description: "Yatırımcı demosu için oluşturulmuş örnek alıcı firma.", phone: `0${int(212, 488)} ${int(100, 999)} ${int(10, 99)} ${int(10, 99)}`, status: "APPROVED",
        approvedAt: daysAgo(months * 30), isDemo: true, createdAt: daysAgo(months * 30 + 2),
        statusHistory: { create: [{ toStatus: "NEW", note: "Kayıt oluşturuldu", actorName: "Sistem", createdAt: daysAgo(months * 30 + 2) }, { fromStatus: "NEW", toStatus: "APPROVED", note: "Belgeler doğrulandı", actorName: "Platform Sahibi", createdAt: daysAgo(months * 30) }] },
      },
    });
    buyers.push({ id: c.id, name: b.name });
    await mkSub(c.id, i === 0 || i % 3 === 2 ? pkgBuyerPrem : pkgBuyerStd, months, i === 7 ? "TRIAL" : "ACTIVE", i % 4 === 1 ? "YEARLY" : "MONTHLY");
    await db.transaction.create({ data: { companyId: c.id, type: "BALANCE_TOPUP", amount: 5000, status: "COMPLETED", description: "Havale ile bakiye yükleme", reference: `EFT-${int(10000, 99999)}`, createdAt: daysAgo(months * 30), processedAt: daysAgo(months * 30), processedById: superAdmin.id } });
  }

  // Doğrulama bekleyen başvurular (admin demosu için)
  const pendingApps = [
    { name: "Yeni Nesil Plastik San. (Demo)", type: "SUPPLIER" as const, status: "NEW" as const, city: "Gaziantep", sectors: ["Kimya", "Ambalaj"] },
    { name: "Akdeniz Mobilya Atölyesi (Demo)", type: "SUPPLIER" as const, status: "IN_REVIEW" as const, city: "Antalya", sectors: ["Mobilya"] },
    { name: "Vadi Kafe & Pastane (Demo)", type: "BUYER" as const, status: "DOCS_REQUESTED" as const, city: "Eskişehir", sectors: ["Gıda"] },
    { name: "Liman Dış Ticaret (Demo)", type: "BUYER" as const, status: "IN_REVIEW" as const, city: "İzmir", sectors: ["Tarım", "Gıda"] },
  ];
  for (const [i, a] of pendingApps.entries()) {
    const c = await db.company.create({
      data: {
        type: a.type, name: a.name, slug: slug(a.name), taxNumber: String(3000000000 + i * 31), taxOffice: `${a.city} Vergi Dairesi`, city: a.city, sectors: a.sectors, status: a.status, isDemo: true,
        statusNote: a.status === "DOCS_REQUESTED" ? "Güncel tarihli imza sirküleri yüklenmelidir." : null, createdAt: daysAgo(int(1, 6)),
        statusHistory: { create: [{ toStatus: "NEW", note: "Kayıt oluşturuldu", actorName: "Sistem", createdAt: daysAgo(6) }, ...(a.status !== "NEW" ? [{ fromStatus: "NEW" as const, toStatus: a.status, note: a.status === "DOCS_REQUESTED" ? "Güncel tarihli imza sirküleri yüklenmelidir." : "Firma belgelerini incelemeye gönderdi", actorName: a.status === "DOCS_REQUESTED" ? "Ayşe Demir (Demo)" : "Firma", createdAt: daysAgo(2) }] : [])] },
        users: { create: { email: `basvuru${i + 1}@demo.isagi.local`, name: "Başvuru Yetkilisi (Demo)", passwordHash: demoHash, role: a.type === "BUYER" ? "BUYER_OWNER" : "SUPPLIER_OWNER" } },
      },
    });
    await mkSub(c.id, a.type === "BUYER" ? pkgBuyerStd : pkgSupStd, 0, "TRIAL");
  }

  // ── Kullanıcılar (demo hesapları: ilk alıcı ve ilk tedarikçi)
  await db.user.create({ data: { email: "alici@demo.isagi.local", name: "Mehmet Yılmaz (Demo)", passwordHash: demoHash, role: "BUYER_OWNER", companyId: buyers[0].id, title: "Satın Alma Müdürü" } });
  await db.user.create({ data: { email: "alici.personel@demo.isagi.local", name: "Zeynep Kaya (Demo)", passwordHash: demoHash, role: "BUYER_STAFF", companyId: buyers[0].id, permissions: ["rfq", "samples", "messages"], title: "Satın Alma Uzmanı" } });
  await db.user.create({ data: { email: "tedarikci@demo.isagi.local", name: "Ali Öztürk (Demo)", passwordHash: demoHash, role: "SUPPLIER_OWNER", companyId: suppliers[0].id, title: "Satış Direktörü" } });
  await db.user.create({ data: { email: "tedarikci.personel@demo.isagi.local", name: "Elif Şahin (Demo)", passwordHash: demoHash, role: "SUPPLIER_STAFF", companyId: suppliers[0].id, permissions: ["products", "quotes", "samples", "orders", "messages"], title: "Satış Temsilcisi" } });
  for (const [i, b] of buyers.entries()) if (i > 0) await db.user.create({ data: { email: `alici${i + 1}@demo.isagi.local`, name: `Alıcı Yetkilisi ${i + 1} (Demo)`, passwordHash: demoHash, role: "BUYER_OWNER", companyId: b.id } });
  for (const [i, s] of suppliers.entries()) if (i > 0) await db.user.create({ data: { email: `tedarikci${i + 1}@demo.isagi.local`, name: `Tedarikçi Yetkilisi ${i + 1} (Demo)`, passwordHash: demoHash, role: "SUPPLIER_OWNER", companyId: s.id } });
  const usersByCompany = new Map((await db.user.findMany({ where: { companyId: { not: null } } })).map((u) => [u.companyId!, u]));

  // ── Ürünler
  type P = { id: string; supplierId: string; name: string; unit: string; moq: number; price: number; cat: string };
  const products: P[] = [];
  for (const s of suppliers) {
    // Ana tedarikçi demosu için Anadolu Gıda'ya ek ürünler
    const list = PRODUCTS[s.cat] ?? [];
    for (const [name, sub, unit, moq, price, desc] of list) {
      const sc = subByKey.get(`${s.cat}/${sub}`)!;
      const p = await db.product.create({
        data: {
          supplierId: s.id, categoryId: sc.id, name: `${name} (Demo)`, description: desc, unit, moq, stock: moq * int(20, 200), isDemo: true, views: int(30, 900),
          regions: pick([["Tüm Türkiye"], ["Marmara", "Ege"], ["İç Anadolu", "Karadeniz", "Marmara"]]),
          specs: [{ key: "Menşei", value: "Türkiye" }, { key: "Garanti / Raf ömrü", value: pick(["12 ay", "24 ay", "2 yıl garanti"]) }, { key: "Sertifika", value: pick(["TSE", "ISO 9001", "CE", "Helal"]) }],
          variations: unit === "adet" ? [{ name: "Renk", options: ["Beyaz", "Kraft", "Gri"] }] : [],
          createdAt: daysAgo(int(10, 150)),
          priceTiers: { create: [{ minQty: moq, unitPrice: price }, { minQty: moq * 5, unitPrice: Math.round(price * 0.93 * 100) / 100 }, { minQty: moq * 10, unitPrice: Math.round(price * 0.87 * 100) / 100 }] },
        },
      });
      products.push({ id: p.id, supplierId: s.id, name: p.name, unit, moq, price, cat: s.cat });
    }
  }

  // ── Teklif talepleri ve teklifler
  const rfqStatuses = ["PENDING", "PENDING", "QUOTED", "QUOTED", "ACCEPTED", "CONVERTED", "CONVERTED", "REJECTED", "EXPIRED", "CONVERTED"] as const;
  let orderCount = 0;
  for (let i = 0; i < 46; i++) {
    const buyer = i < 10 ? buyers[0] : pick(buyers);
    const p = i < 10 ? products[i % 4] : pick(products); // ilk 10 talep demo alıcı → demo tedarikçi
    const status = rfqStatuses[i % rfqStatuses.length];
    const qty = p.moq * int(1, 8);
    const created = i < 3 ? daysAgo(0, 9 + i) : daysAgo(i < 10 ? int(1, 20) : int(1, 170));
    const rfq = await db.quoteRequest.create({
      data: {
        buyerId: buyer.id, supplierId: p.supplierId, productId: p.id, createdById: usersByCompany.get(buyer.id)?.id, title: `${p.name.replace(" (Demo)", "")} alımı`, quantity: qty, unit: p.unit,
        targetPrice: rnd() > 0.5 ? Math.round(p.price * 0.9) : null, deliveryRegion: pick(["İstanbul", "Ankara", "İzmir", "Marmara", "Tüm Türkiye"]), neededBy: daysAhead(int(10, 40)),
        notes: "Faturalı teslimat ve düzenli tedarik için uzun dönem çalışma planlıyoruz.", status: status === "EXPIRED" ? "EXPIRED" : status, expiresAt: status === "EXPIRED" ? daysAgo(2) : new Date(created.getTime() + 14 * 864e5 + 30 * 864e5), createdAt: created,
      },
    });
    if (status === "PENDING" || status === "EXPIRED") continue;
    const unitPrice = Math.round(p.price * (0.88 + rnd() * 0.1) * 100) / 100;
    const qStatus = status === "QUOTED" ? "SENT" : status === "ACCEPTED" ? "ACCEPTED" : status === "CONVERTED" ? "CONVERTED" : "REJECTED";
    const q = await db.quote.create({
      data: {
        requestId: rfq.id, supplierId: p.supplierId, unitPrice, totalPrice: Math.round(unitPrice * qty * 100) / 100, leadTimeDays: int(3, 21), paymentTerms: pick(["Peşin", "30 gün vadeli", "%50 peşin, %50 teslimatta", "60 gün vadeli çek"]),
        validUntil: daysAhead(int(5, 30)), notes: "Nakliye fiyata dahildir. Fiyatlar KDV hariçtir.", status: qStatus, respondedAt: qStatus === "SENT" ? null : new Date(created.getTime() + 3 * 864e5), createdAt: new Date(Math.min(created.getTime() + (i < 3 ? 3600e3 : 864e5), Date.now())),
        buyerCancelledAt: qStatus === "REJECTED" && i % 3 === 0 ? new Date(created.getTime() + 4 * 864e5) : null, buyerCancelReason: qStatus === "REJECTED" && i % 3 === 0 ? "Bütçe revizyonu nedeniyle alım ertelendi." : null,
      },
    });
    if (status !== "CONVERTED") continue;
    const flow: OrderStatus[] = ["PENDING_APPROVAL", "APPROVED", "PREPARING", "SHIPPED", "DELIVERED", "COMPLETED"];
    const target: OrderStatus = orderCount % 9 === 8 ? "DISPUTED" : orderCount % 11 === 10 ? "CANCELLED" : flow[orderCount % flow.length];
    orderCount++;
    const steps = target === "DISPUTED" ? [...flow.slice(0, 4), "DISPUTED" as const] : target === "CANCELLED" ? ["PENDING_APPROVAL" as const, "CANCELLED" as const] : flow.slice(0, flow.indexOf(target) + 1);
    const oc = new Date(created.getTime() + 4 * 864e5);
    const order = await db.order.create({
      data: {
        buyerId: buyer.id, supplierId: p.supplierId, productId: p.id, quoteId: q.id, productName: p.name, quantity: qty, unit: p.unit, unitPrice, totalAmount: Math.round(unitPrice * qty * 100) / 100,
        deliveryAddress: "Organize Sanayi Bölgesi 3. Cadde No:12 (Demo adres)", estimatedDelivery: new Date(oc.getTime() + 14 * 864e5), paymentTerms: q.paymentTerms,
        status: target, trackingInfo: steps.includes("SHIPPED") ? `Demo Kargo – ${int(100000000, 999999999)}` : null, createdAt: oc,
        cancelReason: target === "CANCELLED" ? "Stok yetersizliği nedeniyle tedarikçi tarafından iptal edildi." : null, cancelledBy: target === "CANCELLED" ? "SUPPLIER" : null,
        events: { create: [{ status: "CREATED", actorName: "Alıcı", createdAt: oc }, ...steps.map((st, k) => ({ status: st, actorName: k % 2 ? "Tedarikçi" : "Sistem", createdAt: new Date(oc.getTime() + k * 2 * 864e5), note: st === "DISPUTED" ? "Teslim edilen ürünlerin bir kısmı hasarlı geldi." : null }))] },
      },
    });
    if (target === "COMPLETED") {
      const rating = int(3, 5);
      await db.review.create({ data: { orderId: order.id, buyerId: buyer.id, supplierId: p.supplierId, rating, comment: pick(["Zamanında teslimat, kaliteli ürün.", "İletişim çok iyiydi.", "Ambalajlama daha iyi olabilir.", "Tekrar çalışmak isteriz."]) } });
    }
  }
  for (const s of suppliers) {
    const agg = await db.review.aggregate({ where: { supplierId: s.id }, _avg: { rating: true }, _count: true });
    await db.company.update({ where: { id: s.id }, data: { rating: agg._avg.rating ?? 0, ratingCount: agg._count } });
  }

  // ── Numune talepleri
  const sampleStatuses = ["CREATED", "IN_REVIEW", "APPROVED", "SHIPPED", "DELIVERED", "FEEDBACK_PENDING", "COMPLETED", "REJECTED"] as const;
  for (let i = 0; i < 18; i++) {
    const buyer = i < 6 ? buyers[0] : pick(buyers);
    const p = i < 6 ? products[i % 4] : pick(products);
    const st = sampleStatuses[i % sampleStatuses.length];
    await db.sampleRequest.create({
      data: {
        buyerId: buyer.id, supplierId: p.supplierId, productId: p.id, quantity: int(1, 5), address: "Merkez Mah. Demo Sok. No:5 (Demo adres)", notes: "Kalite kontrol için numune talep ediyoruz.", status: st,
        supplierNote: st === "REJECTED" ? "Bu ürün için numune gönderimi yapılamamaktadır." : null, trackingInfo: ["SHIPPED", "DELIVERED", "FEEDBACK_PENDING", "COMPLETED"].includes(st) ? `Demo Kargo – ${int(100000, 999999)}` : null,
        feedback: st === "COMPLETED" ? "Numune beklentimizi karşıladı, sipariş planlıyoruz." : null, feedbackRating: st === "COMPLETED" ? int(3, 5) : null, createdAt: daysAgo(int(1, 90)),
      },
    });
  }
  // Risk sinyali örneği: çok numune isteyip sipariş vermeyen alıcı
  for (let i = 0; i < 6; i++) {
    const p = products[(i * 3) % products.length];
    await db.sampleRequest.create({ data: { buyerId: buyers[9].id, supplierId: p.supplierId, productId: p.id, quantity: 2, address: "Demo adres", status: "COMPLETED", feedback: "Uygun değil.", feedbackRating: 2, createdAt: daysAgo(int(5, 80)) } });
  }

  // ── İhaleler
  const tenders = [
    { buyer: buyers[0], cat: "Gıda/Kuru Gıda", title: "Yıllık bakliyat tedariki (Demo)", qty: 2000, unit: "çuval", status: "OPEN" as const, deadline: daysAhead(10) },
    { buyer: buyers[0], cat: "Temizlik/Endüstriyel Temizlik", title: "Şube temizlik malzemesi alımı (Demo)", qty: 500, unit: "bidon", status: "EVALUATION" as const, deadline: daysAgo(2) },
    { buyer: buyers[2], cat: "Tekstil/Ev Tekstili", title: "Otel nevresim ve havlu yenileme (Demo)", qty: 1200, unit: "takım", status: "OPEN" as const, deadline: daysAhead(15) },
    { buyer: buyers[3], cat: "İnşaat/Yalıtım", title: "Konut projesi taşyünü alımı (Demo)", qty: 8000, unit: "m²", status: "AWARDED" as const, deadline: daysAgo(20) },
    { buyer: buyers[1], cat: "Ambalaj/Karton Kutu", title: "E-ticaret koli tedariki (Demo)", qty: 50000, unit: "adet", status: "OPEN" as const, deadline: daysAhead(7) },
    { buyer: buyers[5], cat: "Makine ve Ekipman/Pompa ve Kompresör", title: "Fabrika kompresör yenileme (Demo)", qty: 2, unit: "adet", status: "CANCELLED" as const, deadline: daysAgo(30) },
  ];
  for (const t of tenders) {
    const [main] = t.cat.split("/");
    const tender = await db.tender.create({
      data: {
        buyerId: t.buyer.id, title: t.title, categoryId: subByKey.get(t.cat)!.id, description: `${t.title.replace(" (Demo)", "")} için kapalı teklif usulü ihale. Teklifler fiyat, teslim süresi ve kalite kriterlerine göre değerlendirilecektir.`,
        specs: "Ürünler ilgili TSE / ISO standartlarına uygun olmalıdır. Teknik şartname ektedir.", quantity: t.qty, unit: t.unit, deliveryRegion: "Marmara", deadline: t.deadline, estimatedDelivery: new Date(t.deadline.getTime() + 30 * 864e5),
        paymentTerms: "Teslimattan sonra 45 gün vadeli", specialTerms: "Teslimatlar 3 parti halinde yapılacaktır.", status: t.status, isDemo: true, createdAt: new Date(t.deadline.getTime() - 20 * 864e5),
        cancelReason: t.status === "CANCELLED" ? "Bütçe onayı alınamadığı için iptal edildi." : null,
      },
    });
    const bidders = suppliers.filter((s) => s.cat === main);
    const extra = suppliers.filter((s) => s.cat !== main).slice(0, 2);
    let won: string | null = null;
    for (const [k, s] of [...bidders, ...extra].entries()) {
      if (t.status === "CANCELLED" && k > 0) break;
      const up = Math.round((100 + rnd() * 400) * 100) / 100;
      const b = await db.tenderBid.create({
        data: { tenderId: tender.id, supplierId: s.id, unitPrice: up, totalPrice: Math.round(up * t.qty * 100) / 100, leadTimeDays: int(7, 30), productSpecs: "Şartnameye tam uyumlu ürün, test raporları teslimatla birlikte sunulacaktır.", paymentTerms: "45 gün vade kabul edilir", status: t.status === "AWARDED" ? (k === 0 ? "WON" : "LOST") : "SUBMITTED" },
      });
      if (t.status === "AWARDED" && k === 0) won = b.id;
    }
    if (won) await db.tender.update({ where: { id: tender.id }, data: { awardedBidId: won, awardNote: "En düşük fiyat değil; teslim süresi ve geçmiş performans nedeniyle tercih edildi." } });
  }

  // ── Reklam kampanyaları
  const adPlan: [number, AdSlotType, string, number, number][] = [
    [0, "CATEGORY_TOP_BANNER", "Gıda", -10, 20],
    [0, "SPONSORED_PRODUCT", "Gıda", -5, 25],
    [1, "FEATURED_SUPPLIER", "Ambalaj", -15, 15],
    [2, "SPONSORED_PRODUCT", "Tekstil", -3, 27],
    [5, "CATEGORY_INLINE", "Elektronik", -20, 10],
    [6, "FEATURED_PRODUCT_LIST", "Temizlik", -12, 18],
    [4, "CATEGORY_TOP_BANNER", "Makine ve Ekipman", -40, -10],
  ];
  for (const [si, type, cat, from, to] of adPlan) {
    const s = suppliers[si];
    const slot = slots.get(`${cat}/${type}`)!;
    const p = products.find((x) => x.supplierId === s.id)!;
    const days = to - from + 1;
    const price = Number(slot.pricePerDay) * days;
    const status = to < 0 ? "COMPLETED" : "ACTIVE";
    const ad = await db.adCampaign.create({
      data: {
        slotId: slot.id, supplierId: s.id, productId: p.id, title: `${cat} kampanyası`, headline: `${s.name.replace(" (Demo)", "")} – toptan fiyatlarla hemen teklif alın`, startDate: daysAgo(-from), endDate: daysAhead(to), days, totalPrice: price, status, isDemo: true,
        reviewedById: superAdmin.id, reviewedAt: daysAgo(-from + 1), createdAt: daysAgo(-from + 2),
      },
    });
    let imp = 0, clk = 0;
    for (let d = Math.min(-from, 60); d >= Math.max(0, -to); d--) {
      const i1 = int(80, 400), c1 = Math.round(i1 * (0.01 + rnd() * 0.04));
      imp += i1; clk += c1;
      const date = daysAgo(d); date.setUTCHours(0, 0, 0, 0);
      await db.adDailyStat.create({ data: { campaignId: ad.id, date, impressions: i1, clicks: c1 } });
    }
    await db.adCampaign.update({ where: { id: ad.id }, data: { impressions: imp, clicks: clk } });
    await db.transaction.create({ data: { companyId: s.id, type: "AD_PAYMENT", amount: -price, revenue: price, status: "COMPLETED", description: `Reklam ödemesi – ${slot.id === slot.id ? `${cat} ${type}` : ""}`, adCampaignId: ad.id, createdAt: daysAgo(-from + 1), processedAt: daysAgo(-from + 1), processedById: superAdmin.id } });
  }
  // Onay bekleyen reklam başvurusu
  {
    const s = suppliers[3];
    const slot = slots.get("İnşaat/SPONSORED_PRODUCT")!;
    const p = products.find((x) => x.supplierId === s.id)!;
    await db.adCampaign.create({ data: { slotId: slot.id, supplierId: s.id, productId: p.id, title: "Yalıtım sezonu kampanyası", headline: "Taşyünü levhada sezon fiyatları", startDate: daysAhead(3), endDate: daysAhead(16), days: 14, totalPrice: Number(slot.pricePerDay) * 14, isDemo: true } });
  }
  await db.transaction.create({ data: { companyId: suppliers[2].id, type: "BALANCE_TOPUP", amount: 10000, status: "PENDING", description: "Havale/EFT ile bakiye yükleme talebi", reference: "EFT-778812" } });

  // ── Geçmiş işlem ücretleri (Standart paketlerde; Premium'da ücretsiz/indirimli)
  const prem = new Set((await db.company.findMany({ where: { isPremium: true }, select: { id: true } })).map((c) => c.id));
  const feeTx = (companyId: string, amount: number, desc: string, ref: string, at: Date) =>
    db.transaction.create({ data: { companyId, type: "TRANSACTION_FEE", amount: -amount, revenue: amount, status: "COMPLETED", description: desc, reference: ref, createdAt: at, processedAt: at } });
  for (const q of await db.quote.findMany({ select: { supplierId: true, no: true, createdAt: true } }))
    if (!prem.has(q.supplierId)) await feeTx(q.supplierId, 5, "Teklif verme işlem ücreti (Toptancı Standart)", `TK-${String(q.no).padStart(6, "0")}`, q.createdAt);
  for (const o of await db.order.findMany({ select: { buyerId: true, no: true, createdAt: true } }))
    if (!prem.has(o.buyerId)) await feeTx(o.buyerId, 100, "Sipariş oluşturma işlem ücreti (Firma Standart)", `SP-${String(o.no).padStart(6, "0")}`, o.createdAt);
  for (const t of await db.tender.findMany({ select: { buyerId: true, no: true, createdAt: true } }))
    await feeTx(t.buyerId, prem.has(t.buyerId) ? 50 : 100, `İhale oluşturma işlem ücreti (${prem.has(t.buyerId) ? "Firma Premium" : "Firma Standart"})`, `IH-${String(t.no).padStart(6, "0")}`, t.createdAt);
  for (const b of await db.tenderBid.findMany({ select: { supplierId: true, createdAt: true, tender: { select: { no: true } } } }))
    if (!prem.has(b.supplierId)) await feeTx(b.supplierId, 5, "İhaleye teklif verme işlem ücreti (Toptancı Standart)", `IH-${String(b.tender.no).padStart(6, "0")}`, b.createdAt);

  // ── Mesajlar
  const convs: [number, number, string, string[]][] = [
    [0, 0, "Pirinç fiyatları hakkında", ["Merhaba, 500 çuval üzeri alımlarda ek indirim mümkün mü?", "Merhaba, 500 çuval üzeri için %4 ek indirim uygulayabiliriz.", "Teşekkürler, teklif talebi oluşturuyorum."]],
    [0, 6, "Temizlik ürünleri numune", ["Yüzey temizleyici için güvenlik bilgi formu paylaşabilir misiniz?", "Tabii, numune ile birlikte gönderiyoruz."]],
    [2, 2, "Otel tekstili toplu alım", ["Logo nakışı yapılabiliyor mu?", "Evet, 200 adet üzeri siparişlerde ücretsiz nakış yapıyoruz."]],
  ];
  for (const [bi, si, subject, msgs] of convs) {
    const conv = await db.conversation.create({ data: { buyerId: buyers[bi].id, supplierId: suppliers[si].id, subject, lastMessageAt: daysAgo(1) } });
    for (const [k, body] of msgs.entries()) {
      const fromBuyer = k % 2 === 0;
      const cid = fromBuyer ? buyers[bi].id : suppliers[si].id;
      await db.message.create({ data: { conversationId: conv.id, senderId: usersByCompany.get(cid)!.id, senderCompanyId: cid, body, createdAt: daysAgo(3 - k * 0.5), readAt: k < msgs.length - 1 ? daysAgo(1) : null } });
    }
  }

  // ── Favoriler
  for (const p of products.slice(0, 5)) await db.favorite.create({ data: { companyId: buyers[0].id, productId: p.id } });
  await db.favorite.create({ data: { companyId: buyers[0].id, supplierId: suppliers[0].id } });

  // ── Şikâyet, risk, destek
  await db.complaint.create({ data: { reporterCompanyId: suppliers[0].id, targetCompanyId: buyers[9].id, subject: "Sürekli numune talebi, sipariş yok (Demo)", description: "Firma son 3 ayda 6 kez numune talep etti, hiçbir sipariş oluşturmadı. Numune maliyetleri bizim için önemli bir yük.", status: "IN_REVIEW", createdAt: daysAgo(5) } });
  await db.complaint.create({ data: { reporterCompanyId: buyers[3].id, targetCompanyId: suppliers[3].id, subject: "Teslimat gecikmesi (Demo)", description: "Taahhüt edilen teslim tarihinden 12 gün sonra teslimat yapıldı, bilgilendirme yapılmadı.", status: "OPEN", createdAt: daysAgo(2) } });
  const re = await db.riskEvent.create({ data: { companyId: buyers[9].id, previousLevel: "NORMAL", newLevel: "ATTENTION", reason: "Son 90 günde 6 numune talebi tamamlanmış, hiçbir sipariş oluşturulmamış. Ayrıca bir tedarikçi şikâyeti incelemede. Tek başına kötü niyet kanıtı değildir; izlemeye alınmıştır.", signals: ["Sipariş olmadan tekrarlanan numune talepleri"], actorId: superAdmin.id, actorName: "Platform Sahibi", createdAt: daysAgo(4) } });
  await db.company.update({ where: { id: buyers[9].id }, data: { riskLevel: "ATTENTION" } });
  await db.riskAppeal.create({ data: { companyId: buyers[9].id, riskEventId: re.id, message: "Filo yenileme projemiz kapsamında farklı tedarikçileri test ediyoruz. Siparişlerimiz önümüzdeki ay verilecektir. Proje dokümanlarını paylaşabiliriz.", createdAt: daysAgo(2) } });
  const u0 = usersByCompany.get(buyers[0].id)!;
  await db.supportTicket.create({ data: { companyId: buyers[0].id, userId: u0.id, subject: "Fatura bilgilerinin güncellenmesi", category: "Üyelik ve ödeme", status: "OPEN", messages: { create: { authorId: u0.id, body: "Fatura adresimizi güncellemek istiyoruz, nasıl ilerleyebiliriz?" } } } });

  // ── Bildirimler
  await db.notification.createMany({
    data: [
      { companyId: buyers[0].id, title: "Yeni teklif aldınız", body: "Anadolu Gıda Üretim A.Ş. (Demo) teklifinizi yanıtladı.", link: "/firma/gelen-teklifler" },
      { companyId: buyers[0].id, title: "İhalenize yeni teklif geldi", body: "Yıllık bakliyat tedariki (Demo)", link: "/firma/ihaleler" },
      { companyId: suppliers[0].id, title: "Yeni teklif talebi", body: "Lezzet Restoran Zinciri (Demo) teklif talep etti.", link: "/toptanci/teklif-talepleri" },
      { companyId: suppliers[0].id, title: "Kategorinizde yeni ihale", body: "Yıllık bakliyat tedariki (Demo)", link: "/toptanci/ihaleler" },
      { forAdmins: true, title: "Yeni firma başvurusu", body: "Yeni Nesil Plastik San. (Demo) kayıt oldu.", link: "/admin/dogrulama" },
      { forAdmins: true, title: "Yeni reklam başvurusu", body: "Başkent Yapı Malzemeleri (Demo)", link: "/admin/reklam-onaylari" },
    ],
  });

  await db.auditLog.create({ data: { actorId: superAdmin.id, actorEmail: superAdmin.email, actorRole: "SUPER_ADMIN", action: "system.seed", entityType: "System", details: { note: "Demo verisi yüklendi" } } });

  const creds = [
    "ISAGI demo hesapları (bu dosya git'e dahil edilmez, paylaşmayın)",
    `Oluşturulma: ${new Date().toISOString()}`,
    "",
    `Süper Admin      : ${SUPER_EMAIL} / ${SUPER_PW}   → /isagi/admin/giris`,
    `Admin personeli  : personel@demo.isagi.local / ${DEMO_PW}   → /isagi/admin/giris`,
    `Alıcı firma      : alici@demo.isagi.local / ${DEMO_PW}   → /isagi/giris?tur=firma`,
    `Alıcı personeli  : alici.personel@demo.isagi.local / ${DEMO_PW}`,
    `Tedarikçi        : tedarikci@demo.isagi.local / ${DEMO_PW}   → /isagi/giris?tur=toptanci`,
    `Tedarikçi pers.  : tedarikci.personel@demo.isagi.local / ${DEMO_PW}`,
    `Deneme alıcı firma: deneme@isagi.local / ${DEMO_PW}`,
    `Diğer demo firmalar: alici2..10@demo.isagi.local, tedarikci2..10@demo.isagi.local, basvuru1..4@demo.isagi.local (aynı demo şifresi)`,
  ].join("\n");
  fs.writeFileSync(".demo-credentials.txt", creds + "\n", { mode: 0o600 });
  console.log(`✓ Demo verisi yüklendi: ${suppliers.length} tedarikçi, ${buyers.length} alıcı, ${products.length} ürün.`);
  console.log("✓ Giriş bilgileri .demo-credentials.txt dosyasına yazıldı.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
