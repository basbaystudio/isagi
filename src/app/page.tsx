import Link from "next/link";
import { db } from "@/lib/db";
import { PublicFooter, PublicHeader } from "@/components/public-header";
import { Icon } from "@/components/icons";
import { formatNumber } from "@/lib/format";
import { AdBanner } from "@/components/ad-banner";
import { recordImpressions, topBannersByCategory } from "@/lib/ads";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [suppliers, buyers, products, categories, tenders] = await Promise.all([
    db.company.count({ where: { type: "SUPPLIER", status: "APPROVED" } }),
    db.company.count({ where: { type: "BUYER", status: "APPROVED" } }),
    db.product.count({ where: { status: "ACTIVE", supplier: { status: "APPROVED" } } }),
    db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { children: true } } } }),
    db.tender.count({ where: { status: "OPEN" } }),
  ]);
  const banners = await topBannersByCategory();
  await recordImpressions([...banners.values()].map((a) => a.id));

  const steps = [
    ["search", "Ürün ve tedarikçi bulun", "Kategori, bölge, minimum sipariş ve doğrulama durumuna göre filtreleyin."],
    ["doc", "Teklif ve numune isteyin", "Tedarikçilerden kademeli fiyatlı teklif alın, numune talep edin."],
    ["gavel", "İhalelere katılın", "Toptancıların açtığı ürün ihalelerine kapalı zarf teklif verin, uygun fiyata toplu alım yapın."],
    ["cart", "Siparişi takip edin", "Onaydan teslimata kadar tüm süreci tek ekrandan yönetin."],
  ];

  return (
    <>
      <PublicHeader />
      <main>
        <section className="relative overflow-hidden bg-navy-900 text-white">
          <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
            <div>
              <p className="mb-4 inline-flex rounded-full border border-white/20 px-3 py-1 text-xs font-medium text-navy-100">Doğrulanmış firmalar · Kapalı teklif ihaleleri · Şeffaf süreç</p>
              <h1 className="text-4xl font-black leading-tight tracking-tight text-white sm:text-5xl">
                Türkiye&apos;nin Güvenilir <span className="text-brand-500">B2B Tedarik</span> Platformu
              </h1>
              <p className="mt-5 max-w-xl text-lg text-navy-100">
                Alıcı firmaları üreticiler, toptancılar ve tedarikçilerle buluşturuyoruz. Ürün arama, teklif, numune, ihale ve sipariş süreçlerinizi tek platformdan yönetin.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/kayit?tur=BUYER" className="btn btn-accent px-6 py-3 text-base">Firma olarak başla</Link>
                <Link href="/kayit?tur=SUPPLIER" className="btn border border-white/30 px-6 py-3 text-base text-white hover:bg-white/10">Toptancı olarak katıl</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 self-center">
              {[
                ["Doğrulanmış tedarikçi", suppliers],
                ["Alıcı firma", buyers],
                ["Aktif ürün", products],
                ["Açık ihale", tenders],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                  <p className="text-3xl font-black">{formatNumber(v as number)}</p>
                  <p className="mt-1 text-sm text-navy-200">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold">Nasıl çalışır?</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([icon, t, d], i) => (
              <div key={t} className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon name={icon} /></span>
                  <span className="text-xs font-bold text-slate-400">ADIM {i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-slate-500">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-slate-50 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-2xl font-bold">Sektörler</h2>
            <p className="mt-1 text-sm text-slate-500">Her sektörün üzerindeki alan, o kategoride faaliyet gösteren toptancıların reklam alanıdır.</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((c) => {
                const ad = banners.get(c.id);
                return (
                  <div key={c.id} className="card overflow-hidden">
                    {ad ? <div className="p-2 pb-0"><AdBanner ad={ad} size="sm" /></div> : <div className="m-2 mb-0 flex h-20 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">Bu kategoride reklam alanı müsait</div>}
                    <div className="flex items-center justify-between p-4">
                      <p className="font-semibold text-navy-900">{c.name}</p>
                      <p className="text-xs text-slate-500">{c._count.children} alt kategori</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {[
              ["shield", "Firma doğrulama", "Her firma vergi levhası ve ticaret sicil belgeleriyle ISAGI ekibi tarafından incelenir."],
              ["gavel", "Kapalı teklif ihaleleri", "Toptancılar ürün partilerini ihaleye çıkarır; alıcılar birbirlerinin tekliflerini göremez. En yüksek teklif otomatik kazanmaz."],
              ["chart", "Güven ve risk yönetimi", "Tekrarlanan olumsuz davranışlar kanıta dayalı olarak takip edilir, firmalara itiraz hakkı tanınır."],
            ].map(([i, t, d]) => (
              <div key={t} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white"><Icon name={i} /></span>
                <div>
                  <h3 className="font-semibold">{t}</h3>
                  <p className="mt-1 text-sm text-slate-500">{d}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-14 flex flex-col items-center justify-between gap-4 rounded-2xl bg-brand-500 px-8 py-10 text-white sm:flex-row">
            <div>
              <p className="text-2xl font-bold">Tedarik süreçlerinizi dijitale taşıyın.</p>
              <p className="mt-1 text-brand-50">Paketleri inceleyin, dakikalar içinde başvurun.</p>
            </div>
            <Link href="/fiyatlandirma" className="btn bg-white px-6 py-3 text-brand-700 hover:bg-brand-50">Paketleri incele</Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
