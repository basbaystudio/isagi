import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { categoryTreeIds, mainCategories, productCardInclude, visibleProductWhere } from "@/lib/catalog";
import { ListToolbar } from "@/components/list-toolbar";
import { ProductCard } from "@/components/product-card";
import { Avatar, EmptyState, Notice, PageHeader, Pagination, PremiumBadge } from "@/components/ui";
import { REGIONS } from "@/lib/format";
import { buildQuery, listParams, type SP } from "@/lib/list";
import { activeAdsForCategory, recordImpressions } from "@/lib/ads";
import { searchProducts, searchSuppliers } from "@/lib/search";
import { fileUrl } from "@/lib/storage";
import { AdBanner } from "@/components/ad-banner";

export const metadata = { title: "Ürün Ara" };

export default async function ProductSearch({ searchParams }: { searchParams: Promise<SP> }) {
  await requireBuyerPage();
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { yeni: "createdAt", ad: "name", populer: "views", moq: "moq" }, defaultSort: "yeni:desc", pageSize: 12 });
  const explicitSort = !!lp.get("sort");
  const cats = await mainCategories();
  const kat = lp.get("kategori");
  const alt = lp.get("alt");
  const main = cats.find((c) => c.id === kat);
  const catIds = alt ? [alt] : kat ? await categoryTreeIds(kat) : null;
  const maxMoq = parseInt(lp.get("moq"), 10);
  const region = lp.get("bolge");

  // Yazım hatasına dayanıklı arama: eşleşen ürün id'leri ve alaka puanları
  const hits = lp.q ? await searchProducts(lp.q) : null;
  const scoreOf = new Map(hits?.map((h) => [h.id, h.score]) ?? []);
  const fuzzyOnly = !!hits && hits.length > 0 && !hits.some((h) => h.exact);

  const base: Prisma.ProductWhereInput = {
    ...visibleProductWhere,
    ...(hits ? { id: { in: hits.map((h) => h.id) } } : {}),
    ...(lp.get("tedarikci") ? { supplierId: lp.get("tedarikci") } : {}),
    ...(maxMoq > 0 ? { moq: { lte: maxMoq } } : {}),
    ...(region ? { regions: { hasSome: [region, "Tüm Türkiye"] } } : {}),
    ...(lp.get("dogrulanmis") === "1" ? { supplier: { type: "SUPPLIER", status: "APPROVED" } } : {}),
  };
  const where: Prisma.ProductWhereInput = { ...base, ...(catIds ? { categoryId: { in: catIds } } : {}) };

  let items;
  let total;
  if (hits && !explicitSort) {
    // Alaka sıralaması: arama puanı + Premium toptancılara küçük öncelik
    const all = await db.product.findMany({ where, select: { id: true, supplier: { select: { isPremium: true } } } });
    const ordered = all
      .map((p) => ({ id: p.id, s: (scoreOf.get(p.id) ?? 0) + (p.supplier.isPremium ? 0.05 : 0) }))
      .sort((a, b) => b.s - a.s)
      .slice(lp.skip, lp.skip + lp.take)
      .map((x) => x.id);
    const rows = await db.product.findMany({ where: { id: { in: ordered } }, include: productCardInclude });
    items = ordered.map((id) => rows.find((r) => r.id === id)!).filter(Boolean);
    total = all.length;
  } else {
    [items, total] = await Promise.all([
      db.product.findMany({ where, include: productCardInclude, orderBy: [{ supplier: { isPremium: "desc" } }, lp.orderBy], skip: lp.skip, take: lp.take }),
      db.product.count({ where }),
    ]);
  }

  // Kategorilere göre dağılım (seçili kategori filtresi hariç diğer filtrelere göre)
  const byCat = await db.product.groupBy({ by: ["categoryId"], where: base, _count: true });
  const catCount = (c: (typeof cats)[number]) => byCat.filter((b) => b.categoryId === c.id || c.children.some((ch) => ch.id === b.categoryId)).reduce((a, b) => a + b._count, 0);
  const totalAll = byCat.reduce((a, b) => a + b._count, 0);

  const [suppliers, supplierHits] = await Promise.all([
    db.company.findMany({ where: { type: "SUPPLIER", status: { in: ["APPROVED", "IN_REVIEW"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    lp.q && lp.page === 1 ? searchSuppliers(lp.q, 4) : Promise.resolve([]),
  ]);
  const matchedSuppliers = supplierHits.length ? await db.company.findMany({ where: { id: { in: supplierHits.map((h) => h.id) } }, select: { id: true, name: true, city: true, logoFileId: true, isPremium: true, sectors: true } }) : [];

  const catAds = main && lp.page === 1 ? await activeAdsForCategory(main.id, ["SPONSORED_PRODUCT", "CATEGORY_TOP_BANNER"]) : [];
  const topBanner = catAds.find((a) => a.slot.type === "CATEGORY_TOP_BANNER");
  const ads = catAds.filter((a) => a.slot.type === "SPONSORED_PRODUCT" && a.product && a.product.status === "ACTIVE").slice(0, 2);
  await recordImpressions([...ads.map((a) => a.id), ...(topBanner ? [topBanner.id] : [])]);

  return (
    <>
      <PageHeader
        title="Ürün Ara"
        description="Ürün adı, kategori veya toptancı adıyla arayın. Yazım hatalarında en yakın ürünler gösterilir."
        actions={<Link href={`/firma/tedarikciler${lp.q ? `?q=${encodeURIComponent(lp.q)}` : ""}`} className="btn btn-outline">Firma olarak ara</Link>}
      />
      <ListToolbar
        placeholder="Ürün, kategori veya toptancı adı… (ör. pirinç, koli, LED panel)"
        filters={[
          { name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) },
          ...(main ? [{ name: "alt", label: "Alt kategori", options: main.children.map((c) => ({ value: c.id, label: c.name })) }] : []),
          { name: "tedarikci", label: "Toptancı", options: suppliers.map((s) => ({ value: s.id, label: s.name })) },
          { name: "moq", label: "Min. sipariş en fazla", options: [10, 50, 100, 500, 1000].map((n) => ({ value: String(n), label: `${n}` })) },
          { name: "bolge", label: "Teslimat bölgesi", options: REGIONS.filter((r) => r !== "Tüm Türkiye").map((r) => ({ value: r, label: r })) },
          { name: "dogrulanmis", label: "Doğrulama", options: [{ value: "1", label: "Yalnızca doğrulanmış toptancılar" }] },
        ]}
        sorts={[{ value: "yeni:desc", label: "En yeni" }, { value: "populer:desc", label: "En çok görüntülenen" }, { value: "ad:asc", label: "Ada göre (A-Z)" }, { value: "moq:asc", label: "En düşük min. sipariş" }]}
      />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Kategoriler</p>
          <ul className="space-y-0.5 text-sm">
            <li><Link href={buildQuery(sp, { kategori: null, alt: null, page: null })} className={`flex justify-between rounded-md px-2 py-1.5 ${!kat ? "bg-navy-50 font-semibold text-navy-900" : "text-slate-600 hover:bg-slate-50"}`}><span>Tümü</span><span className="text-xs text-slate-400">{totalAll}</span></Link></li>
            {cats.map((c) => {
              const n = catCount(c);
              return (
                <li key={c.id}>
                  <Link href={buildQuery(sp, { kategori: c.id, alt: null, page: null })} className={`flex justify-between rounded-md px-2 py-1.5 ${kat === c.id ? "bg-navy-50 font-semibold text-navy-900" : n ? "text-slate-600 hover:bg-slate-50" : "text-slate-300"}`}>
                    <span>{c.name}</span><span className="text-xs text-slate-400">{n}</span>
                  </Link>
                  {kat === c.id && (
                    <ul className="ml-3 border-l border-slate-200 pl-2">
                      {c.children.map((ch) => {
                        const m = byCat.find((b) => b.categoryId === ch.id)?._count ?? 0;
                        return <li key={ch.id}><Link href={buildQuery(sp, { alt: ch.id, page: null })} className={`flex justify-between rounded px-2 py-1 text-xs ${alt === ch.id ? "font-semibold text-navy-900" : m ? "text-slate-600 hover:bg-slate-50" : "text-slate-300"}`}><span>{ch.name}</span><span>{m}</span></Link></li>;
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>
        <div className="min-w-0">
          {topBanner && <div className="mb-5"><AdBanner ad={topBanner} size="md" /></div>}
          {fuzzyOnly && <div className="mb-4"><Notice tone="info">“{lp.q}” için birebir eşleşme bulunamadı. Yazımına en yakın ürünler gösteriliyor.</Notice></div>}
          {matchedSuppliers.length > 0 && (
            <section className="mb-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Eşleşen toptancılar</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {supplierHits.map((h) => matchedSuppliers.find((s) => s.id === h.id)).filter(Boolean).map((s) => (
                  <Link key={s!.id} href={`/firma/tedarikciler/${s!.id}`} className="card flex items-center gap-3 p-3 hover:shadow-sm">
                    <Avatar name={s!.name} src={fileUrl(s!.logoFileId)} size={36} />
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-navy-900">{s!.name}</p><p className="truncate text-xs text-slate-500">{s!.city} · {s!.sectors.join(", ")}</p>{s!.isPremium && <PremiumBadge />}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {ads.length > 0 && (
            <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {ads.map((a) => <ProductCard key={a.id} p={a.product!} href={`/firma/urunler/${a.product!.id}`} sponsoredId={a.id} />)}
            </div>
          )}
          {items.length === 0 ? (
            <EmptyState
              title={lp.q ? `“${lp.q}” için ürün bulunamadı` : "Bu filtrelere uygun ürün bulunamadı"}
              description="Farklı bir kelime deneyin, filtreleri azaltın veya toptancılardan genel bir teklif talebi oluşturun."
              action={<Link href="/firma/teklif-talepleri/yeni" className="btn btn-primary">Teklif talebi oluştur</Link>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((p) => <ProductCard key={p.id} p={p} href={`/firma/urunler/${p.id}`} />)}
            </div>
          )}
          <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
        </div>
      </div>
    </>
  );
}
