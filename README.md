# ISAGI — Türkiye'nin Güvenilir B2B Tedarik Platformu (MVP)

ISAGI; alıcı firmaları üretici, toptancı ve tedarikçilerle buluşturan, ürün arama, teklif, numune, ihale ve sipariş süreçlerini tek platformda yöneten bir B2B tedarik platformudur. Bu depo, **yatırımcı sunumuna hazır, çalışan bir MVP** içerir. Yatırım sonrasında profesyonel bir ekip tarafından genişletilmeye uygun, düzenli bir temel olarak tasarlanmıştır.

> Bu sürüm nihai ticari yazılım değildir. Entegre **olmayan** bileşenler aşağıda açıkça listelenmiştir ve arayüzde de belirtilir.

## Yayın adresleri

Uygulama `basePath` ile bir alt dizinde çalışır (varsayılan `/isagi`):

| Adres | İçerik |
|---|---|
| `https://dijispark.com/isagi` | Ana sayfa (sağ üstte **Firma Girişi** ve **Toptancı Girişi**) |
| `https://dijispark.com/isagi/fiyatlandirma` | Herkese açık fiyatlandırma |
| `https://dijispark.com/isagi/kayit` | Firma / toptancı başvurusu |
| `https://dijispark.com/isagi/firma` | **Alıcı Firma Paneli** (giriş: `/isagi/giris?tur=firma`) |
| `https://dijispark.com/isagi/toptanci` | **Toptancı (Tedarikçi) Paneli** (giriş: `/isagi/giris?tur=toptanci`) |
| `https://dijispark.com/isagi/admin` | **Süper Admin Paneli** (ayrı giriş: `/isagi/admin/giris`) |

Toptancılar, ürünler ve firma bilgileri **yalnızca giriş yapmış firmalara** görünür. Herkese açık sayfalarda sadece toplam sayılar, kategoriler ve fiyatlandırma yer alır.

## Teknoloji

- **Next.js 15** (App Router, Server Components, Server Actions) + **TypeScript**
- **Tailwind CSS 4**
- **PostgreSQL 16** + **Prisma ORM 6**, bulanık arama için `pg_trgm`
- Kimlik doğrulama: bcrypt ile şifre özeti ve veritabanında tutulan oturumlar (httpOnly çerez, SHA-256 ile özetlenmiş token). 5 hatalı denemede 15 dakika hesap kilidi.
- Doğrulama: **Zod** şemaları, aynı şema hem istemcide hem sunucuda çalışır (`src/lib/forms.ts`).
- Grafikler: Recharts

## Kurulum (geliştirme)

```bash
cp .env.example .env               # DATABASE_URL ve diğer değişkenleri düzenleyin
npm install
npx prisma migrate deploy          # şemayı ve arama fonksiyonlarını oluşturur
npm run db:seed                    # demo verisi (veritabanını SİLER ve yeniden doldurur)
npm run dev                        # http://localhost:3000/isagi
```

Demo hesapların şifreleri **kaynak kodda tutulmaz**. Seed, şifreleri `SUPER_ADMIN_PASSWORD` ve `DEMO_PASSWORD` ortam değişkenlerinden alır. Bu değişkenler boşsa güçlü rastgele şifreler üretilir ve yalnızca `.demo-credentials.txt` dosyasına yazılır (git'e dahil edilmez, 0600 izinli).

| Rol | E-posta |
|---|---|
| Süper Admin | `SUPER_ADMIN_EMAIL` (varsayılan `owner@isagi.local`) |
| Admin personeli (kısıtlı yetki) | `personel@demo.isagi.local` |
| Alıcı firma sahibi (Firma Premium) | `alici@demo.isagi.local` |
| Alıcı firma personeli | `alici.personel@demo.isagi.local` |
| Tedarikçi sahibi (Toptancı Premium) | `tedarikci@demo.isagi.local` |
| Tedarikçi personeli | `tedarikci.personel@demo.isagi.local` |
| Diğer demo firmalar | `alici2..10@…`, `tedarikci2..10@…`, `basvuru1..4@…` (doğrulama bekleyen) |

## Vercel'de yayın

- Proje: Vercel **basbay-studio / isagi**, GitHub `basbaystudio/isagi` deposuna bağlıdır. Üretim dalına (`claude/isagi-b2b-mvp-lj85xt`) her gönderim otomatik yayınlanır.
- Veritabanı: Neon (`isagi-db`), `DATABASE_URL` ve `DATABASE_URL_UNPOOLED` Vercel tarafından tanımlanır.
- Dosyalar: özel (private) Vercel Blob deposu `isagi-files` (`BLOB_READ_WRITE_TOKEN`).
- Derleme komutu `vercel-build`: `prisma migrate deploy` → `prisma/bootstrap.ts` (veritabanı **boşsa** demo verisini yükler, doluysa dokunmaz) → `next build`.
- Ortam değişkenleri: `NEXT_PUBLIC_BASE_PATH=/isagi`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `DEMO_PASSWORD`.
- Kök adres (`/`) otomatik olarak `/isagi` yoluna yönlenir.

## Üretime alma — kendi sunucunuzda (alternatif)

```bash
# Sunucuda
export DATABASE_URL="postgresql://…"  STORAGE_DIR="/var/lib/isagi/uploads"  NEXT_PUBLIC_BASE_PATH="/isagi"
npm ci && npx prisma migrate deploy && npm run build
# İlk kurulumda demo verisi isteniyorsa (TÜM veriyi siler):
SEED_ALLOW=1 SUPER_ADMIN_EMAIL=… SUPER_ADMIN_PASSWORD=… npm run db:seed
PORT=3000 npm start
```

Nginx ters vekil örneği (basePath korunur, yol yeniden yazılmaz):

```nginx
location /isagi {
    proxy_pass         http://127.0.0.1:3000;
    proxy_set_header   Host $host;
    proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header   X-Forwarded-Proto $scheme;
    client_max_body_size 15m;
}
```

Üretimde oturum çerezleri `Secure` işaretlidir; site HTTPS üzerinden sunulmalıdır. `INSECURE_COOKIES=1` yalnızca yerel HTTP testleri içindir.

## Testler

Uygulama çalışırken (`npm run dev` veya `npm run build && npm start`):

```bash
npm run db:seed && npm run test:e2e   # 38 adımlı uçtan uca senaryo (gerçek tarayıcı + gerçek veritabanı)
npm run test:smoke                    # 4 rolün menüsündeki tüm sayfalar ve ilk detay sayfaları (~110 sayfa)
npm run typecheck
```

Uçtan uca senaryonun kapsadığı işlemler:

- Kayıt ve deneme süresinin başlaması, belge yükleme (sahte PDF reddi dahil), admin onayı.
- Ürün ekleme, yazım hatalı arama, teklif talebi, teklif, kabul, sipariş, kargo, teslim ve değerlendirme.
- Numune talebi, kapalı teklifli ihale ve gerekçeli kazanan seçimi.
- Standart pakette işlem ücretinin bakiyeden düşülmesi, paket fiyatı değişikliği, reklam onayı ve risk kaydı.
- Yetki ve veri izolasyonu: başka firmanın kaydı 404, özel belge 403 / 401, yetkisiz personel engeli, askıya alınan firmanın oturumunun düşmesi.

## Modüller (özet)

- **İhale modeli:** İhaleyi **toptancı** açar (satmak istediği ürün partisi); **alıcı firmalar** kapalı zarf teklif verir. Toptancı kazananı gerekçesiyle seçer (en yüksek fiyat otomatik kazanmaz), kazanan alıcı siparişi oluşturur. Alıcı firmalar ihale açamaz.
- **Kategori reklam banner'ları:** Her ana kategorinin üst banner'ı ISAGI ana sayfasında sektör kartının üstünde, alıcı panelinde Kategoriler sayfasında, kategori sayfasında ve o kategoride yapılan ürün aramasında gösterilir.
- **Alıcı Firma Paneli** (18 menü):
  - Ürün ve firma araması: yazım hatasına dayanıklı, kategori bazlı liste, sponsorlu ürünler.
  - Teklif talepleri, gelen teklifler, numune, sipariş ve ihaleler (kapalı teklif, çok kriterli karşılaştırma).
  - Mesajlar, favoriler, bildirimler, üyelik, bakiye, firma bilgileri ve doğrulama belgeleri, personel/yetki, destek ve şikâyet.
- **Toptancı Paneli** (19 menü):
  - Ürünler: kademeli fiyat, varyasyon, teknik özellik, görsel.
  - Teklif talepleri ve teklif verme, ihaleler ve katılım, numune ve sipariş akışları, müşteriler.
  - Reklam yönetimi; müsaitlik takvimli "Reklam Ver" başvurusu.
  - Bakiye, abonelik, firma profili ve personel, performans raporları (grafikler Premium pakette).
- **Süper Admin Paneli** (27 menü):
  - Genel bakış grafikleri; firma, tedarikçi ve kullanıcı yönetimi; personel ve yetkiler; doğrulama talepleri.
  - Ürün ve kategori yönetimi; teklif, numune, sipariş (uyuşmazlık çözümü) ve ihale yönetimi.
  - Şikâyetler; risk ve güven (sinyaller, gerekçeli seviye değişikliği, itiraz).
  - Üyelik paketleri, abonelikler, kurulum ücretleri, bakiye ve işlemler.
  - Reklam alanları, fiyatları, onayları ve performansı; finansal ve platform raporları.
  - Sistem ayarları, işlem kayıtları (audit log), destek talepleri.

## Ücretlendirme modeli (başlangıç değerleri, admin panelinden değiştirilebilir)

| Paket | Aylık | Yıllık |
|---|---|---|
| Firma Standart | 149 TL | 1.490 TL |
| Firma Premium | 799 TL | 7.990 TL |
| Toptancı Standart | 199 TL | 1.990 TL |
| Toptancı Premium | 999 TL | 9.990 TL |

| İşlem (deneme sonrası) | Standart | Premium |
|---|---|---|
| İhale oluşturma (toptancı) | 100 TL | 50 TL |
| İhaleye teklif verme (alıcı firma) | 5 TL | Ücretsiz |
| Normal teklif talebi oluşturma | Ücretsiz | Ücretsiz |
| Normal teklif verme | 5 TL | Ücretsiz |
| Sipariş oluşturma | 100 TL | Ücretsiz |

- Tüm paketlerde **30 günlük ücretsiz deneme** vardır; deneme süresince işlem ücreti alınmaz.
- Deneme bitince üyelik "ödeme bekliyor" durumuna geçer ve ticari işlemler üyelik aktifleşene kadar durur.
- İşlem ücretleri firma bakiyesinden düşülür ve "İşlem ücreti" geliri olarak raporlanır.
- **Premium paketlerin görünür farkları:**
  - "Premium Toptancı" ve "Premium Alıcı" rozetleri.
  - Premium toptancılar arama ve kategori sonuçlarında üstte yer alır.
  - Düşük veya sıfır işlem ücreti ve daha yüksek limitler.
  - Grafikli performans raporları.
- İlk istemde geçen 9.999 TL kurulum ücreti altyapısı korunmuştur. Paket bazında tanımlanabilir; yeni ücretlendirmede başlangıç değeri 0 TL'dir.

## Bu MVP'de bulunmayan / entegre edilmemiş bileşenler

| Bileşen | Durum |
|---|---|
| Online ödeme (sanal POS, iyzico vb.) | **Yok.** Üyelik ödemeleri ve bakiye yüklemeleri havale/EFT ile alınır, finans ekibi admin panelinden manuel onaylar. |
| Alıcı ile tedarikçi arasındaki ticari ödeme | Platform ödeme kuruluşu gibi çalışmaz; ödeme platform dışında yapılır, sipariş süreci kayıt ve koordinasyon amaçlıdır. |
| E-posta / SMS bildirimleri | **Yok.** Yalnızca panel içi bildirimler var. |
| E-fatura / e-arşiv | **Yok.** |
| Şifre sıfırlama e-postası | **Yok.** Admin "şifre sıfırla" ile tek seferlik geçici şifre üretir. |
| Nesne depolama (S3 vb.) | Dosyalar sunucu diskinde, `public` dışında tutulur ve yetki kontrollü uç noktadan sunulur. |
| Zamanlanmış görevler | Süre dolumları (teklif, ihale, deneme, reklam dönemi) istek sırasında en fazla dakikada bir işlenir. Üretimde cron önerilir. |

Ayrıntılı mimari, güvenlik ve yol haritası için: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
