import { requireBuyerPage } from "@/lib/auth";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/forms";
import { Card, Notice, PageHeader } from "@/components/ui";
import { mainCategories } from "@/lib/catalog";
import { REGIONS, TR_CITIES, UNITS } from "@/lib/format";
import { createTenderAction } from "@/server/tender-actions";

export const metadata = { title: "Yeni İhale" };

export default async function NewTender() {
  const u = await requireBuyerPage("tenders");
  const cats = await mainCategories();
  const catOpts = cats.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} › ${s.name}` })));
  return (
    <>
      <PageHeader title="Yeni ihale oluştur" description="İhaleniz ilgili kategorideki doğrulanmış tedarikçilere bildirilir." back={{ href: "/firma/ihaleler", label: "İhaleler" }} />
      {u.company.status !== "APPROVED" && <div className="mb-4"><Notice tone="warn">İhale oluşturmak için firmanızın doğrulanmış olması gerekir.</Notice></div>}
      <Card>
        <ActionForm action={createTenderAction} schema="tender" className="space-y-5">
          <Input name="title" label="İhale başlığı" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select name="categoryId" label="Kategori" required placeholder="Seçin" options={catOpts} />
            <Select name="deliveryRegion" label="Teslimat bölgesi" required options={[...REGIONS, ...TR_CITIES].map((r) => ({ value: r, label: r }))} defaultValue={u.company.city ?? ""} />
          </div>
          <Textarea name="description" label="Açıklama" required rows={4} />
          <Textarea name="specs" label="Teknik özellikler" rows={4} placeholder="Standartlar, ölçüler, malzeme, sertifika gereksinimleri…" />
          <div className="grid gap-4 sm:grid-cols-4">
            <Input name="quantity" type="number" min={1} label="Miktar" required />
            <Select name="unit" label="Birim" required options={UNITS.map((x) => ({ value: x, label: x }))} />
            <Input name="deadline" type="date" label="Son katılım tarihi" required />
            <Input name="estimatedDelivery" type="date" label="Tahmini teslimat" />
          </div>
          <Input name="paymentTerms" label="Ödeme koşulları" required placeholder="Örn. teslimattan sonra 30 gün vadeli" />
          <Textarea name="specialTerms" label="Özel şartlar" rows={3} />
          <Input name="attachments" type="file" multiple accept="application/pdf,image/png,image/jpeg" label="Ek dosyalar (şartname, çizim vb.)" hint="En fazla 5 dosya · PDF/JPG/PNG · dosya başı 10 MB. Ekler yalnızca giriş yapmış kullanıcılar tarafından görüntülenebilir." />
          <Notice tone="info">Kapalı teklif sistemi: tedarikçiler birbirlerinin tekliflerini göremez. Teklifleri son katılım tarihinden sonra (veya ihaleyi erken kapattığınızda) görüntüleyebilirsiniz. Kazananı fiyat, teslim süresi, ürün özellikleri ve tedarikçi performansına göre siz seçersiniz.</Notice>
          <div className="flex justify-end"><SubmitButton className="btn btn-accent">İhaleyi yayınla</SubmitButton></div>
        </ActionForm>
      </Card>
    </>
  );
}
