import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, ProductThumb, StatusBadge, Table } from "@/components/ui";
import { formatNumber, formatTL } from "@/lib/format";
import { PRODUCT_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { fileUrl } from "@/lib/storage";
import { toggleProductStatusAction } from "@/server/catalog-actions";
import { mainCategories } from "@/lib/catalog";

export const metadata = { title: "Ürünlerim" };

export default async function MyProducts({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("products");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", ad: "name", stok: "stock", goruntulenme: "views" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), PRODUCT_STATUS);
  const cats = await mainCategories();
  const kat = lp.get("kategori");
  const where = {
    supplierId: u.company.id,
    ...(status ? { status } : {}),
    ...(kat ? { category: { OR: [{ id: kat }, { parentId: kat }] } } : {}),
    ...(lp.q ? { name: ilike(lp.q) } : {}),
  };
  const [rows, total] = await Promise.all([
    db.product.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { category: { include: { parent: true } }, images: { take: 1 }, priceTiers: { orderBy: { minQty: "asc" }, take: 1 }, _count: { select: { rfqs: true } } } }),
    db.product.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Ürünlerim" description={`${total} ürün`} actions={<Link href="/toptanci/urunler/yeni" className="btn btn-accent">Yeni ürün ekle</Link>} />
      <ListToolbar placeholder="Ürün adı ara…" filters={[{ name: "durum", label: "Durum", options: options(PRODUCT_STATUS) }, { name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) }]} />
      <Table
        sp={sp}
        cols={[{ label: "Ürün", sort: "ad" }, { label: "Kategori" }, { label: "Başlangıç fiyatı" }, { label: "Stok", sort: "stok" }, { label: "Görüntülenme", sort: "goruntulenme" }, { label: "Talep" }, { label: "Durum" }, { label: "" }]}
        empty={<EmptyState title="Henüz ürün eklemediniz" description="Ürünlerinizi ekleyerek alıcıların sizi bulmasını sağlayın." action={<Link href="/toptanci/urunler/yeni" className="btn btn-primary">İlk ürünü ekle</Link>} />}
      >
        {rows.map((p) => (
          <tr key={p.id}>
            <td>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md"><ProductThumb src={fileUrl(p.images[0]?.fileId)} name={p.name} className="h-10" /></div>
                <Link href={`/toptanci/urunler/${p.id}`} className="link">{p.name}</Link>
              </div>
            </td>
            <td className="text-xs">{p.category.parent?.name} › {p.category.name}</td>
            <td className="whitespace-nowrap">{p.priceTiers[0] ? formatTL(p.priceTiers[0].unitPrice) : "—"}</td>
            <td className="whitespace-nowrap">{formatNumber(p.stock)} {p.unit}</td>
            <td>{formatNumber(p.views)}</td>
            <td>{p._count.rfqs}</td>
            <td><StatusBadge map={PRODUCT_STATUS} value={p.status} /></td>
            <td className="whitespace-nowrap">
              {p.status !== "REMOVED" && <ActionButton action={toggleProductStatusAction} fields={{ id: p.id }} label={p.status === "ACTIVE" ? "Pasife al" : "Yayına al"} />}
            </td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
