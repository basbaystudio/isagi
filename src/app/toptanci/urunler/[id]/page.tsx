import { notFound } from "next/navigation";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProductForm } from "@/components/product-form";
import { Notice, PageHeader, StatusBadge } from "@/components/ui";
import { mainCategories } from "@/lib/catalog";
import { REGIONS, UNITS, formatNumber } from "@/lib/format";
import { PRODUCT_STATUS } from "@/lib/labels";
import { fileUrl } from "@/lib/storage";
import { updateProductAction } from "@/server/catalog-actions";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("products");
  const { id } = await params;
  const p = await db.product.findFirst({ where: { id, supplierId: u.company.id }, include: { images: { orderBy: { sortOrder: "asc" } }, priceTiers: { orderBy: { minQty: "asc" } }, _count: { select: { rfqs: true, orders: true, samples: true } } } });
  if (!p) notFound();
  const cats = await mainCategories();
  return (
    <>
      <PageHeader title={p.name} description={<><StatusBadge map={PRODUCT_STATUS} value={p.status} /> · {formatNumber(p.views)} görüntülenme · {p._count.rfqs} teklif talebi · {p._count.samples} numune · {p._count.orders} sipariş</>} back={{ href: "/toptanci/urunler", label: "Ürünlerim" }} />
      {p.status === "REMOVED" ? (
        <Notice tone="error" title="Ürün ISAGI tarafından yayından kaldırıldı">{p.removedNote ?? "Detaylar için destek ekibiyle iletişime geçin."}</Notice>
      ) : (
        <ProductForm
          action={updateProductAction}
          categories={cats.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} › ${s.name}` })))}
          units={UNITS}
          regions={REGIONS}
          initial={{
            id: p.id, name: p.name, categoryId: p.categoryId, description: p.description, stock: p.stock, unit: p.unit, moq: p.moq, regions: p.regions, status: p.status,
            specs: p.specs as { key: string; value: string }[], variations: p.variations as { name: string; options: string[] }[],
            tiers: p.priceTiers.map((t) => ({ minQty: t.minQty, unitPrice: Number(t.unitPrice) })),
            images: p.images.map((i) => ({ id: i.id, url: fileUrl(i.fileId)! })),
          }}
        />
      )}
    </>
  );
}
