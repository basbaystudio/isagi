import Link from "next/link";
import type { Package } from "@prisma/client";
import { db } from "@/lib/db";
import { PublicFooter, PublicHeader } from "@/components/public-header";
import { formatTL0, toNum } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fiyatlandırma" };

const fee = (v: unknown) => (toNum(v as number) > 0 ? formatTL0(v as number) : "Ücretsiz");

function PlanCard({ p }: { p: Package }) {
  const premium = p.tier === "PREMIUM";
  const yearlySaving = toNum(p.monthlyFee) * 12 - toNum(p.yearlyFee);
  return (
    <div className={`relative flex flex-col rounded-2xl p-7 ${premium ? "bg-navy-900 text-white shadow-xl ring-2 ring-brand-500" : "card"}`}>
      {premium && <span className="absolute -top-3 left-7 rounded-full bg-brand-500 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">Premium</span>}
      <h3 className={`text-xl font-bold ${premium ? "text-white" : ""}`}>{p.name}</h3>
      {p.description && <p className={`mt-1 text-sm ${premium ? "text-navy-200" : "text-slate-500"}`}>{p.description}</p>}
      <div className="mt-5">
        <p className="text-4xl font-black">{formatTL0(p.monthlyFee)}<span className={`text-base font-medium ${premium ? "text-navy-200" : "text-slate-500"}`}> / ay</span></p>
        <p className={`mt-1 text-sm ${premium ? "text-navy-100" : "text-slate-600"}`}>
          veya <b>{formatTL0(p.yearlyFee)}</b> / yıl{yearlySaving > 0 && <span className="ml-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs font-semibold text-emerald-500">{formatTL0(yearlySaving)} tasarruf</span>}
        </p>
        {p.trialDays > 0 && <p className="mt-2 text-sm font-semibold text-emerald-500">İlk {p.trialDays} gün ücretsiz deneme</p>}
      </div>
      <ul className="mt-6 flex-1 space-y-2 text-sm">
        {p.features.map((f) => (
          <li key={f} className="flex gap-2"><span className={premium ? "text-brand-500" : "text-emerald-600"}>✓</span>{f}</li>
        ))}
      </ul>
      <Link href={`/kayit?paket=${p.id}`} className={`btn mt-8 py-3 ${premium ? "btn-accent" : "btn-primary"}`}>Ücretsiz denemeye başla</Link>
    </div>
  );
}

export default async function Pricing() {
  const [packages, addons] = await Promise.all([
    db.package.findMany({ where: { isActive: true }, orderBy: [{ audience: "asc" }, { sortOrder: "asc" }] }),
    db.addonService.findMany({ where: { isActive: true }, orderBy: { price: "asc" } }),
  ]);
  const buyer = packages.filter((p) => p.audience === "BUYER" || p.audience === "BOTH");
  const supplier = packages.filter((p) => p.audience === "SUPPLIER" || p.audience === "BOTH");
  const pick = (list: Package[], tier: string) => list.find((p) => p.tier === tier);
  const rows: [string, Package | undefined, Package | undefined, keyof Package][] = [
    ["İhale oluşturma", pick(supplier, "STANDARD"), pick(supplier, "PREMIUM"), "tenderCreateFee"],
    ["İhaleye teklif verme", pick(buyer, "STANDARD"), pick(buyer, "PREMIUM"), "tenderBidFee"],
    ["Normal teklif talebi oluşturma", pick(buyer, "STANDARD"), pick(buyer, "PREMIUM"), "rfqCreateFee"],
    ["Normal teklif verme", pick(supplier, "STANDARD"), pick(supplier, "PREMIUM"), "quoteFee"],
    ["Sipariş oluşturma", pick(buyer, "STANDARD"), pick(buyer, "PREMIUM"), "orderCreateFee"],
  ];
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-black sm:text-4xl">Üyelik ve İşlem Ücretleri</h1>
          <p className="mt-3 text-slate-500">Tüm paketlerde ücretsiz deneme süresi vardır. Deneme süresince işlem ücreti alınmaz; deneme sonrası aşağıdaki ücretler geçerlidir. Fiyatlara KDV dahil değildir.</p>
        </div>

        {[["Firma (Alıcı) paketleri", "Ürün ve toptancı arayan, teklif isteyen ve ihalelere katılan firmalar için", buyer], ["Toptancı paketleri", "Ürünlerini satan, teklif veren ve ihale açan üretici, toptancı ve tedarikçiler için", supplier]].map(([title, desc, list]) => (
          <section key={title as string} className="mt-14">
            <h2 className="text-2xl font-bold">{title as string}</h2>
            <p className="text-sm text-slate-500">{desc as string}</p>
            <div className="mt-6 grid gap-6 md:grid-cols-2">{(list as Package[]).map((p) => <PlanCard key={p.id} p={p} />)}</div>
          </section>
        ))}

        <div className="mt-16 grid gap-8 lg:grid-cols-2">
          <section>
            <h2 className="text-xl font-bold">Ücretsiz deneme sonrası üyelik ücretlendirmesi</h2>
            <div className="card mt-4 overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Paket</th><th className="text-right">Aylık</th><th className="text-right">Yıllık</th></tr></thead>
                <tbody>
                  {[...buyer, ...supplier.filter((s) => !buyer.includes(s))].map((p) => (
                    <tr key={p.id}><td className="font-medium">{p.name}{p.tier === "PREMIUM" && <span className="ml-2 rounded bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Premium</span>}</td><td className="text-right">{formatTL0(p.monthlyFee)}</td><td className="text-right">{formatTL0(p.yearlyFee)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2 className="text-xl font-bold">Ücretsiz deneme sonrası işlem ücretlendirmesi</h2>
            <div className="card mt-4 overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>İşlem</th><th className="text-right">Standart</th><th className="text-right">Premium</th></tr></thead>
                <tbody>
                  {rows.map(([label, s, p, key]) => (
                    <tr key={label}>
                      <td className="font-medium">{label}</td>
                      <td className="text-right">{s ? fee(s[key]) : "—"}</td>
                      <td className="text-right font-semibold text-emerald-700">{p ? fee(p[key]) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-500">İşlem ücretleri firma bakiyesinden düşülür. İhale oluşturma ve teklif verme ücretleri toptancıya; ihaleye teklif verme, teklif talebi ve sipariş oluşturma ücretleri alıcı firmaya uygulanır.</p>
          </section>
        </div>

        {addons.length > 0 && (
          <section className="mt-16">
            <h2 className="text-xl font-bold">Ek hizmetler</h2>
            <div className="card mt-4 overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Hizmet</th><th>Açıklama</th><th className="text-right">Fiyat</th></tr></thead>
                <tbody>
                  {addons.map((a) => (
                    <tr key={a.id}><td className="font-medium">{a.name}</td><td className="text-slate-500">{a.description}</td><td className="whitespace-nowrap text-right">{formatTL0(a.price)} <span className="text-xs text-slate-500">/ {a.unit}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <p className="mt-10 text-center text-xs text-slate-500">
          Not: Bu MVP sürümünde online ödeme entegrasyonu bulunmamaktadır. Üyelik ödemeleri ve bakiye yüklemeleri havale/EFT ile alınır ve ISAGI ekibi tarafından manuel olarak onaylanır.
        </p>
      </main>
      <PublicFooter />
    </>
  );
}
