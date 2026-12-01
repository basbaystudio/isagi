import { requireSupplierPage } from "@/lib/auth";
import { ProductForm } from "@/components/product-form";
import { Notice, PageHeader } from "@/components/ui";
import { mainCategories } from "@/lib/catalog";
import { REGIONS, UNITS } from "@/lib/format";
import { createProductAction } from "@/server/catalog-actions";

export const metadata = { title: "Yeni Ürün Ekle" };

export default async function NewProduct() {
  const u = await requireSupplierPage("products");
  const cats = await mainCategories();
  return (
    <>
      <PageHeader title="Yeni ürün ekle" back={{ href: "/toptanci/urunler", label: "Ürünlerim" }} />
      {u.company.status !== "APPROVED" && <div className="mb-4"><Notice tone="warn">Firmanız doğrulanana kadar ürünleriniz alıcılara “doğrulama sürecinde” etiketiyle gösterilir ve teklif alamaz.</Notice></div>}
      <ProductForm action={createProductAction} categories={cats.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} › ${s.name}` })))} units={UNITS} regions={REGIONS} />
    </>
  );
}
