import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { categoryTreeIds, mainCategories, productCardInclude, visibleProductWhere } from "@/lib/catalog";
import { ListToolbar } from "@/components/list-toolbar";
import { ProductCard } from "@/components/product-card";
import { EmptyState, PageHeader, Pagination } from "@/components/ui";
import { REGIONS } from "@/lib/format";
import { ilike, listParams, type SP } from "@/lib/list";
import type { Prisma } from "@prisma/client";
import { activeAdsForCategory, recordImpressions } from "@/lib/ads";

export const metadata = { title: "Ürün Ara" };

export default async function ProductSearch({ searchParams }: { searchParams: Promise<SP> }) {
  await requireBuyerPage();
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { yeni: "createdAt", ad: "name", populer: "views", moq: "moq" }, defaultSort: "yeni:desc", pageSize: 12 });
  const cats = await mainCategories();
  const kat = lp.get("kategori");
  const alt = lp.get("alt");
  const main = cats.find((c) => c.id === kat);
  const catIds = alt ? [alt] : kat ? await categoryTreeIds(kat) : null;
  const maxMoq = parseInt(lp.get("moq"), 10);
  const region = lp.get("bolge");
  const where: Prisma.ProductWhereInput = {
    ...visibleProductWhere,
    ...(lp.q ? { OR: [{ name: ilike(lp.q) }, { description: ilike(lp.q) }, { supplier: { name: ilike(lp.q) } }] } : {}),
    ...(catIds ? { categoryId: { in: catIds } } : {}),
    ...(lp.get("tedarikci") ? { supplierId: lp.get("tedarikci") } : {}),
    ...(maxMoq > 0 ? { moq: { lte: maxMoq } } : {}),
    ...(region ? { regions: { hasSome: [region, "Tüm Türkiye"] } } : {}),
    ...(lp.get("dogrulanmis") === "1" ? { supplier: { type: "SUPPLIER", status: "APPROVED" } } : {}),
  };
  const [items, total, suppliers] = await Promise.all([
    db.product.findMany({ where, include: productCardInclude, orderBy: lp.orderBy, skip: lp.skip, take: lp.take }),
    db.product.count({ where }),
    db.company.findMany({ where: { type: "SUPPLIER", status: { in: ["APPROVED", "IN_REVIEW"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const ads = main && lp.page === 1 ? (await activeAdsForCategory(main.id, ["SPONSORED_PRODUCT"])).filter((a) => a.product && a.product.status === "ACTIVE").slice(0, 2) : [];
  await recordImpressions(ads.map((a) => a.id));
  return (
    <>
      <PageHeader title="Ürün Ara" description="Doğrulanmış tedarikçilerin ürünlerini arayın, kademeli fiyatları karşılaştırın ve teklif isteyin." />
      <ListToolbar
        placeholder="Ürün, açıklama veya tedarikçi adı…"
        filters={[
          { name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) },
          ...(main ? [{ name: "alt", label: "Alt kategori", options: main.children.map((c) => ({ value: c.id, label: c.name })) }] : []),
          { name: "tedarikci", label: "Tedarikçi", options: suppliers.map((s) => ({ value: s.id, label: s.name })) },
          { name: "moq", label: "Min. sipariş en fazla", options: [10, 50, 100, 500, 1000].map((n) => ({ value: String(n), label: `${n}` })) },
          { name: "bolge", label: "Teslimat bölgesi", options: REGIONS.filter((r) => r !== "Tüm Türkiye").map((r) => ({ value: r, label: r })) },
          { name: "dogrulanmis", label: "Doğrulama", options: [{ value: "1", label: "Yalnızca doğrulanmış tedarikçiler" }] },
        ]}
        sorts={[{ value: "yeni:desc", label: "En yeni" }, { value: "populer:desc", label: "En çok görüntülenen" }, { value: "ad:asc", label: "Ada göre (A-Z)" }, { value: "moq:asc", label: "En düşük min. sipariş" }]}
      />
      {ads.length > 0 && (
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ads.map((a) => <ProductCard key={a.id} p={a.product!} href={`/firma/urunler/${a.product!.id}`} sponsoredId={a.id} />)}
        </div>
      )}
      {items.length === 0 ? (
        <EmptyState title="Aramanıza uygun ürün bulunamadı" description="Filtreleri azaltmayı deneyin veya aradığınız ürün için ihale açarak tedarikçilerin size ulaşmasını sağlayın." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((p) => <ProductCard key={p.id} p={p} href={`/firma/urunler/${p.id}`} />)}
        </div>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
