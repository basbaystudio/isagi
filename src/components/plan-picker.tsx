"use client";
import { useState } from "react";
import { FieldError } from "./forms";

export type PlanOption = { id: string; name: string; audience: string; tier: string; monthly: number; yearly: number; trialDays: number; features: string[] };

const tl = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(n);

/** Kayıt formunda firma türü + ödeme dönemi + paket seçimi. */
export function PlanPicker({ plans, defaultType, defaultPlan }: { plans: PlanOption[]; defaultType: string; defaultPlan?: string }) {
  const initialType = defaultType || plans.find((p) => p.id === defaultPlan)?.audience || "";
  const [type, setType] = useState(initialType);
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [plan, setPlan] = useState(defaultPlan ?? "");
  const visible = plans.filter((p) => p.audience === type || p.audience === "BOTH");
  return (
    <div className="space-y-4">
      <div>
        <p className="label">Firma türü <span className="text-red-500">*</span></p>
        <div className="grid gap-2 sm:grid-cols-2">
          {[["BUYER", "Firma (Alıcı)", "Ürün ve toptancı arıyorum, teklif istiyor ve ihalelere katılıyorum."], ["SUPPLIER", "Toptancı / Tedarikçi", "Üretici, toptancı veya distribütörüm; ürünlerimi satıyor ve ihale açıyorum."]].map(([v, l, d]) => (
            <label key={v} className={`cursor-pointer rounded-xl border p-3 ${type === v ? "border-navy-700 bg-navy-50 ring-1 ring-navy-700" : "border-slate-200 hover:bg-slate-50"}`}>
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => { setType(v); setPlan(""); }} className="sr-only" />
              <span className="block font-semibold text-navy-900">{l}</span>
              <span className="text-xs text-slate-500">{d}</span>
            </label>
          ))}
        </div>
        <FieldError name="type" />
      </div>
      {type && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label mb-0">Üyelik paketi <span className="text-red-500">*</span></p>
            <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
              {(["MONTHLY", "YEARLY"] as const).map((c) => (
                <button key={c} type="button" onClick={() => setCycle(c)} className={`rounded-md px-3 py-1 ${cycle === c ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"}`}>{c === "MONTHLY" ? "Aylık" : "Yıllık (2 ay hediye)"}</button>
              ))}
            </div>
          </div>
          <input type="hidden" name="billingCycle" value={cycle} />
          <div className="grid gap-3 sm:grid-cols-2">
            {visible.map((p) => {
              const premium = p.tier === "PREMIUM";
              const sel = plan === p.id;
              return (
                <label key={p.id} className={`relative cursor-pointer rounded-xl border p-4 ${sel ? (premium ? "border-brand-500 ring-2 ring-brand-500" : "border-navy-700 ring-2 ring-navy-700") : premium ? "border-brand-200 bg-brand-50/40" : "border-slate-200"}`}>
                  <input type="radio" name="packageId" value={p.id} checked={sel} onChange={() => setPlan(p.id)} className="sr-only" />
                  {premium && <span className="absolute -top-2.5 right-3 rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Premium</span>}
                  <span className="block font-bold text-navy-900">{p.name}</span>
                  <span className="mt-1 block text-xl font-black text-navy-900">{tl(cycle === "MONTHLY" ? p.monthly : p.yearly)}<span className="text-xs font-medium text-slate-500"> / {cycle === "MONTHLY" ? "ay" : "yıl"}</span></span>
                  <span className="text-xs font-semibold text-emerald-700">İlk {p.trialDays} gün ücretsiz</span>
                  <ul className="mt-2 space-y-0.5 text-xs text-slate-600">{p.features.slice(0, 4).map((f) => <li key={f}>✓ {f}</li>)}</ul>
                </label>
              );
            })}
          </div>
          <FieldError name="packageId" />
        </div>
      )}
    </div>
  );
}
