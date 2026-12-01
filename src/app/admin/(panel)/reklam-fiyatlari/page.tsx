import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, PageHeader } from "@/components/ui";
import { AD_SLOT_TYPE } from "@/lib/labels";
import { updateAdPricesAction } from "@/server/admin-actions";

export const metadata = { title: "Reklam Fiyatlandırması" };

export default async function AdPricing() {
  await requireAdminPage("ads.manage");
  const cats = await db.category.findMany({ where: { parentId: null }, orderBy: { sortOrder: "asc" }, include: { adSlots: true } });
  const types = Object.keys(AD_SLOT_TYPE);
  return (
    <>
      <PageHeader title="Reklam Fiyatlandırması" description="Kategori ve reklam türüne göre günlük fiyatlar (TL, KDV hariç). Değişiklikler yeni başvurularda geçerlidir." />
      <Notice tone="info">Onaylanmış kampanyaların tutarı başvuru anındaki fiyatla sabittir. Tüm fiyat değişiklikleri işlem kayıtlarına yazılır.</Notice>
      <ActionForm action={updateAdPricesAction} className="mt-4">
        <div className="card overflow-x-auto">
          <table className="tbl min-w-[860px]">
            <thead><tr><th>Kategori</th>{types.map((t) => <th key={t} className="text-right">{AD_SLOT_TYPE[t][0]}</th>)}</tr></thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}</td>
                  {types.map((t) => {
                    const s = c.adSlots.find((x) => x.type === t);
                    return <td key={t} className="text-right">{s ? <input name={`price_${s.id}`} type="number" step="0.01" min={0} defaultValue={Number(s.pricePerDay)} className="input w-28 text-right" aria-label={`${c.name} ${AD_SLOT_TYPE[t][0]}`} /> : <span className="text-xs text-slate-400">alan yok</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-end"><SubmitButton>Fiyatları kaydet</SubmitButton></div>
      </ActionForm>
    </>
  );
}
