"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { action, flash, parse, reqStr } from "@/lib/action";
import { requireBuyer, requireSupplier } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { UserError } from "@/lib/errors";
import { isFilled, saveUpload } from "@/lib/storage";
import { assertLimit } from "@/lib/subscription";

function buildProductData(v: ReturnType<typeof parseProduct>) {
  return v;
}

function parseProduct(fd: FormData) {
  const v = parse("product", fd);
  const specs = v.specKey
    .map((k, i) => ({ key: k.trim(), value: (v.specValue[i] ?? "").trim() }))
    .filter((s) => s.key && s.value)
    .slice(0, 30);
  const variations = v.varName
    .map((n, i) => ({ name: n.trim(), options: (v.varOptions[i] ?? "").split(",").map((o) => o.trim()).filter(Boolean).slice(0, 30) }))
    .filter((x) => x.name && x.options.length)
    .slice(0, 10);
  const tiers: { minQty: number; unitPrice: number }[] = [];
  v.tierQty.forEach((q, i) => {
    const qs = q.trim();
    const ps = (v.tierPrice[i] ?? "").trim();
    if (!qs && !ps) return;
    const minQty = Number(qs);
    const unitPrice = Number(ps);
    if (!Number.isInteger(minQty) || minQty < 1) throw new UserError(`${i + 1}. fiyat kademesinde miktar geçerli bir tam sayı olmalıdır.`, { tierQty: "Geçersiz miktar." });
    if (!(unitPrice > 0)) throw new UserError(`${i + 1}. fiyat kademesinde birim fiyat 0'dan büyük olmalıdır.`, { tierPrice: "Geçersiz fiyat." });
    tiers.push({ minQty, unitPrice: Math.round(unitPrice * 100) / 100 });
  });
  if (!tiers.length) throw new UserError("En az bir fiyat kademesi girmelisiniz.", { tierQty: "En az bir kademe gerekli." });
  tiers.sort((a, b) => a.minQty - b.minQty);
  if (new Set(tiers.map((t) => t.minQty)).size !== tiers.length) throw new UserError("Aynı miktar için birden fazla fiyat kademesi olamaz.", { tierQty: "Miktarlar benzersiz olmalı." });
  if (tiers[0].minQty < v.moq) throw new UserError("İlk fiyat kademesi minimum sipariş miktarından küçük olamaz.", { tierQty: "İlk kademe ≥ minimum sipariş." });
  return { ...v, specs, variations, tiers };
}

async function assertLeafCategory(categoryId: string) {
  const c = await db.category.findFirst({ where: { id: categoryId, isActive: true }, include: { _count: { select: { children: true } } } });
  if (!c) throw new UserError("Kategori bulunamadı.", { categoryId: "Geçerli bir kategori seçin." });
  if (c._count.children > 0) throw new UserError("Lütfen bir alt kategori seçin.", { categoryId: "Alt kategori seçin." });
}

async function saveImages(fd: FormData, companyId: string, userId: string, productId: string, existingCount: number) {
  const files = fd.getAll("images").filter(isFilled);
  if (existingCount + files.length > 6) throw new UserError("Bir ürün için en fazla 6 görsel yükleyebilirsiniz.");
  let order = existingCount;
  for (const f of files) {
    const s = await saveUpload(f, { purpose: "PRODUCT_IMAGE", visibility: "PUBLIC", ownerCompanyId: companyId, uploadedById: userId, accept: ["image"] });
    await db.productImage.create({ data: { productId, fileId: s.id, sortOrder: order++ } });
  }
}

export const createProductAction = action(async (fd) => {
  const u = await requireSupplier("products");
  const v = buildProductData(parseProduct(fd));
  await assertLeafCategory(v.categoryId);
  const count = await db.product.count({ where: { supplierId: u.company.id, status: { not: "REMOVED" } } });
  await assertLimit(u.company.id, "maxProducts", count);
  const p = await db.product.create({
    data: {
      supplierId: u.company.id,
      categoryId: v.categoryId,
      name: v.name,
      description: v.description,
      specs: v.specs,
      variations: v.variations,
      stock: v.stock,
      unit: v.unit,
      moq: v.moq,
      regions: v.regions,
      status: v.status,
      priceTiers: { create: v.tiers },
    },
  });
  await saveImages(fd, u.company.id, u.id, p.id, 0);
  await audit(u, "product.create", "Product", p.id, { name: p.name });
  await flash(
    u.company.status === "APPROVED"
      ? "Ürün eklendi ve yayına alındı."
      : "Ürün kaydedildi. Firmanızın doğrulaması tamamlandığında alıcılar tarafından görüntülenebilecek.",
  );
  redirect(`/toptanci/urunler/${p.id}`);
});

export const updateProductAction = action(async (fd) => {
  const u = await requireSupplier("products");
  const p = await db.product.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id }, include: { images: true } });
  if (!p) throw new UserError("Ürün bulunamadı.");
  if (p.status === "REMOVED") throw new UserError("Bu ürün ISAGI tarafından yayından kaldırıldığı için düzenlenemez. Destek ekibiyle iletişime geçin.");
  const v = parseProduct(fd);
  await assertLeafCategory(v.categoryId);
  const remove = fd.getAll("removeImage[]").map(String);
  const toRemove = p.images.filter((i) => remove.includes(i.id));
  await db.$transaction([
    db.product.update({
      where: { id: p.id },
      data: { categoryId: v.categoryId, name: v.name, description: v.description, specs: v.specs, variations: v.variations, stock: v.stock, unit: v.unit, moq: v.moq, regions: v.regions, status: v.status },
    }),
    db.priceTier.deleteMany({ where: { productId: p.id } }),
    db.priceTier.createMany({ data: v.tiers.map((t) => ({ ...t, productId: p.id })) }),
    db.productImage.deleteMany({ where: { id: { in: toRemove.map((i) => i.id) } } }),
  ]);
  await saveImages(fd, u.company.id, u.id, p.id, p.images.length - toRemove.length);
  await audit(u, "product.update", "Product", p.id);
  return "Ürün güncellendi.";
});

export const toggleProductStatusAction = action(async (fd) => {
  const u = await requireSupplier("products");
  const p = await db.product.findFirst({ where: { id: reqStr(fd, "id"), supplierId: u.company.id, status: { in: ["ACTIVE", "PASSIVE"] } } });
  if (!p) throw new UserError("Ürün bulunamadı.");
  const status = p.status === "ACTIVE" ? "PASSIVE" : "ACTIVE";
  await db.product.update({ where: { id: p.id }, data: { status } });
  await audit(u, "product.status", "Product", p.id, { status });
  return status === "ACTIVE" ? "Ürün yayına alındı." : "Ürün pasife alındı.";
});

export const toggleFavoriteAction = action(async (fd) => {
  const u = await requireBuyer();
  const productId = (fd.get("productId") as string) || null;
  const supplierId = (fd.get("supplierId") as string) || null;
  if (!productId && !supplierId) throw new UserError("Geçersiz istek.");
  const where = productId ? { companyId_productId: { companyId: u.company.id, productId } } : { companyId_supplierId: { companyId: u.company.id, supplierId: supplierId! } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const existing = await db.favorite.findUnique({ where: where as any });
  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
    return "Favorilerden çıkarıldı.";
  }
  if (productId && !(await db.product.findFirst({ where: { id: productId, status: "ACTIVE" } }))) throw new UserError("Ürün bulunamadı.");
  if (supplierId && !(await db.company.findFirst({ where: { id: supplierId, type: "SUPPLIER" } }))) throw new UserError("Tedarikçi bulunamadı.");
  await db.favorite.create({ data: { companyId: u.company.id, productId, supplierId } });
  return "Favorilere eklendi.";
});
