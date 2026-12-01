import { requireSupplierPage } from "@/lib/auth";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, Notice, PageHeader } from "@/components/ui";
import { mainCategories } from "@/lib/catalog";
import { REGIONS, TR_CITIES, UNITS } from "@/lib/format";
import { createTenderAction } from "@/server/tender-actions";

export const metadata = { title: "Yeni İhale" };

export default async function NewTender() {
  const u = await requireSupplierPage("tenders");
  const cats = await mainCategories();
  const catOpts = cats.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} › ${s.name}` })));
  return (
    <>
      <PageHeader title="Yeni ihale aç" description="İhaleniz bu kategoriyle ilgilenen doğrulanmış alıcı firmalara bildirilir." back={{ href: "/toptanci/ihaleler", label: "İhalelerim" }} />
      {u.company.status !== "APPROVED" && <div className="mb-4"><Notice tone="warn">İhale açmak için firmanızın doğrulanmış olması gerekir.</Notice></div>}
      <Card>
        <ActionForm action={createTenderAction} schema="tender" className="space-y-5">
          <Input name="title" label="İhale başlığı" required placeholder="Örn. 20 ton kırmızı mercimek – toplu satış" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select name="categoryId" label="Kategori" required placeholder="Seçin" options={catOpts} />
            <Select name="deliveryRegion" label="Teslimat / sevk bölgesi" required options={[...REGIONS, ...TR_CITIES].map((r) => ({ value: r, label: r }))} defaultValue={u.company.city ?? ""} />
          </div>
          <Textarea name="description" label="Açıklama" required rows={4} placeholder="Ürün, kalite, ambalaj ve satış koşulları…" />
          <Textarea name="specs" label="Ürün / teknik özellikler" rows={4} placeholder="Standartlar, sertifikalar, ölçüler, menşei…" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input name="quantity" type="number" min={1} label="Satılacak miktar" required />
            <Select name="unit" label="Birim" required options={UNITS.map((x) => ({ value: x, label: x }))} />
            <Input name="startPrice" type="number" step="0.01" min={0} label="Başlangıç birim fiyatı (TL, opsiyonel)" hint="Bu fiyatın altındaki teklifler kabul edilmez." />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input name="deadline" type="date" label="Son katılım tarihi" required />
            <Input name="estimatedDelivery" type="date" label="Tahmini sevk tarihi" />
          </div>
          <Input name="paymentTerms" label="Beklenen ödeme koşulları" required placeholder="Örn. %50 peşin, kalanı teslimatta" />
          <Textarea name="specialTerms" label="Özel şartlar" rows={3} />
          <Input name="attachments" type="file" multiple accept="application/pdf,image/png,image/jpeg" label="Ek dosyalar (analiz raporu, fotoğraf vb.)" hint="En fazla 5 dosya · PDF/JPG/PNG. Ekler yalnızca giriş yapmış kullanıcılar tarafından görüntülenebilir." />
          <Notice tone="info">Kapalı teklif sistemi: alıcı firmalar birbirlerinin tekliflerini göremez. Teklifleri son katılım tarihinden sonra (veya ihaleyi erken kapattığınızda) görüntülersiniz. Kazananı fiyat, miktar, ödeme koşulları ve alıcının geçmiş performansına göre siz seçersiniz.</Notice>
          <div className="flex justify-end"><SubmitButton className="btn btn-accent">İhaleyi yayınla</SubmitButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
