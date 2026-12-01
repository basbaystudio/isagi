/**
 * ISAGI uçtan uca test senaryosu (gerçek tarayıcı + gerçek veritabanı).
 * Önkoşul: uygulama çalışıyor olmalı (npm run dev veya npm start) ve demo verisi yüklenmiş olmalı (npm run db:seed).
 * Çalıştırma: npm run test:e2e   (BASE_URL ile farklı adres verilebilir)
 */
import { chromium, type Page, type Browser } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { login } from "./visit";

const BASE = process.env.BASE_URL || "http://localhost:3000/isagi";
const stamp = Date.now().toString().slice(-7);
const PW = "TestSifre2026x";
let passed = 0;
const failures: string[] = [];

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`✗ ${name}\n    ${(e as Error).message.split("\n").slice(0, 4).join("\n    ")}`);
  }
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "isagi-e2e-"));
const pdf = path.join(tmp, "vergi-levhasi.pdf");
fs.writeFileSync(pdf, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const fakePdf = path.join(tmp, "zararli.pdf");
fs.writeFileSync(fakePdf, "<html><script>alert(1)</script></html>");

async function toast(page: Page, text?: string | RegExp) {
  const loc = page.locator('[role="status"],[role="alert"]').filter({ hasText: text ?? /./ }).last();
  await loc.waitFor({ timeout: 20000 });
  return (await loc.innerText()).trim();
}

/** ActionButton: butona tıklar, varsa onay penceresini doldurup gönderir. */
async function act(page: Page, label: string | RegExp, reason?: string) {
  await page.getByRole("button", { name: label }).first().click();
  const dlg = page.locator("dialog[open]");
  const opened = await dlg.waitFor({ state: "visible", timeout: 2500 }).then(() => true).catch(() => false);
  if (opened) {
    if (reason !== undefined && (await dlg.locator('textarea[name="reason"]').count())) await dlg.locator('textarea[name="reason"]').fill(reason);
    await dlg.locator('button[type="submit"]').click();
  }
}

async function newCtx(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  return ctx.newPage();
}

async function register(page: Page, type: "BUYER" | "SUPPLIER", name: string, email: string) {
  await page.goto(`${BASE}/kayit`);
  await page.locator(`label:has(input[name="type"][value="${type}"])`).click();
  await page.getByRole("button", { name: /Yıllık/ }).click();
  await page.locator('label:has(input[name="packageId"])').last().click(); // Premium paket
  await page.fill('input[name="companyName"]', name);
  await page.fill('input[name="taxNumber"]', String(4000000000 + Number(stamp) + (type === "BUYER" ? 1 : 2)));
  await page.fill('input[name="taxOffice"]', "Kadıköy");
  await page.selectOption('select[name="city"]', "İstanbul");
  await page.locator('input[name="sectors[]"]').first().check();
  await page.fill('input[name="name"]', "Test Yetkilisi");
  await page.fill('input[name="phone"]', "0532 000 00 00");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', PW);
  await page.fill('input[name="passwordConfirm"]', PW);
  await page.check('input[name="kvkk"]');
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/profil/, { timeout: 30000 });
}

async function main() {
  const browser = await chromium.launch();
  const buyer = await newCtx(browser);
  const supplier = await newCtx(browser);
  const admin = await newCtx(browser);
  const buyerName = `E2E Alıcı ${stamp}`;
  const supplierName = `E2E Tedarikçi ${stamp}`;
  const productName = `E2E Test Ürünü ${stamp}`;
  const tenderTitle = `E2E İhale ${stamp}`;
  let orderUrl = "";
  let privateDocUrl = "";

  // ───── Kayıt ve doğrulama
  await step("Form doğrulama: istemci tarafı hatalar gösteriliyor", async () => {
    await buyer.goto(`${BASE}/kayit?tur=BUYER`);
    await buyer.fill('input[name="email"]', "gecersiz");
    await buyer.click('button[type="submit"]');
    await buyer.getByText("Geçerli bir e-posta adresi girin.").waitFor({ timeout: 5000 });
  });
  await step("Alıcı firma kayıt olabiliyor", () => register(buyer, "BUYER", buyerName, `e2e.alici.${stamp}@test.local`));
  await step("Doğrulanmamış alıcı teklif talebi gönderemiyor (sunucu kontrolü)", async () => {
    await buyer.goto(`${BASE}/firma/teklif-talepleri/yeni`);
    await buyer.getByText("firmanızın doğrulanmış olması gerekir").first().waitFor();
  });
  await step("Sahte PDF (içerik imzası uyuşmayan) reddediliyor", async () => {
    await buyer.goto(`${BASE}/firma/profil`);
    await buyer.setInputFiles('input[name="file"]', fakePdf);
    await buyer.getByRole("button", { name: "Belge yükle" }).click();
    const t = await toast(buyer, /desteklenmeyen/);
    assert(t.includes("desteklenmeyen"), t);
  });
  await step("Alıcı belge yükleyip incelemeye gönderiyor", async () => {
    await buyer.setInputFiles('input[name="file"]', pdf);
    await buyer.getByRole("button", { name: "Belge yükle" }).click();
    await toast(buyer, "Belge yüklendi");
    await buyer.reload();
    privateDocUrl = (await buyer.locator('a[href*="/api/files/"]').first().getAttribute("href"))!;
    await act(buyer, "Belgeleri incelemeye gönder");
    await toast(buyer, "incelemeye gönderildi");
  });
  await step("Tedarikçi kayıt olup belge gönderiyor", async () => {
    await register(supplier, "SUPPLIER", supplierName, `e2e.tedarikci.${stamp}@test.local`);
    await supplier.setInputFiles('input[name="file"]', pdf);
    await supplier.getByRole("button", { name: "Belge yükle" }).click();
    await toast(supplier, "Belge yüklendi");
    await act(supplier, "Belgeleri incelemeye gönder");
    await toast(supplier, "incelemeye gönderildi");
  });
  await step("Kullanıcı kendi rol paneline yönlendiriliyor (alıcı → /admin engelli)", async () => {
    await buyer.goto(`${BASE}/admin`);
    assert(!buyer.url().includes("/admin") || buyer.url().includes("/admin/giris"), `beklenmeyen: ${buyer.url()}`);
    await buyer.goto(`${BASE}/toptanci`);
    assert(buyer.url().includes("/firma"), `alıcı tedarikçi paneline girdi: ${buyer.url()}`);
  });
  await step("Firma girişi portalı tedarikçi hesabını reddediyor", async () => {
    const p = await newCtx(browser);
    await p.goto(`${BASE}/giris?tur=firma`);
    await p.fill('input[name="email"]', `e2e.tedarikci.${stamp}@test.local`);
    await p.fill('input[name="password"]', PW);
    await p.click('button[type="submit"]');
    await toast(p, /Toptancı Girişi/);
    await p.close();
  });

  await step("Admin doğrulama talebini görüp firmaları onaylıyor", async () => {
    await login(admin, "admin");
    for (const name of [buyerName, supplierName]) {
      await admin.goto(`${BASE}/admin/dogrulama?q=${encodeURIComponent(name)}`);
      await admin.getByRole("link", { name }).click();
      await admin.getByText("vergi-levhasi.pdf").waitFor();
      await act(admin, "Onayla", "Belgeler uygun");
      await toast(admin, "Onaylandı");
    }
  });
  await step("Admin firma belgesini görüntüleyebiliyor (yetkili erişim)", async () => {
    const r = await admin.request.get(`${BASE.replace(/\/isagi$/, "")}${privateDocUrl}`);
    assert(r.status() === 200 && (r.headers()["content-type"] ?? "").includes("pdf"), `status ${r.status()}`);
  });

  // ───── Ürün
  await step("Tedarikçi kademeli fiyatlı ürün ekliyor", async () => {
    await supplier.goto(`${BASE}/toptanci/urunler/yeni`);
    await supplier.fill('input[name="name"]', productName);
    await supplier.selectOption('select[name="categoryId"]', { index: 1 });
    await supplier.fill('textarea[name="description"]', "Uçtan uca test için oluşturulmuş, gerçek olmayan örnek ürün açıklaması.");
    await supplier.fill('input[name="stock"]', "5000");
    await supplier.fill('input[name="moq"]', "100");
    const prices = supplier.locator('input[name="tierPrice[]"]');
    await prices.nth(0).fill("50");
    await prices.nth(1).fill("45");
    await prices.nth(2).fill("40");
    await supplier.locator('input[name="specKey[]"]').first().fill("Malzeme");
    await supplier.locator('input[name="specValue[]"]').first().fill("Polipropilen");
    await supplier.getByRole("button", { name: "Ürünü kaydet" }).click();
    await supplier.waitForURL(/\/toptanci\/urunler\/c/, { timeout: 30000 });
  });

  await step("Kayıtta seçilen Premium paket ücretsiz deneme olarak başlıyor", async () => {
    await buyer.goto(`${BASE}/firma/uyelik`);
    await buyer.getByText(/Ücretsiz deneme: \d+ gün kaldı/).waitFor();
    await buyer.getByText("Firma Premium").first().waitFor();
    await buyer.getByText("Yıllık").first().waitFor();
  });
  await step("Fiyatlandırma sayfası üyelik ve işlem ücreti tablolarını gösteriyor", async () => {
    const p = await newCtx(browser);
    await p.goto(`${BASE}/fiyatlandirma`);
    for (const t of ["Firma Standart", "Firma Premium", "Toptancı Standart", "Toptancı Premium", "₺149", "₺7.990", "₺9.990", "İhaleye teklif verme"]) await p.getByText(t).first().waitFor();
    await p.close();
  });
  await step("Giriş yapmamış ziyaretçi toptancı listesini göremiyor", async () => {
    const anon = await (await browser.newContext()).newPage();
    await anon.goto(`${BASE}/firma/tedarikciler`);
    assert(anon.url().includes("/giris"), anon.url());
    await anon.close();
  });
  await step("Yazım hatalı aramada en yakın ürünler bulunuyor (\"mercimke\", \"salca\")", async () => {
    await buyer.goto(`${BASE}/firma/urunler?q=mercimke`);
    await buyer.getByText("birebir eşleşme bulunamadı").waitFor();
    await buyer.getByText(/Kırmızı Mercimek/).first().waitFor();
    await buyer.goto(`${BASE}/firma/urunler?q=salca`);
    await buyer.getByText(/Domates Salçası/).first().waitFor();
  });
  await step("Firma adıyla arama: hem ürün sayfasında eşleşen toptancılar hem firma listesi", async () => {
    await buyer.goto(`${BASE}/firma/urunler?q=anadolu%20gida`);
    await buyer.getByText("Eşleşen toptancılar").waitFor();
    await buyer.goto(`${BASE}/firma/tedarikciler?q=anadolu%20gda`);
    await buyer.getByText(/Anadolu Gıda Üretim/).first().waitFor();
  });

  // ───── Teklif süreci
  await step("Alıcı ürünü arayıp buluyor", async () => {
    await buyer.goto(`${BASE}/firma/urunler?q=${encodeURIComponent(productName)}`);
    await buyer.getByText(productName).first().click();
    await buyer.getByText("Kademeli fiyatlandırma").waitFor();
    await buyer.getByText("₺40,00").waitFor();
  });
  await step("Alıcı teklif talebi gönderiyor", async () => {
    await buyer.getByRole("link", { name: "Teklif iste" }).click();
    await buyer.fill('input[name="quantity"]', "1000");
    await buyer.click('button[type="submit"]');
    await buyer.waitForURL(/teklif-talepleri\/c/);
    await buyer.getByText("Tedarikçinin teklifi bekleniyor").waitFor();
  });
  await step("Talep tedarikçi paneline düşüyor ve tedarikçi teklif veriyor", async () => {
    await supplier.goto(`${BASE}/toptanci/teklif-talepleri?q=${encodeURIComponent(buyerName)}`);
    await supplier.getByRole("link", { name: new RegExp(productName.replace(/[()]/g, ".")) }).first().click();
    await supplier.fill('input[name="unitPrice"]', "39.5");
    await supplier.fill('input[name="paymentTerms"]', "30 gün vadeli");
    await supplier.getByRole("button", { name: "Teklifi gönder" }).click();
    await toast(supplier, "alıcıya gönderildi");
  });
  await step("Alıcı teklifi görüp kabul ediyor", async () => {
    await buyer.reload();
    await buyer.getByText("₺39.500,00").waitFor();
    await act(buyer, "Teklifi kabul et");
    await toast(buyer, "Teklif kabul edildi");
  });
  await step("Kabul edilen teklif siparişe dönüştürülüyor", async () => {
    await buyer.reload();
    await buyer.getByRole("link", { name: "Siparişe dönüştür" }).click();
    await buyer.fill('textarea[name="deliveryAddress"]', "Test Mah. Deneme Cad. No:1 Kadıköy İstanbul");
    await buyer.getByRole("button", { name: "Siparişi oluştur" }).click();
    await buyer.waitForURL(/\/firma\/siparisler\/c/);
    orderUrl = new URL(buyer.url()).pathname.replace(/^\/isagi/, "");
    await buyer.getByText("Onay bekliyor").first().waitFor();
  });
  await step("Tedarikçi siparişi onaylayıp kargoya veriyor, teslim ediyor", async () => {
    await supplier.goto(`${BASE}${orderUrl.replace("/firma/", "/toptanci/")}`);
    await act(supplier, "Siparişi onayla");
    await toast(supplier, "Onaylandı");
    await supplier.reload();
    await act(supplier, "Hazırlanıyor");
    await toast(supplier, "Hazırlanıyor");
    await supplier.reload();
    await act(supplier, "Kargoya verildi", "Test Kargo – 123456789");
    await toast(supplier, "Kargoya verildi");
    await supplier.reload();
    await act(supplier, "Teslim edildi");
    await toast(supplier, "Teslim edildi");
  });
  await step("Alıcı siparişi tamamlayıp değerlendiriyor (puan tedarikçiye yansıyor)", async () => {
    await buyer.reload();
    await act(buyer, "Teslim aldım, tamamla");
    await toast(buyer, "Tamamlandı");
    await buyer.reload();
    await buyer.getByRole("button", { name: "Değerlendirmeyi gönder" }).click();
    await toast(buyer, "Değerlendirmeniz kaydedildi");
  });

  // ───── Numune
  await step("Alıcı numune talep ediyor, tedarikçi onaylıyor", async () => {
    await buyer.goto(`${BASE}/firma/urunler?q=${encodeURIComponent(productName)}`);
    await buyer.getByText(productName).first().click();
    await buyer.getByRole("button", { name: "Numune talep et" }).click();
    await buyer.locator('dialog textarea[name="address"]').fill("Test Mah. Deneme Cad. No:1 İstanbul");
    await buyer.locator('dialog button[type="submit"]').click();
    await buyer.waitForURL(/\/firma\/numuneler\/c/);
    const sampleUrl = new URL(buyer.url()).pathname.replace(/^\/isagi/, "").replace("/firma/", "/toptanci/");
    await supplier.goto(`${BASE}${sampleUrl}`);
    await act(supplier, "Onayla", "Yarın kargoya verilecek");
    await toast(supplier, "Onaylandı");
  });

  // ───── İhale (toptancı açar, alıcı teklif verir)
  let tpath = "";
  await step("Toptancı ihale açıyor", async () => {
    await supplier.goto(`${BASE}/toptanci/ihaleler/yeni`);
    await supplier.fill('input[name="title"]', tenderTitle);
    await supplier.selectOption('select[name="categoryId"]', { index: 1 });
    await supplier.fill('textarea[name="description"]', "Uçtan uca test için kapalı teklif usulü satış ihalesi açıklaması.");
    await supplier.fill('input[name="quantity"]', "500");
    await supplier.fill('input[name="startPrice"]', "100");
    await supplier.fill('input[name="deadline"]', new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10));
    await supplier.fill('input[name="paymentTerms"]', "%50 peşin");
    await supplier.setInputFiles('input[name="attachments"]', pdf);
    await supplier.getByRole("button", { name: "İhaleyi yayınla" }).click();
    await supplier.waitForURL(/\/toptanci\/ihaleler\/c/);
    tpath = new URL(supplier.url()).pathname.replace(/^\/isagi/, "");
  });
  await step("Alıcı firma ihale açamıyor (sayfa ve menü yok)", async () => {
    const r = await buyer.goto(`${BASE}/firma/ihaleler/yeni`);
    assert(r?.status() === 404, `status ${r?.status()}`);
  });
  await step("Başlangıç fiyatının altındaki teklif reddediliyor", async () => {
    await buyer.goto(`${BASE}${tpath.replace("/toptanci/", "/firma/")}`);
    await buyer.fill('input[name="unitPrice"]', "90");
    await buyer.getByRole("button", { name: "Kapalı teklif ver" }).click();
    await toast(buyer, /başlangıç fiyatından/);
  });
  await step("Alıcı ihaleye kapalı teklif veriyor", async () => {
    await buyer.fill('input[name="unitPrice"]', "120");
    await buyer.fill('input[name="quantity"]', "300");
    await buyer.getByRole("button", { name: "Kapalı teklif ver" }).click();
    await toast(buyer, "kapalı zarf");
  });
  await step("Kapalı teklif: toptancı son tarihten önce fiyatı göremiyor", async () => {
    await supplier.reload();
    await supplier.getByText("Kapalı teklif").first().waitFor();
    assert((await supplier.getByText("₺120,00").count()) === 0, "fiyat erken göründü");
  });
  await step("Toptancı ihaleyi kapatıp kazananı gerekçeyle seçiyor", async () => {
    await act(supplier, "Teklife kapat");
    await toast(supplier, "teklife kapatıldı");
    await supplier.reload();
    await supplier.getByText("En yüksek fiyat otomatik olarak kazanmaz").waitFor();
    await act(supplier, "Kazanan seç", "Miktar ve ödeme koşulu uygun olduğu için seçildi.");
    await toast(supplier, "Kazanan teklif belirlendi");
  });
  await step("Kazanan alıcı ihale sonucunda siparişi oluşturuyor", async () => {
    await buyer.goto(`${BASE}${tpath.replace("/toptanci/", "/firma/")}`);
    await buyer.getByText("bu ihaleyi kazandınız").waitFor();
    await buyer.getByRole("link", { name: "Sipariş oluştur" }).click();
    await buyer.fill('textarea[name="deliveryAddress"]', "Test Mah. Deneme Cad. No:1 Kadıköy İstanbul");
    await buyer.getByRole("button", { name: "Siparişi oluştur" }).click();
    await buyer.waitForURL(/\/firma\/siparisler\/c/);
    await buyer.getByText("₺36.000,00").first().waitFor();
  });

  await step("Standart pakette işlem ücreti bakiyeden düşülüyor (ihaleye teklif 5 TL)", async () => {
    const p = await newCtx(browser);
    const creds = fs.readFileSync(".demo-credentials.txt", "utf8");
    const pw = creds.match(/alici@demo\.isagi\.local \/ (\S+)/)![1];
    await p.goto(`${BASE}/giris?tur=firma`);
    await p.fill('input[name="email"]', "alici2@demo.isagi.local"); // Firma Standart (aktif)
    await p.fill('input[name="password"]', pw);
    await Promise.all([p.waitForURL(/\/firma/), p.click('button[type="submit"]')]);
    await p.goto(`${BASE}/firma/ihaleler?q=oluklu`);
    await p.getByRole("link", { name: /Stok fazlası oluklu koli/ }).first().click();
    await p.fill('input[name="unitPrice"]', "12");
    await p.fill('input[name="quantity"]', "1000");
    await p.getByRole("button", { name: "Kapalı teklif ver" }).click();
    await toast(p, /İşlem ücreti ₺5,00 bakiyenizden düşüldü/);
    await p.goto(`${BASE}/firma/bakiye?tur=TRANSACTION_FEE`);
    await p.getByText("İhaleye teklif verme işlem ücreti (Firma Standart)").first().waitFor();
    await p.close();
  });
  await step("Kategori banner'ları ana sayfada ve alıcı panelinde görünüyor", async () => {
    const p = await newCtx(browser);
    await p.goto(BASE);
    assert((await p.locator('a[href*="/api/ads/"]').count()) >= 12, "ana sayfada 12 kategori banner'ı yok");
    await p.close();
    await buyer.goto(`${BASE}/firma/kategoriler`);
    assert((await buyer.locator('a[href*="/api/ads/"]').count()) >= 12, "kategoriler sayfasında banner yok");
  });

  // ───── Admin yönetimi
  await step("Admin paket fiyatını değiştiriyor ve fiyatlandırma sayfasına yansıyor", async () => {
    await admin.goto(`${BASE}/admin/paketler`);
    await admin.getByRole("button", { name: "Düzenle" }).first().click();
    await admin.locator('dialog input[name="monthlyFee"]').fill("2222");
    await admin.locator('dialog button[type="submit"]').click();
    await toast(admin, "Paket güncellendi");
    const p = await newCtx(browser);
    await p.goto(`${BASE}/fiyatlandirma`);
    await p.getByText("₺2.222").first().waitFor();
    await admin.goto(`${BASE}/admin/paketler`);
    await admin.getByRole("button", { name: "Düzenle" }).first().click();
    await admin.locator('dialog input[name="monthlyFee"]').fill("1999");
    await admin.locator('dialog button[type="submit"]').click();
    await toast(admin, "Paket güncellendi");
    await p.close();
  });
  await step("Admin bekleyen reklam başvurusunu onaylıyor", async () => {
    await admin.goto(`${BASE}/admin/reklam-onaylari`);
    await act(admin, "Onayla");
    await toast(admin, /Reklam onaylandı|bakiyesi yetersiz|müsait değil/);
  });
  await step("Admin risk seviyesini gerekçeyle değiştiriyor", async () => {
    await admin.goto(`${BASE}/admin/risk?q=${encodeURIComponent(buyerName)}`);
    await admin.getByRole("link", { name: "Değerlendir" }).first().click();
    await admin.selectOption('select[name="newLevel"]', "UNDER_REVIEW");
    await admin.fill('textarea[name="reason"]', "Uçtan uca test: inceleme amaçlı geçici olarak işaretlendi.");
    await admin.getByRole("button", { name: "Kaydet" }).click();
    await toast(admin, "Risk seviyesi güncellendi");
  });
  await step("İşlem kayıtlarında kritik işlemler görünüyor", async () => {
    await admin.goto(`${BASE}/admin/kayitlar?q=admin.risk.change`);
    await admin.getByText("admin.risk.change").first().waitFor();
  });

  // ───── Yetki ve veri izolasyonu
  await step("Başka firmanın siparişine erişim engelleniyor (404)", async () => {
    const other = await newCtx(browser);
    await login(other, "buyer"); // demo alıcı – farklı firma
    const r = await other.goto(`${BASE}${orderUrl}`);
    assert(r?.status() === 404, `status ${r?.status()}`);
    await other.close();
  });
  await step("Başka firmanın özel belgesine erişim engelleniyor (403) ve girişsiz erişim (401)", async () => {
    const r1 = await supplier.request.get(`${BASE.replace(/\/isagi$/, "")}${privateDocUrl}`);
    assert(r1.status() === 403, `tedarikçi status ${r1.status()}`);
    const anon = await browser.newContext();
    const r2 = await anon.request.get(`${BASE.replace(/\/isagi$/, "")}${privateDocUrl}`);
    assert(r2.status() === 401, `anonim status ${r2.status()}`);
    await anon.close();
  });
  await step("Yetkisi olmayan admin personeli finans sayfasına giremiyor", async () => {
    const staff = await newCtx(browser);
    await login(staff, "staff");
    await staff.goto(`${BASE}/admin/finans`);
    assert(staff.url().includes("/admin/yetkisiz"), staff.url());
    await staff.goto(`${BASE}/admin/personel`);
    assert(staff.url().includes("/admin/yetkisiz"), staff.url());
    await staff.close();
  });
  await step("Tedarikçi personeli yetkisi olmayan reklam sayfasına giremiyor", async () => {
    const p = await newCtx(browser);
    const creds = fs.readFileSync(".demo-credentials.txt", "utf8");
    const pw = creds.match(/tedarikci@demo\.isagi\.local \/ (\S+)/)![1];
    await p.goto(`${BASE}/giris?tur=toptanci`);
    await p.fill('input[name="email"]', "tedarikci.personel@demo.isagi.local");
    await p.fill('input[name="password"]', pw);
    await Promise.all([p.waitForURL(/\/toptanci/), p.click('button[type="submit"]')]);
    await p.goto(`${BASE}/toptanci/reklamlar`);
    assert(p.url().includes("/toptanci/yetkisiz"), p.url());
    await p.close();
  });
  await step("Askıya alınan firmanın oturumu sonlanıyor", async () => {
    await admin.goto(`${BASE}/admin/firmalar?q=${encodeURIComponent(buyerName)}`);
    await admin.getByRole("link", { name: buyerName }).click();
    await act(admin, "Askıya al", "Uçtan uca test askıya alma");
    await toast(admin, "Askıya alındı");
    await buyer.goto(`${BASE}/firma`);
    assert(buyer.url().includes("/giris"), buyer.url());
    await admin.reload();
    await act(admin, "Hesabı tekrar aktif et", "");
    await toast(admin, "Onaylandı");
  });

  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${passed} başarılı, ${failures.length} başarısız`);
  if (failures.length) {
    console.log("Başarısız adımlar:\n - " + failures.join("\n - "));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
