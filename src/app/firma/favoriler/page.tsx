import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { productCardInclude } from "@/lib/catalog";
import { ProductCard } from "@/components/product-card";
import { ActionButton } from "@/components/forms";
import { Avatar, Card, EmptyState, PageHeader, Stars } from "@/components/ui";
import { fileUrl } from "@/lib/storage";
import { toggleFavoriteAction } from "@/server/catalog-actions";

export const metadata = { title: "Favorilerim" };

export default async function Favorites() {
  const u = await requireBuyerPage();
  const favs = await db.favorite.findMany({ where: { companyId: u.company.id }, orderBy: { createdAt: "desc" }, include: { product: { include: productCardInclude }, supplier: true } });
  const products = favs.filter((f) => f.product && f.product.status === "ACTIVE");
  const suppliers = favs.filter((f) => f.supplier);
  return (
    <>
      <PageHeader title="Favorilerim" description="Takip ettiğiniz ürün ve tedarikçiler." />
      {favs.length === 0 && <EmptyState title="Favori listeniz boş" description="Ürün ve tedarikçi sayfalarındaki “Favorilere ekle” butonuyla listenizi oluşturun." action={<Link href="/firma/urunler" className="btn btn-primary">Ürün ara</Link>} />}
      {suppliers.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Tedarikçiler</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((f) => (
              <Card key={f.id}>
                <div className="flex items-center gap-3">
                  <Avatar name={f.supplier!.name} src={fileUrl(f.supplier!.logoFileId)} />
                  <div className="min-w-0 flex-1"><Link href={`/firma/tedarikciler/${f.supplier!.id}`} className="block truncate font-semibold text-navy-900 hover:underline">{f.supplier!.name}</Link><Stars value={f.supplier!.rating} /></div>
                  <ActionButton action={toggleFavoriteAction} fields={{ supplierId: f.supplier!.id }} label="Kaldır" className="btn btn-ghost btn-sm" />
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
      {products.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Ürünler</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((f) => (
              <div key={f.id} className="relative">
                <ProductCard p={f.product!} href={`/firma/urunler/${f.product!.id}`} />
                <div className="absolute right-2 top-2"><ActionButton action={toggleFavoriteAction} fields={{ productId: f.product!.id }} label="✕" className="btn btn-sm bg-white/90 text-slate-600 shadow" /></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
