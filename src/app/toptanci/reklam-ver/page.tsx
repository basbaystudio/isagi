import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Input, Select, SubmitButton } from "@/components/forms";
import { AdCalendar } from "@/components/ad-calendar";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { AD_SLOT_TYPE } from "@/lib/labels";
import { formatTL, toDateInput } from "@/lib/format";
import { spGet, type SP } from "@/lib/list";
import { companyBalance } from "@/lib/subscription";
import { applyAdAction } from "@/server/company-actions";

export const metadata = { title: "Reklam Ver" };

const TYPE_DESC: Record<string, string> = {
  CATEGORY_TOP_BANNER: "Kategori banner’ı: ISAGI ana sayfasında sektör kartının üstünde; alıcı panelinde Kategoriler sayfasında, kategori sayfasının ve o kategoride yapılan ürün aramasının en üstünde gösterilir. En yüksek görünürlük.",
  CATEGORY_INLINE: "Kategori ürün listesinin ortasında yatay reklam alanı.",
  SPONSORED_PRODUCT: "Ürününüz kategori sayfasında ve ürün aramasında “Sponsorlu” olarak üstte gösterilir.",
  FEATURED_SUPPLIER: "Firmanız kategori sayfasında öne çıkan tedarikçiler arasında yer alır.",
  FEATURED_PRODUCT_LIST: "Ürününüz kategori sayfasındaki öne çıkarılmış ürünler listesinde yer alır.",
};

export default async function ApplyAd({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("ads");
  const sp = await searchParams;
  const slotId = spGet(sp, "alan");
  const [cats, slot, balance, products] = await Promise.all([
    db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" }, include: { adSlots: { where: { isActive: true }, orderBy: { type: "asc" } } } }),
    slotId ? db.adSlot.findFirst({ where: { id: slotId, isActive: true }, include: { category: true } }) : null,
    companyBalance(u.company.id),
    db.product.findMany({ where: { supplierId: u.company.id, status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Reklam Ver" description="Her kategorinin kendine ait reklam alanları vardır. Reklamlar ISAGI onayından sonra yayına alınır." />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
        <span>Kullanılabilir bakiye: <b className="text-navy-900">{formatTL(balance)}</b></span>
        <Link href="/toptanci/bakiye" className="link">Bakiye yükle</Link>
      </div>
      {!slot ? (
        <div className="space-y-6">
          {cats.map((c) => (
            <Card key={c.id} title={c.name} pad={false}>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Alan</th><th>Açıklama</th><th className="text-right">Günlük</th><th>Süre</th><th></th></tr></thead>
                  <tbody>
                    {c.adSlots.map((s) => (
                      <tr key={s.id}>
                        <td><StatusBadge map={AD_SLOT_TYPE} value={s.type} /></td>
                        <td className="max-w-md text-xs text-slate-600">{s.description ?? TYPE_DESC[s.type]}</td>
                        <td className="whitespace-nowrap text-right font-semibold">{formatTL(s.pricePerDay)}</td>
                        <td className="whitespace-nowrap text-xs">{s.minDays}–{s.maxDays} gün</td>
                        <td><Link href={`/toptanci/reklam-ver?alan=${s.id}`} className="btn btn-accent btn-sm">Seç</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card title={`${slot.category.name} – müsaitlik takvimi (60 gün)`} className="lg:col-span-3">
            <AdCalendar slotId={slot.id} />
            <p className="mt-4 text-sm text-slate-600">{slot.description ?? TYPE_DESC[slot.type]}</p>
          </Card>
          <Card title="Başvuru" className="lg:col-span-2">
            <div className="mb-4 space-y-1 text-sm">
              <p><StatusBadge map={AD_SLOT_TYPE} value={slot.type} /> · {slot.category.name}</p>
              <p>Günlük fiyat: <b>{formatTL(slot.pricePerDay)}</b> · Kapasite: {slot.capacity} reklam / gün · Süre: {slot.minDays}–{slot.maxDays} gün</p>
              <p className="text-xs text-slate-500">Toplam tutar = gün sayısı × günlük fiyat. Tutar, başvuru onaylandığında bakiyenizden düşülür.</p>
            </div>
            <ActionForm action={applyAdAction} schema="adApplication" className="space-y-3" redirectTo="/toptanci/reklamlar">
              <input type="hidden" name="slotId" value={slot.id} />
              <Input name="title" label="Kampanya adı" required />
              <Select name="productId" label="Tanıtılacak ürün" placeholder={slot.type === "FEATURED_SUPPLIER" || slot.type === "CATEGORY_TOP_BANNER" ? "Firma profili (ürün seçilmedi)" : "Seçin"} options={products.map((p) => ({ value: p.id, label: p.name }))} />
              <Input name="headline" label="Reklam metni" maxLength={140} placeholder="Örn. Toptan alımlarda %10 indirim" />
              <div className="grid grid-cols-2 gap-3">
                <Input name="startDate" type="date" label="Başlangıç" required defaultValue={toDateInput(new Date(Date.now() + 2 * 864e5))} />
                <Input name="endDate" type="date" label="Bitiş" required defaultValue={toDateInput(new Date(Date.now() + (slot.minDays + 1) * 864e5))} />
              </div>
              {["CATEGORY_TOP_BANNER", "CATEGORY_INLINE"].includes(slot.type) && <Input name="creative" type="file" accept="image/png,image/jpeg,image/webp" label="Banner görseli (opsiyonel)" hint="Önerilen 1200×240 px · en fazla 5 MB. Görsel yoksa reklam metniyle kurumsal banner oluşturulur." />}
              <Notice tone="info">Reklamınız ISAGI ekibinin onayından sonra seçtiğiniz tarihlerde yayınlanır.</Notice>
              <SubmitButton className="btn btn-accent w-full">Başvuruyu gönder</SubmitButton>
            </ActionForm>
            <Link href="/toptanci/reklam-ver" className="mt-3 inline-block text-sm text-slate-500 hover:underline">← Başka alan seç</Link>
          </Card>
        </div>
      )}
    </>
  );
}
