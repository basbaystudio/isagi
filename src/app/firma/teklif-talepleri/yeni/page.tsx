import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, Notice, PageHeader } from "@/components/ui";
import { createRfqAction } from "@/server/trade-actions";
import { REGIONS, TR_CITIES, UNITS, formatTL } from "@/lib/format";
import { spGet, type SP } from "@/lib/list";

export const metadata = { title: "Yeni Teklif Talebi" };

export default async function NewRfq({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("rfq");
  const sp = await searchParams;
  const product = spGet(sp, "urun")
    ? await db.product.findFirst({ where: { id: spGet(sp, "urun"), status: "ACTIVE", supplier: { status: "APPROVED" } }, include: { supplier: true, priceTiers: { orderBy: { minQty: "asc" } } } })
    : null;
  const supplierId = product?.supplierId ?? spGet(sp, "tedarikci");
  const supplier = supplierId ? await db.company.findFirst({ where: { id: supplierId, type: "SUPPLIER", status: "APPROVED" } }) : null;
  const suppliers = supplier ? [] : await db.company.findMany({ where: { type: "SUPPLIER", status: "APPROVED" }, orderBy: { name: "asc" }, select: { id: true, name: true, city: true } });
  const supplierProducts = supplier && !product ? await db.product.findMany({ where: { supplierId: supplier.id, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];
  const regionOpts = [...REGIONS, ...TR_CITIES].map((r) => ({ value: r, label: r }));

  return (
    <>
      <PageHeader title="Yeni teklif talebi" description="Talebiniz seçtiğiniz tedarikçinin paneline iletilir; teklif geldiğinde bildirim alırsınız." back={{ href: "/firma/teklif-talepleri", label: "Teklif taleplerim" }} />
      {u.company.status !== "APPROVED" && <div className="mb-4"><Notice tone="warn">Teklif talebi gönderebilmek için firmanızın doğrulanmış olması gerekir.</Notice></div>}
      {!supplier ? (
        <Card title="1. Tedarikçi seçin">
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="label" htmlFor="tedarikci">Tedarikçi</label>
              <select id="tedarikci" name="tedarikci" className="input" required defaultValue="">
                <option value="" disabled>Seçin</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} – {s.city}</option>)}
              </select>
            </div>
            <button className="btn btn-primary">Devam et</button>
          </form>
          <p className="mt-3 text-xs text-slate-500">Birden fazla tedarikçiden aynı anda teklif almak için ihale oluşturabilirsiniz.</p>
        </Card>
      ) : (
        <Card title={`Tedarikçi: ${supplier.name}`}>
          <ActionForm action={createRfqAction} schema="rfq" className="space-y-4">
            <input type="hidden" name="supplierId" value={supplier.id} />
            {product ? (
              <>
                <input type="hidden" name="productId" value={product.id} />
                <Notice tone="info">
                  Ürün: <b>{product.name}</b> · Min. sipariş {product.moq} {product.unit} · Liste fiyatı {product.priceTiers[0] ? formatTL(product.priceTiers[0].unitPrice) : "—"}’dan başlayan
                </Notice>
              </>
            ) : (
              supplierProducts.length > 0 && <Select name="productId" label="Ürün (opsiyonel)" placeholder="Genel talep (belirli bir ürün değil)" options={supplierProducts.map((p) => ({ value: p.id, label: p.name }))} />
            )}
            <Input name="title" label="Talep başlığı" required defaultValue={product ? `${product.name.replace(" (Demo)", "")} alımı` : ""} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Input name="quantity" type="number" min={1} label="Miktar" required defaultValue={product?.moq ?? ""} />
              <Select name="unit" label="Birim" required defaultValue={product?.unit ?? "adet"} options={[...new Set([...(product ? [product.unit] : []), ...UNITS])].map((x) => ({ value: x, label: x }))} />
              <Input name="targetPrice" type="number" step="0.01" min={0} label="Hedef birim fiyat (TL, opsiyonel)" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select name="deliveryRegion" label="Teslimat bölgesi / ili" required defaultValue={u.company.city ?? ""} options={regionOpts} />
              <Input name="neededBy" type="date" label="İhtiyaç tarihi (opsiyonel)" />
            </div>
            <Textarea name="notes" label="Açıklama ve özel şartlar" rows={4} placeholder="Teknik gereksinimler, ambalaj, sevkiyat, ödeme tercihleri…" />
            <div className="flex justify-end"><SubmitButton className="btn btn-accent">Teklif talebini gönder</SubmitButton></div>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
