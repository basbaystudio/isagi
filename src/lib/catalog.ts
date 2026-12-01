import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

/** Alıcıların görebileceği ürünler: yayında ve tedarikçisi onaylı ya da doğrulama sürecinde. */
export const visibleProductWhere: Prisma.ProductWhereInput = {
  status: "ACTIVE",
  supplier: { type: "SUPPLIER", status: { in: ["APPROVED", "IN_REVIEW"] } },
};

export const visibleSupplierWhere: Prisma.CompanyWhereInput = { type: "SUPPLIER", status: { in: ["APPROVED", "IN_REVIEW"] } };

export const productCardInclude = {
  images: { take: 1, orderBy: { sortOrder: "asc" as const } },
  priceTiers: { orderBy: { minQty: "asc" as const } },
  category: { include: { parent: true } },
  supplier: { select: { id: true, name: true, city: true, status: true, rating: true, ratingCount: true, isDemo: true, isPremium: true } },
} satisfies Prisma.ProductInclude;

export type ProductCardData = Prisma.ProductGetPayload<{ include: typeof productCardInclude }>;

/** Ana kategori ve tüm alt kategorilerinin id listesi. */
export async function categoryTreeIds(categoryId: string) {
  const c = await db.category.findUnique({ where: { id: categoryId }, include: { children: { select: { id: true } } } });
  if (!c) return [];
  return [c.id, ...c.children.map((x) => x.id)];
}

export async function mainCategories() {
  return db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" }, include: { children: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } } });
}

export function unitPriceFor(tiers: { minQty: number; unitPrice: Prisma.Decimal | number }[], qty: number) {
  let p = tiers[0] ? Number(tiers[0].unitPrice) : 0;
  for (const t of tiers) if (qty >= t.minQty) p = Number(t.unitPrice);
  return p;
}
