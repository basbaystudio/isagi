import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { DemoBadge, EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { formatDate, formatNumber, formatTL } from "@/lib/format";
import { PRODUCT_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { mainCategories } from "@/lib/catalog";
import { removeProductAction } from "@/server/admin-actions";

export const metadata = { title: "Ürün Yönetimi" };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("products.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", ad: "name", goruntulenme: "views", stok: "stock" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), PRODUCT_STATUS);
  const kat = lp.get("kategori");
  const cats = await mainCategories();
  const where: Prisma.ProductWhereInput = {
    ...(status ? { status } : {}),
    ...(kat ? { category: { OR: [{ id: kat }, { parentId: kat }] } } : {}),
    ...(lp.q ? { OR: [{ name: ilike(lp.q) }, { supplier: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.product.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { supplier: { select: { id: true, name: true } }, category: { include: { parent: true } }, priceTiers: { orderBy: { minQty: "asc" }, take: 1 } } }),
    db.product.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Ürün Yönetimi" description={`${total} ürün. Kurallara aykırı ürünleri gerekçe belirterek yayından kaldırabilirsiniz.`} />
      <ListToolbar placeholder="Ürün veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(PRODUCT_STATUS) }, { name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) }]} />
      <Table sp={sp} cols={[{ label: "Ürün", sort: "ad" }, { label: "Tedarikçi" }, { label: "Kategori" }, { label: "Fiyat" }, { label: "Stok", sort: "stok" }, { label: "Görüntülenme", sort: "goruntulenme" }, { label: "Durum" }, { label: "Eklenme", sort: "tarih" }, { label: "" }]} empty={<EmptyState title="Ürün bulunamadı" />}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="max-w-[16rem]">{p.name} {p.isDemo && <DemoBadge />}{p.removedNote && <p className="text-xs text-red-600">{p.removedNote}</p>}</td>
            <td><Link className="link" href={`/admin/firmalar/${p.supplier.id}`}>{p.supplier.name}</Link></td>
            <td className="text-xs">{p.category.parent?.name} › {p.category.name}</td>
            <td className="whitespace-nowrap">{p.priceTiers[0] ? formatTL(p.priceTiers[0].unitPrice) : "—"}</td>
            <td className="whitespace-nowrap">{formatNumber(p.stock)} {p.unit}</td>
            <td>{formatNumber(p.views)}</td>
            <td><StatusBadge map={PRODUCT_STATUS} value={p.status} /></td>
            <td className="whitespace-nowrap">{formatDate(p.createdAt)}</td>
            <td>{p.status === "REMOVED" ? <ActionButton action={removeProductAction} fields={{ id: p.id }} label="Geri al" confirm="Ürün geri alınsın mı? (pasif olarak)" /> : <ActionButton action={removeProductAction} fields={{ id: p.id }} label="Yayından kaldır" className="btn btn-sm btn-outline text-red-600" confirm={`${p.name} yayından kaldırılsın mı?`} reason={{ label: "Gerekçe (tedarikçiye iletilir)", required: true }} />}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
