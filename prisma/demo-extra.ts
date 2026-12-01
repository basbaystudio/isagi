/**
 * Ek demo verisi (tekrar çalıştırılabilir; mevcut kayıtları atlar):
 * - Farklı kategorilerde 4 yeni toptancı (ürünler, kademeli fiyatlar, abonelik, bakiye)
 * - Bu toptancılar için demo alıcılardan tamamlanmış siparişler ve bunlara bağlı puan/yorumlar
 * - Kullanıcının deneme amaçlı giriş yapabileceği onaylı bir alıcı firma (Firma Premium deneme sürecinde)
 * Tüm firmalar "(Demo)" ve isDemo ile işaretlidir; gerçek kuruluşları temsil etmez.
 * Şifre: DEMO_PASSWORD ortam değişkeni (yoksa demo hesap ekleme atlanır).
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";

const db = new PrismaClient();
const DAY = 864e5;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const slugify = (s: string) =>
  s.toLowerCase().replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type P = [name: string, sub: string, unit: string, moq: number, price: number, desc: string, specs: [string, string][]];
type S = { name: string; email: string; city: string; main: string; desc: string; premium: boolean; regions: string[]; products: P[]; reviews: [number, string][] };

const SUPPLIERS: S[] = [
  {
    name: "Renk Kimya Boya San. (Demo)", email: "renkkimya@demo.isagi.local", city: "Kocaeli", main: "Kimya", premium: true, regions: ["Tüm Türkiye"],
    desc: "Endüstriyel boya, astar ve vernik üretimi. ISO 9001 ve ISO 14001 belgeli tesis, 25 yıllık tecrübe.",
    products: [
      ["Su Bazlı İç Cephe Boyası 20 kg", "Boya", "kova", 20, 1350, "Silinebilir, düşük kokulu, A+ emisyon sınıfı iç cephe boyası.", [["Kaplama alanı", "10-12 m²/kg"], ["Renk", "Beyaz (renklendirilebilir)"], ["Kuruma", "2 saat"]]],
      ["Epoksi Zemin Kaplama Seti 15 kg", "Boya", "set", 10, 4200, "Fabrika ve depo zeminleri için iki bileşenli epoksi kaplama.", [["Aşınma direnci", "Yüksek"], ["Uygulama", "Rulo / mala"], ["Renk", "Gri, yeşil"]]],
      ["Endüstriyel Tiner 16 L", "Endüstriyel Kimyasal", "teneke", 30, 780, "Sentetik ve selülozik boyalar için inceltici.", [["Yoğunluk", "0,86 g/cm³"], ["Ambalaj", "16 L teneke"]]],
    ],
    reviews: [[5, "Renk tutarlılığı çok iyi, partiler arası fark yok."], [5, "Teslimat söz verilen günde yapıldı, teknik destek ilgiliydi."], [4, "Fiyat/performans iyi, ambalaj biraz daha sağlam olabilir."], [5, "Epoksi kaplama fabrikamızda 2 yıldır sorunsuz."], [4, "Numune süreci hızlıydı."]],
  },
  {
    name: "Ahşap Ofis Mobilya Ltd. (Demo)", email: "ahsapofis@demo.isagi.local", city: "Kayseri", main: "Mobilya", premium: false, regions: ["İç Anadolu", "Marmara", "Ege"],
    desc: "Kurumsal ofis mobilyası, toplantı masaları ve otel mobilyası üretimi. Projeye özel ölçü ve renk seçenekleri.",
    products: [
      ["Ergonomik Ofis Koltuğu", "Ofis Mobilyası", "adet", 10, 3450, "Bel destekli, ayarlanabilir kolçaklı, file sırtlı ofis koltuğu.", [["Garanti", "3 yıl"], ["Taşıma kapasitesi", "120 kg"], ["Renk", "Siyah, gri"]]],
      ["Çalışma Masası 160x80 cm", "Ofis Mobilyası", "adet", 5, 5200, "Melamin kaplı, kablo kanallı, metal ayaklı çalışma masası.", [["Malzeme", "25 mm MDF + metal"], ["Renk", "Ceviz, beyaz"]]],
      ["Otel Odası Mobilya Seti", "Otel Mobilyası", "takım", 10, 28500, "Yatak başlığı, komodin, dolap ve çalışma masasından oluşan set.", [["Malzeme", "E1 sınıfı MDF"], ["Teslim", "Montajlı"]]],
    ],
    reviews: [[4, "Koltuklar kaliteli, montaj ekibi işini iyi yaptı."], [5, "Otel projemiz için ölçüye özel üretim yaptılar, çok memnunuz."], [3, "Ürün güzel ama teslimat bir hafta gecikti."], [4, "Masaların işçiliği temiz."]],
  },
  {
    name: "Yayla Süt Ürünleri A.Ş. (Demo)", email: "yaylasut@demo.isagi.local", city: "Balıkesir", main: "Gıda", premium: true, regions: ["Marmara", "Ege", "İç Anadolu"],
    desc: "Günlük süt, peynir ve tereyağı üretimi. Soğuk zincir dağıtım ağı ile HORECA ve market tedariki.",
    products: [
      ["Tam Yağlı Beyaz Peynir 17 kg Teneke", "Süt Ürünleri", "teneke", 10, 2650, "Olgunlaştırılmış, inek sütünden tam yağlı beyaz peynir.", [["Raf ömrü", "12 ay (+4°C)"], ["Sertifika", "Helal, ISO 22000"]]],
      ["Kaşar Peyniri 2 kg Blok", "Süt Ürünleri", "blok", 20, 640, "Pizza ve tost için eriyebilir taze kaşar.", [["Raf ömrü", "6 ay"], ["Soğuk zincir", "+2/+6°C"]]],
      ["Tereyağı 1 kg (Endüstriyel)", "Süt Ürünleri", "paket", 50, 410, "Pastane ve restoranlar için %82 yağlı tereyağı.", [["Yağ oranı", "%82"], ["Ambalaj", "1 kg folyo"]]],
      ["Süzme Yoğurt 10 kg Kova", "Süt Ürünleri", "kova", 20, 980, "Yoğun kıvamlı, katkısız süzme yoğurt.", [["Raf ömrü", "21 gün"]]],
    ],
    reviews: [[5, "Peynir lezzeti ve kıvamı restoranlarımızda çok beğeniliyor."], [5, "Soğuk zincire tam uyuyorlar, hiç bozuk ürün gelmedi."], [4, "Fiyatlar piyasa ortalamasında, kalite yüksek."], [5, "Haftalık düzenli sevkiyatta hiç aksama olmadı."], [5, "Tereyağı pastane üretimimizde çok başarılı."], [4, "Sipariş takibi ve iletişim iyi."]],
  },
  {
    name: "Ege Plastik Ambalaj (Demo)", email: "egeplastik@demo.isagi.local", city: "Manisa", main: "Ambalaj", premium: false, regions: ["Ege", "Marmara", "Akdeniz"],
    desc: "Gıdaya uygun plastik kap, kapak ve PET şişe üretimi. Logo baskı ve özel kalıp hizmeti.",
    products: [
      ["Sızdırmaz Plastik Saklama Kabı 1000 ml", "Plastik Ambalaj", "adet", 1000, 3.9, "Gıdaya uygun PP, mikrodalgaya uygun, kapaklı paket servis kabı.", [["Malzeme", "PP"], ["Kapak", "Dahil"]]],
      ["PET Şişe 500 ml (Kapaklı)", "Plastik Ambalaj", "adet", 5000, 2.15, "Su ve içecek dolumu için şeffaf PET şişe.", [["Ağız çapı", "28 mm"], ["Renk", "Şeffaf"]]],
      ["Sızdırmaz Sos Kabı 50 ml", "Plastik Ambalaj", "adet", 10000, 0.42, "Menteşeli kapaklı, paket servis için sos kabı.", [["Malzeme", "PP"]]],
    ],
    reviews: [[4, "Kaplar sağlam, kapaklar iyi kapanıyor."], [4, "Logo baskı kalitesi beklediğimizden iyi çıktı."], [3, "Minimum sipariş miktarı küçük işletmeler için yüksek."], [5, "Fiyatları rakiplere göre uygun, teslimat hızlı."]],
  },
];

async function main() {
  let pw = process.env.DEMO_PASSWORD;
  // Yerel kurulumda seed'in ürettiği şifre .demo-credentials.txt dosyasından okunur
  if (!pw && fs.existsSync(".demo-credentials.txt")) pw = fs.readFileSync(".demo-credentials.txt", "utf8").match(/personel@demo\.isagi\.local \/ (\S+)/)?.[1];
  if (!pw) {
    console.log("[demo-extra] DEMO_PASSWORD tanımlı değil; atlandı.");
    return;
  }
  const hash = await bcrypt.hash(pw, 10);
  const pkgStd = await db.package.findFirst({ where: { slug: "toptanci-standart" } });
  const pkgPrem = await db.package.findFirst({ where: { slug: "toptanci-premium" } });
  const pkgBuyerPrem = await db.package.findFirst({ where: { slug: "firma-premium" } });
  if (!pkgStd || !pkgPrem || !pkgBuyerPrem) {
    console.log("[demo-extra] Paketler bulunamadı (önce seed çalıştırılmalı); atlandı.");
    return;
  }
  const buyers = await db.company.findMany({ where: { type: "BUYER", status: "APPROVED", isDemo: true }, orderBy: { no: "asc" }, take: 8 });
  const admin = await db.user.findFirst({ where: { role: "SUPER_ADMIN" } });

  for (const s of SUPPLIERS) {
    const slug = slugify(s.name);
    if (await db.company.findUnique({ where: { slug } })) {
      console.log(`[demo-extra] ${s.name} zaten var.`);
      continue;
    }
    const main = await db.category.findFirst({ where: { name: s.main, parentId: null } });
    if (!main) continue;
    const pkg = s.premium ? pkgPrem : pkgStd;
    const since = ago(120);
    const c = await db.company.create({
      data: {
        type: "SUPPLIER", name: s.name, slug, taxNumber: String(5000000000 + Math.floor(Math.random() * 999999999)), taxOffice: `${s.city} Vergi Dairesi`, city: s.city,
        description: s.desc, sectors: [s.main], serviceRegions: s.regions, phone: "0850 000 00 00", foundedYear: 1995 + Math.floor(Math.random() * 20), employeeCount: "50-249",
        status: "APPROVED", approvedAt: since, isDemo: true, isPremium: s.premium, profileViews: 300 + Math.floor(Math.random() * 1500), createdAt: since,
        statusHistory: { create: [{ toStatus: "NEW", note: "Kayıt oluşturuldu", actorName: "Sistem", createdAt: since }, { fromStatus: "NEW", toStatus: "APPROVED", note: "Belgeler doğrulandı", actorName: "Platform Sahibi", createdAt: since }] },
        users: { create: { email: s.email, name: `${s.name.replace(" (Demo)", "")} Yetkilisi (Demo)`, passwordHash: hash, role: "SUPPLIER_OWNER" } },
        subscriptions: { create: { packageId: pkg.id, status: "ACTIVE", billingCycle: "MONTHLY", monthlyFeeAmount: pkg.monthlyFee, periodFeeAmount: pkg.monthlyFee, setupFeeAmount: 0, setupFeePaid: true, startDate: ago(90), nextBillingDate: ago(-20), createdAt: since } },
        transactions: { create: [{ type: "BALANCE_TOPUP", amount: 10000, status: "COMPLETED", description: "Havale ile bakiye yükleme", reference: "EFT-DEMO", processedAt: ago(90), processedById: admin?.id, createdAt: ago(90) }, { type: "SUBSCRIPTION", amount: 0, revenue: pkg.monthlyFee, affectsBalance: false, status: "COMPLETED", description: `${pkg.name} aylık üyelik (havale)`, processedAt: ago(90), createdAt: ago(90) }] },
      },
    });
    const prodIds: { id: string; name: string; unit: string; price: number; moq: number }[] = [];
    for (const [name, sub, unit, moq, price, desc, specs] of s.products) {
      const subCat = await db.category.findFirst({ where: { name: sub, parentId: main.id } });
      if (!subCat) continue;
      const p = await db.product.create({
        data: {
          supplierId: c.id, categoryId: subCat.id, name: `${name} (Demo)`, description: desc, unit, moq, stock: moq * 120, regions: s.regions, isDemo: true, views: 80 + Math.floor(Math.random() * 700),
          specs: specs.map(([key, value]) => ({ key, value })), createdAt: ago(100),
          priceTiers: { create: [{ minQty: moq, unitPrice: price }, { minQty: moq * 5, unitPrice: Math.round(price * 0.94 * 100) / 100 }, { minQty: moq * 10, unitPrice: Math.round(price * 0.88 * 100) / 100 }] },
        },
      });
      prodIds.push({ id: p.id, name: p.name, unit, price, moq });
    }
    // Tamamlanmış siparişler + değerlendirmeler
    for (const [i, [rating, comment]] of s.reviews.entries()) {
      const buyer = buyers[i % buyers.length];
      const p = prodIds[i % prodIds.length];
      if (!buyer || !p) continue;
      const qty = p.moq * (2 + (i % 4));
      const at = ago(80 - i * 12);
      const o = await db.order.create({
        data: {
          buyerId: buyer.id, supplierId: c.id, productId: p.id, productName: p.name, quantity: qty, unit: p.unit, unitPrice: p.price, totalAmount: Math.round(p.price * qty * 100) / 100,
          deliveryAddress: "Demo adres", estimatedDelivery: new Date(at.getTime() + 10 * DAY), paymentTerms: "30 gün vadeli", status: "COMPLETED", createdAt: at,
          events: { create: [{ status: "CREATED", actorName: "Alıcı", createdAt: at }, { status: "APPROVED", actorName: "Tedarikçi", createdAt: new Date(at.getTime() + DAY) }, { status: "SHIPPED", actorName: "Tedarikçi", createdAt: new Date(at.getTime() + 4 * DAY) }, { status: "COMPLETED", actorName: "Alıcı", createdAt: new Date(at.getTime() + 8 * DAY) }] },
        },
      });
      await db.review.create({ data: { orderId: o.id, buyerId: buyer.id, supplierId: c.id, rating, comment, createdAt: new Date(at.getTime() + 9 * DAY) } });
    }
    const agg = await db.review.aggregate({ where: { supplierId: c.id }, _avg: { rating: true }, _count: true });
    await db.company.update({ where: { id: c.id }, data: { rating: agg._avg.rating ?? 0, ratingCount: agg._count } });
    console.log(`[demo-extra] ${s.name} eklendi (${prodIds.length} ürün, ${agg._count} değerlendirme).`);
  }

  // Demo hesaplarının şifresini DEMO_PASSWORD ile eşitle ve kilitleri aç (yalnızca demo alan adları)
  const demoUsers = await db.user.findMany({ where: { OR: [{ email: { endsWith: "@demo.isagi.local" } }, { email: "deneme@isagi.local" }] } });
  for (const u of demoUsers)
    if (!(await bcrypt.compare(pw, u.passwordHash)) || u.lockedUntil || u.failedLogins)
      await db.user.update({ where: { id: u.id }, data: { passwordHash: hash, failedLogins: 0, lockedUntil: null } });
  // Süper Admin şifresi yalnızca SUPER_ADMIN_SYNC=1 ise ortam değişkeniyle eşitlenir (demo ortamı için)
  if (process.env.SUPER_ADMIN_SYNC === "1" && process.env.SUPER_ADMIN_PASSWORD) {
    const sa = await db.user.findFirst({ where: { role: "SUPER_ADMIN" } });
    if (sa && (!(await bcrypt.compare(process.env.SUPER_ADMIN_PASSWORD, sa.passwordHash)) || sa.lockedUntil))
      await db.user.update({ where: { id: sa.id }, data: { passwordHash: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 10), failedLogins: 0, lockedUntil: null } });
  }

  // Kullanıcının deneme amaçlı kullanacağı alıcı firma
  const trialSlug = "deneme-alici-firma-demo";
  if (!(await db.company.findUnique({ where: { slug: trialSlug } }))) {
    await db.company.create({
      data: {
        type: "BUYER", name: "Deneme Alıcı Firma (Demo)", slug: trialSlug, taxNumber: "1111111111", taxOffice: "İstanbul Vergi Dairesi", city: "İstanbul",
        address: "Deneme Mah. Test Cad. No:1 Şişli / İstanbul (Demo adres)", description: "Platformu denemek için oluşturulmuş alıcı firma hesabı.",
        sectors: ["Gıda", "Ambalaj", "Kimya", "Mobilya"], status: "APPROVED", approvedAt: new Date(), isDemo: true, isPremium: true,
        statusHistory: { create: [{ toStatus: "APPROVED", note: "Deneme hesabı olarak onaylandı", actorName: "Sistem" }] },
        users: { create: { email: "deneme@isagi.local", name: "Deneme Kullanıcısı", passwordHash: hash, role: "BUYER_OWNER", title: "Satın Alma" } },
        subscriptions: { create: { packageId: pkgBuyerPrem.id, status: "TRIALING", trialEndsAt: new Date(Date.now() + 30 * DAY), billingCycle: "MONTHLY", monthlyFeeAmount: pkgBuyerPrem.monthlyFee, periodFeeAmount: pkgBuyerPrem.monthlyFee, setupFeeAmount: 0, setupFeePaid: true } },
        notifications: { create: { title: "ISAGI'ye hoş geldiniz", body: "Ürün Ara sayfasından ürün bulup “Teklif iste” ile toptancılardan fiyat alabilirsiniz.", link: "/firma/urunler" } },
      },
    });
    console.log("[demo-extra] Deneme alıcı firma oluşturuldu: deneme@isagi.local");
  }
}

main()
  .catch((e) => {
    console.error("[demo-extra] hata", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
