# ISAGI MVP — Mimari ve Teknik Notlar

## 1. Dizin yapısı

```
prisma/
  schema.prisma          Veri modeli (tek kaynak)
  migrations/            SQL migration'ları (pg_trgm + normalize_tr() arama fonksiyonu dahil)
  seed.ts                Demo verisi (tüm kayıtlar "Demo" işaretli)
src/
  middleware.ts          İyimser oturum kontrolü (gerçek yetki kontrolü sunucuda)
  lib/                   Sunucu tarafı çekirdek
    auth.ts              Oturum, şifre, hesap kilidi, sayfa/işlem korumaları (requireBuyer/Supplier/Admin…)
    permissions.ts       Roller ve yetki anahtarları (admin + firma personeli)
    action.ts            Server Action sarmalayıcısı (hata yönetimi, Zod, flash mesaj)
    forms.ts             Zod şemaları — istemci ve sunucuda ortak
    audit.ts             İşlem kaydı (audit log) ve bildirimler
    storage.ts           Güvenli dosya yükleme (imza doğrulama, boyut sınırı, rastgele ad)
    fees.ts              İşlem ücretleri, ücretsiz deneme, Premium senkronizasyonu
    subscription.ts      Abonelik, bakiye, paket limitleri
    search.ts            Yazım hatasına dayanıklı ürün/firma araması
    ads.ts               Reklam müsaitlik takvimi, gösterim/tıklama kaydı
    risk.ts              Risk sinyalleri (otomatik karar vermez)
    maintenance.ts       Süre dolumlarına bağlı durum geçişleri
  server/                Server Actions (iş kuralları)
    auth-actions.ts, trade-actions.ts (teklif/numune/sipariş/mesaj), tender-actions.ts,
    catalog-actions.ts, company-actions.ts, admin-actions.ts
  components/            UI bileşenleri (shared/ altında iki panelde ortak sayfalar)
  app/
    page.tsx, fiyatlandirma, giris, kayit      Herkese açık sayfalar
    firma/…                                    Alıcı Firma Paneli
    toptanci/…                                 Toptancı Paneli
    admin/giris, admin/(panel)/…               Süper Admin Paneli (ayrı giriş ve görünüm)
    api/files/[id]                             Yetki kontrollü dosya sunumu
    api/ads/[id]/click                         Reklam tıklama kaydı + yönlendirme
tests/                   Playwright tabanlı uçtan uca ve duman testleri
```

## 2. Kimlik doğrulama ve yetkilendirme

- **Roller:** `SUPER_ADMIN`, `ADMIN_STAFF`, `BUYER_OWNER`, `BUYER_STAFF`, `SUPPLIER_OWNER`, `SUPPLIER_STAFF`.
- **Admin personeli** için yetki anahtarları `permissions.ts → ADMIN_PERMISSIONS` içinde tanımlıdır (ör. `companies.manage`, `risk.manage`, `finance.manage`). Personel hesaplarını yalnızca Süper Admin yönetir.
- **Firma personeli** yetkileri: alıcıda `rfq`, `samples`, `orders`, `tenders`, `messages`, `finance`; tedarikçide `products`, `quotes`, `ads` vb. Firma sahibi tüm yetkilere sahiptir. Firma bilgileri, personel, abonelik ve risk itirazı yalnızca sahibine açıktır.
- **Her sayfa** `requireBuyerPage` / `requireSupplierPage` / `requireAdminPage(perm)` çağırır. **Her Server Action** `requireBuyer` / `requireSupplier` / `requireAdmin(perm)` çağırır. Menüde gizlemek yalnızca kullanıcı deneyimi içindir.
- **Veri izolasyonu:** firma kayıtları her sorguda oturumdaki firmanın kimliğiyle filtrelenir (`where: { id, buyerId: u.company.id }` vb.). Başka firmanın kaydına erişim 404 döner.
- **Kapalı teklif:** alıcı sayfası diğer tekliflerin verisini hiç yüklemez. İhaleyi açan toptancı, teklifleri ihale "değerlendirme" aşamasına geçtikten sonra görür.
- **Risk kayıtları:** yalnızca `risk.view` / `risk.manage` yetkisi olan personel ve ilgili firmanın sahibi görebilir.
- **Askıya alma:** firmanın tüm oturumları silinir; askıdaki firma kullanıcıları giriş yapamaz.

## 3. Ticari süreçler ve durum makineleri

| Süreç | Durumlar | Kurallar |
|---|---|---|
| Teklif talebi | PENDING → QUOTED → ACCEPTED → CONVERTED · REJECTED · EXPIRED | Süre ayarı: Sistem Ayarları → "Teklif talebi geçerlilik süresi" |
| Teklif | SENT → ACCEPTED/REJECTED/EXPIRED/WITHDRAWN → CONVERTED | Kabul edilen teklifler arasından vazgeçme gerekçelidir ve risk sinyaline yansır |
| Numune | CREATED → IN_REVIEW → APPROVED/REJECTED → SHIPPED → DELIVERED → FEEDBACK_PENDING → COMPLETED | |
| Sipariş | PENDING_APPROVAL → APPROVED → PREPARING → SHIPPED → DELIVERED → COMPLETED · CANCELLED · DISPUTED | Geçiş tablosu: `trade-actions.ts → ORDER_FLOW`; uyuşmazlığı admin çözer |
| İhale | OPEN → EVALUATION → AWARDED · CANCELLED | Toptancı açar (Tender.ownerId), alıcılar teklif verir (TenderBid.bidderId). Kazananı toptancı gerekçeyle seçer; en yüksek fiyat otomatik kazanmaz. Siparişi kazanan alıcı oluşturur |
| Firma | NEW → IN_REVIEW → DOCS_REQUESTED → APPROVED/REJECTED → SUSPENDED | Geçişler ve notlar `CompanyStatusHistory` tablosunda tutulur |
| Abonelik | TRIALING → PENDING_PAYMENT → ACTIVE → CANCELLED | Deneme süresi dolunca otomatik PENDING_PAYMENT'a geçer |
| Reklam | PENDING_REVIEW → APPROVED → ACTIVE ⇄ PAUSED → COMPLETED · REJECTED · CANCELLED | Onayda müsaitlik ve bakiye tekrar kontrol edilir, ücret bakiyeden düşülür |

## 4. Finans modeli

- `Transaction` tablosu tek defter olarak kullanılır:
  - `amount`: firma bakiyesine etkisi (+/−). Bakiye = `COMPLETED` ve `affectsBalance = true` kayıtların toplamıdır.
  - `revenue`: platform geliri. Kalemler: kurulum, abonelik, reklam, işlem ücreti.
- Havale ile alınan abonelik ödemeleri bakiyeyi etkilemez (`affectsBalance = false`), yalnızca gelir olarak kaydedilir.
- Para alanları `Decimal(14,2)` tutulur, arayüzde `tr-TR` / TRY biçiminde gösterilir.

## 5. Arama

- `normalize_tr()` SQL fonksiyonu Türkçe karakterleri sadeleştirir ve küçük harfe çevirir. `pg_trgm` trigram indeksleri ürün ve firma adları üzerindedir.
- Sorgu kelimelere ayrılır. Her kelime için ürün adı, kategori, firma adı ve açıklamada birebir ya da benzerlik (`word_similarity`, eşik 0,38) puanı hesaplanır. Bir ürünün listelenmesi için **tüm kelimelerin** eşleşmesi gerekir.
- Sıralama: alaka puanı + Premium toptancılara küçük öncelik.
- Birebir eşleşme yoksa kullanıcıya "en yakın sonuçlar" bildirimi gösterilir.

## 6. Güvenlik notları

- Şifreler bcrypt (cost 10) ile saklanır. Oturum token'ı yalnızca çerezde bulunur; veritabanında SHA-256 özeti tutulur.
- Dosya yükleme:
  - Tür, uzantıya göre değil içerik imzasına göre doğrulanır (JPG, PNG, WEBP, PDF); SVG/HTML kabul edilmez.
  - Boyut sınırı: görsel 5 MB, belge 10 MB. Dosya adları rastgele üretilir, dosyalar `public` dışında saklanır.
  - Sunumda `nosniff` ve sandbox CSP başlıkları kullanılır. Firma belgeleri `PRIVATE` görünürlüktedir: yalnızca sahibi firma ve yetkili admin erişebilir.
- Güvenlik başlıkları: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Server Actions, Next.js'in yerleşik Origin kontrolüyle CSRF'e karşı korunur.
- Kritik yönetim işlemleri `AuditLog` tablosuna aktör, IP ve detay bilgisiyle yazılır. Arayüzde silme veya düzenleme yoktur.

## 7. Bilinen sınırlamalar ve yol haritası

1. Ödeme entegrasyonu: sanal POS ile abonelik tahsilatı ve bakiye yükleme; otomatik yenileme.
2. E-posta/SMS bildirimleri ve şifre sıfırlama akışı; iki aşamalı doğrulama (özellikle admin için).
3. Dosyaların S3 uyumlu nesne depolamaya taşınması, görsel küçültme ve virüs taraması.
4. `maintenance.ts` görevlerinin cron / kuyruk sistemine taşınması.
5. Arama: büyük katalogda Elasticsearch / OpenSearch, eş anlamlılar, sektör bazlı ağırlıklar.
6. Gerçek zamanlı mesajlaşma (WebSocket) ve okundu bilgisi.
7. Hız sınırlama (rate limiting), WAF ve gözlemlenebilirlik (log, metrik, hata izleme).
8. Birim testleri (iş kuralları için) ve CI hattı. Şu an uçtan uca ve duman testleri mevcuttur.
