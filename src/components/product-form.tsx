"use client";
import { useState } from "react";
import { ActionForm, CheckboxGroup, FieldError, Input, Select, SubmitButton, Textarea, type ActionState } from "./forms";

type Action = (p: ActionState | undefined, fd: FormData) => Promise<ActionState>;
type Initial = {
  id?: string;
  name?: string;
  categoryId?: string;
  description?: string;
  stock?: number;
  unit?: string;
  moq?: number;
  regions?: string[];
  status?: string;
  specs?: { key: string; value: string }[];
  variations?: { name: string; options: string[] }[];
  tiers?: { minQty: number; unitPrice: number }[];
  images?: { id: string; url: string }[];
};

function Rows<T>({ rows, setRows, empty, render, addLabel, max = 30 }: { rows: T[]; setRows: (r: T[]) => void; empty: T; render: (r: T, i: number) => React.ReactNode; addLabel: string; max?: number }) {
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="grid flex-1 gap-2 sm:grid-cols-2">{render(r, i)}</div>
          <button type="button" className="btn btn-ghost btn-sm mt-0.5 text-red-600" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Satırı sil">✕</button>
        </div>
      ))}
      {rows.length < max && <button type="button" className="btn btn-outline btn-sm" onClick={() => setRows([...rows, empty])}>+ {addLabel}</button>}
    </div>
  );
}

export function ProductForm({ action, categories, units, regions, initial = {} }: { action: Action; categories: { value: string; label: string }[]; units: string[]; regions: string[]; initial?: Initial }) {
  const [specs, setSpecs] = useState(initial.specs?.length ? initial.specs : [{ key: "", value: "" }]);
  const [vars, setVars] = useState(initial.variations?.map((v) => ({ name: v.name, options: v.options.join(", ") })) ?? []);
  const [tiers, setTiers] = useState(initial.tiers?.length ? initial.tiers.map((t) => ({ q: String(t.minQty), p: String(t.unitPrice) })) : [{ q: "100", p: "" }, { q: "500", p: "" }, { q: "1000", p: "" }]);
  const unitOpts = [...new Set([...(initial.unit ? [initial.unit] : []), ...units])].map((u) => ({ value: u, label: u }));
  return (
    <ActionForm action={action} schema="product" className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <section className="card card-pad space-y-4">
        <h2 className="font-semibold text-navy-900">Temel bilgiler</h2>
        <Input name="name" label="Ürün adı" required defaultValue={initial.name} />
        <Select name="categoryId" label="Kategori (ana › alt)" required placeholder="Seçin" options={categories} defaultValue={initial.categoryId ?? ""} />
        <Textarea name="description" label="Ürün açıklaması" required rows={5} defaultValue={initial.description} hint="En az 20 karakter. Kullanım alanı, kalite, ambalaj gibi bilgileri ekleyin." />
        <div className="grid gap-4 sm:grid-cols-4">
          <Input name="stock" type="number" min={0} label="Stok miktarı" required defaultValue={initial.stock ?? 0} />
          <Select name="unit" label="Birim" required options={unitOpts} defaultValue={initial.unit ?? "adet"} />
          <Input name="moq" type="number" min={1} label="Min. sipariş" required defaultValue={initial.moq ?? 1} />
          <Select name="status" label="Yayın durumu" options={[{ value: "ACTIVE", label: "Yayında" }, { value: "PASSIVE", label: "Pasif (taslak)" }]} defaultValue={initial.status === "PASSIVE" ? "PASSIVE" : "ACTIVE"} />
        </div>
        <CheckboxGroup name="regions" label="Teslimat bölgeleri" options={regions.map((r) => ({ value: r, label: r }))} defaultValues={initial.regions ?? ["Tüm Türkiye"]} columns={4} />
      </section>

      <section className="card card-pad space-y-3">
        <div>
          <h2 className="font-semibold text-navy-900">Kademeli fiyatlandırma</h2>
          <p className="text-sm text-slate-500">Her miktar eşiği için birim fiyat girin (KDV hariç, TL). Alıcı, sipariş miktarına göre ilgili kademenin fiyatını görür.</p>
        </div>
        <Rows
          rows={tiers}
          setRows={setTiers}
          empty={{ q: "", p: "" }}
          addLabel="Kademe ekle"
          max={10}
          render={(t, i) => (
            <>
              <input className="input" name="tierQty[]" type="number" min={1} placeholder="Min. miktar" value={t.q} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} aria-label="Minimum miktar" />
              <input className="input" name="tierPrice[]" type="number" min={0.01} step="0.01" placeholder="Birim fiyat (TL)" value={t.p} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, p: e.target.value } : x)))} aria-label="Birim fiyat" />
            </>
          )}
        />
        <FieldError name="tierQty" />
        <FieldError name="tierPrice" />
      </section>

      <section className="card card-pad space-y-3">
        <h2 className="font-semibold text-navy-900">Teknik özellikler</h2>
        <Rows
          rows={specs}
          setRows={setSpecs}
          empty={{ key: "", value: "" }}
          addLabel="Özellik ekle"
          render={(s, i) => (
            <>
              <input className="input" name="specKey[]" placeholder="Özellik (örn. Malzeme)" value={s.key} onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} aria-label="Özellik adı" />
              <input className="input" name="specValue[]" placeholder="Değer (örn. Paslanmaz çelik)" value={s.value} onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} aria-label="Özellik değeri" />
            </>
          )}
        />
      </section>

      <section className="card card-pad space-y-3">
        <div>
          <h2 className="font-semibold text-navy-900">Ürün varyasyonları</h2>
          <p className="text-sm text-slate-500">Örn. Renk: Beyaz, Siyah · Boyut: S, M, L (seçenekleri virgülle ayırın).</p>
        </div>
        <Rows
          rows={vars}
          setRows={setVars}
          empty={{ name: "", options: "" }}
          addLabel="Varyasyon ekle"
          max={10}
          render={(v, i) => (
            <>
              <input className="input" name="varName[]" placeholder="Varyasyon adı" value={v.name} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Varyasyon adı" />
              <input className="input" name="varOptions[]" placeholder="Seçenekler (virgülle)" value={v.options} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, options: e.target.value } : x)))} aria-label="Seçenekler" />
            </>
          )}
        />
      </section>

      <section className="card card-pad space-y-3">
        <h2 className="font-semibold text-navy-900">Ürün görselleri</h2>
        {initial.images && initial.images.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {initial.images.map((im) => (
              <label key={im.id} className="relative cursor-pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt="" className="h-20 w-20 rounded-lg border object-cover" />
                <span className="mt-1 flex items-center gap-1 text-xs text-red-600"><input type="checkbox" name="removeImage[]" value={im.id} /> Sil</span>
              </label>
            ))}
          </div>
        )}
        <Input name="images" type="file" multiple accept="image/png,image/jpeg,image/webp" hint="En fazla 6 görsel · JPG, PNG, WEBP · görsel başı 5 MB" />
      </section>

      <div className="flex justify-end gap-2">
        <SubmitButton className="btn btn-accent px-6">{initial.id ? "Değişiklikleri kaydet" : "Ürünü kaydet"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
