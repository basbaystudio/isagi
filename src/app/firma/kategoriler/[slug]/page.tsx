import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { productCardInclude, visibleProductWhere } from "@/lib/catalog";
import { activeAdsForCategory, recordImpressions } from "@/lib/ads";
import { fileUrl } from "@/lib/storage";
import { withBase } from "@/lib/paths";
import { ProductCard } from "@/components/product-card";
import { AdBanner } from "@/components/ad-banner";
import { Avatar, EmptyState, PageHeader, Pagination, Stars } from "@/components/ui";
import { listParams, type SP } from "@/lib/list";

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  await requireBuyerPage();
  const { slug } = await params;
  const sp = await searchParams;
  const cat = await db.category.findFirst({ where: { slug, isActive: true }, include: { parent: true, children: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } } });
  if (!cat) notFound();
  const main = cat.parent ?? cat;
  const ids = cat.parentId ? [cat.id] : [cat.id, ...cat.children.map((c) => c.id)];
  const lp = listParams(sp, { sort: { yeni: "createdAt", populer: "views" }, defaultSort: "populer:desc", pageSize: 12 });
  const where = { ...visibleProductWhere, categoryId: { in: ids } };
  const [products, total, ads] = await Promise.all([
    db.product.findMany({ where, include: productCardInclude, orderBy: [{ supplier: { isPremium: "desc" } }, lp.orderBy], skip: lp.skip, take: lp.take }),
    db.product.count({ where }),
    activeAdsForCategory(main.id),
  ]);
  const byType = (t: string) => ads.filter((a) => a.slot.type === t);
  const top = byType("CATEGORY_TOP_BANNER").slice(0, 1);
  const inline = byType("CATEGORY_INLINE").slice(0, 2);
  const sponsored = byType("SPONSORED_PRODUCT").filter((a) => a.product?.status === "ACTIVE").slice(0, 4);
  const featuredSup = byType("FEATURED_SUPPLIER").slice(0, 3);
  const featuredList = byType("FEATURED_PRODUCT_LIST").filter((a) => a.product?.status === "ACTIVE").slice(0, 6);
  await recordImpressions([...top, ...inline, ...sponsored, ...featuredSup, ...featuredList].map((a) => a.id));
  const half = Math.ceil(products.length / 2);
  return (
    <>
      <PageHeader title={cat.name} description={cat.parent ? `${cat.parent.name} kategorisi` : cat.description} back={{ href: "/firma/kategoriler", label: "Kategoriler" }} />
      {top.map((a) => <div key={a.id} className="mb-6"><AdBanner ad={a} size="lg" /></div>)}
      {!cat.parentId && cat.children.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {cat.children.map((c) => <Link key={c.id} href={`/firma/kategoriler/${c.slug}`} className="btn btn-outline btn-sm">{c.name}</Link>)}
        </div>
      )}
      {featuredSup.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Öne çıkan tedarikçiler</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {featuredSup.map((a) => (
              <a key={a.id} href={withBase(`/api/ads/${a.id}/click`)} className="card flex items-center gap-3 border-brand-200 p-4 hover:shadow-md">
                <Avatar name={a.supplier.name} src={fileUrl(a.supplier.logoFileId)} size={44} />
                <div className="min-w-0"><p className="truncate font-semibold text-navy-900">{a.supplier.name}</p><Stars value={a.supplier.rating} count={a.supplier.ratingCount} /><p className="text-[10px] uppercase text-brand-600">Öne çıkan</p></div>
              </a>
            ))}
          </div>
        </section>
      )}
      {sponsored.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Sponsorlu ürünler</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{sponsored.map((a) => <ProductCard key={a.id} p={a.product!} href="" sponsoredId={a.id} />)}</div>
        </section>
      )}
      {products.length === 0 ? <EmptyState title="Bu kategoride henüz ürün yok" description="İhtiyacınız için toptancılardan teklif talebi oluşturabilirsiniz." action={<Link href="/firma/teklif-talepleri/yeni" className="btn btn-primary">Teklif talebi oluştur</Link>} /> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.slice(0, half).map((p) => <ProductCard key={p.id} p={p} href={`/firma/urunler/${p.id}`} />)}</div>
          {inline.length > 0 && <div className="my-6 grid gap-4 md:grid-cols-2">{inline.map((a) => <AdBanner key={a.id} ad={a} size="md" />)}</div>}
          {featuredList.length > 0 && (
            <section className="my-6 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-800">Öne çıkarılmış ürünler</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{featuredList.map((a) => <ProductCard key={a.id} p={a.product!} href="" sponsoredId={a.id} />)}</div>
            </section>
          )}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.slice(half).map((p) => <ProductCard key={p.id} p={p} href={`/firma/urunler/${p.id}`} />)}</div>
        </>
      )}
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
