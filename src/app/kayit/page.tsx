import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, CheckboxGroup, Input, Select, SubmitButton, Checkbox } from "@/components/forms";
import { registerAction } from "@/server/auth-actions";
import { getCurrentUser } from "@/lib/auth";
import { homePathForRole } from "@/lib/permissions";
import { db } from "@/lib/db";
import { TR_CITIES } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { Notice } from "@/components/ui";
import { PlanPicker } from "@/components/plan-picker";

export const metadata = { title: "Kayıt Ol" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getCurrentUser();
  if (u) redirect(homePathForRole(u.role));
  const [cats, pkgs, settings] = await Promise.all([
    db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.package.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
  ]);
  const type = sp.tur === "SUPPLIER" ? "SUPPLIER" : sp.tur === "BUYER" ? "BUYER" : "";
  return (
    <AuthCard wide title="ISAGI'ye firma başvurusu" subtitle="Başvurunuz ISAGI ekibi tarafından incelenir. Doğrulama tamamlanınca tüm ticari işlemleri kullanabilirsiniz.">
      {!settings.registrationOpen ? (
        <Notice tone="warn">Yeni üye kayıtları geçici olarak kapalıdır.</Notice>
      ) : (
        <ActionForm action={registerAction} schema="register" className="space-y-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">1. Firma türü ve üyelik paketi</h2>
          <PlanPicker plans={pkgs.map((p) => ({ id: p.id, name: p.name, audience: p.audience, tier: p.tier, monthly: Number(p.monthlyFee), yearly: Number(p.yearlyFee), trialDays: p.trialDays, features: p.features }))} defaultType={type} defaultPlan={sp.paket} />
          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">2. Firma bilgileri</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="companyName" label="Firma unvanı" required className="sm:col-span-2" />
              <Input name="taxNumber" label="Vergi no / TCKN" required inputMode="numeric" maxLength={11} />
              <Input name="taxOffice" label="Vergi dairesi" required />
              <Select name="city" label="İl" required placeholder="Seçin" options={TR_CITIES.map((c) => ({ value: c, label: c }))} />
            </div>
            <CheckboxGroup name="sectors" label="Faaliyet alanları" options={cats.map((c) => ({ value: c.name, label: c.name }))} columns={4} />
          </section>
          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">3. Yetkili kişi ve hesap</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="name" label="Ad soyad" required autoComplete="name" />
              <Input name="phone" label="Telefon" required type="tel" placeholder="05xx xxx xx xx" />
              <Input name="email" label="E-posta" required type="email" autoComplete="email" className="sm:col-span-2" />
              <Input name="password" label="Şifre" type="password" required minLength={10} hint="En az 10 karakter, harf ve rakam içermeli." autoComplete="new-password" />
              <Input name="passwordConfirm" label="Şifre (tekrar)" type="password" required autoComplete="new-password" />
            </div>
          </section>
          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">4. Onay</h2>
            <p className="text-xs text-slate-500">Ödeme bilgisi istenmez; deneme süresi sonunda üyeliğinizi havale/EFT ile aktifleştirirsiniz. <Link href="/fiyatlandirma" className="link" target="_blank">Paket karşılaştırması</Link></p>
            <Checkbox name="kvkk" label="Kullanım koşullarını ve KVKK aydınlatma metnini okudum, kabul ediyorum." />
          </section>
          <SubmitButton className="btn btn-accent w-full py-3">Başvuruyu oluştur</SubmitButton>
          <p className="text-center text-sm text-slate-500">Zaten hesabınız var mı? <Link href="/giris" className="link">Giriş yapın</Link></p>
        </ActionForm>
      )}
    </AuthCard>
  );
}
