import Link from "next/link";
import { db } from "@/lib/db";
import { PublicFooter, PublicHeader } from "@/components/public-header";
import { formatTL0 } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fiyatlandırma" };

export default async function Pricing() {
  const [packages, addons] = await Promise.all([
    db.package.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.addonService.findMany({ where: { isActive: true }, orderBy: { price: "asc" } }),
  ]);
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-black sm:text-4xl">Üyelik Paketleri</h1>
          <p className="mt-3 text-slate-500">
            Tüm paketlerde tek seferlik kurulum ücreti ve aylık abonelik ücreti ayrı ayrı uygulanır. Fiyatlara KDV dahil değildir.
          </p>
        </div>
        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {packages.map((p) => (
            <div key={p.id} className={`card relative flex flex-col p-7 ${p.isFeatured ? "border-2 border-brand-500 shadow-lg" : ""}`}>
              {p.isFeatured && <span className="absolute -top-3 left-7 rounded-full bg-brand-500 px-3 py-1 text-xs font-bold text-white">En çok tercih edilen</span>}
              <h2 className="text-xl font-bold">{p.name}</h2>
              {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
              <div className="mt-6">
                <p className="text-4xl font-black text-navy-900">{formatTL0(p.monthlyFee)}<span className="text-base font-medium text-slate-500"> / ay</span></p>
                <p className="mt-1 text-sm text-slate-500">+ {formatTL0(p.setupFee)} tek seferlik kurulum ücreti</p>
              </div>
              <ul className="mt-6 flex-1 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2"><span className="text-emerald-600">✓</span>{f}</li>
                ))}
                <li className="flex gap-2 text-slate-500"><span>•</span>{p.maxProducts} ürün · {p.maxStaff} personel · ayda {p.maxRfqPerMonth} teklif talebi · {p.maxActiveTenders} aktif ihale</li>
              </ul>
              <Link href={`/kayit?paket=${p.id}`} className={`btn mt-8 py-3 ${p.isFeatured ? "btn-accent" : "btn-primary"}`}>Bu paketle başvur</Link>
            </div>
          ))}
        </div>
        {addons.length > 0 && (
          <section className="mt-16">
            <h2 className="text-xl font-bold">Ek hizmetler</h2>
            <div className="mt-4 overflow-x-auto card">
              <table className="tbl">
                <thead><tr><th>Hizmet</th><th>Açıklama</th><th className="text-right">Fiyat</th></tr></thead>
                <tbody>
                  {addons.map((a) => (
                    <tr key={a.id}><td className="font-medium">{a.name}</td><td className="text-slate-500">{a.description}</td><td className="text-right whitespace-nowrap">{formatTL0(a.price)} <span className="text-xs text-slate-500">/ {a.unit}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <p className="mt-10 text-center text-xs text-slate-500">
          Not: Bu MVP sürümünde online ödeme entegrasyonu bulunmamaktadır. Kurulum ve abonelik ödemeleri havale/EFT ile alınır ve ISAGI ekibi tarafından manuel olarak onaylanır.
        </p>
      </main>
      <PublicFooter />
    </>
  );
}
