import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Input, SubmitButton } from "@/components/forms";
import { loginAction } from "@/server/auth-actions";
import { getCurrentUser } from "@/lib/auth";
import { homePathForRole } from "@/lib/permissions";

export const metadata = { title: "Giriş Yap" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await getCurrentUser();
  if (u) redirect(homePathForRole(u.role));
  const portal = sp.tur === "toptanci" ? "toptanci" : "firma";
  const isSupplier = portal === "toptanci";
  return (
    <AuthCard
      title={isSupplier ? "Toptancı Girişi" : "Firma Girişi"}
      subtitle={isSupplier ? "Üretici, toptancı ve tedarikçi firmalar için giriş" : "Ürün ve tedarikçi arayan alıcı firmalar için giriş"}
    >
      <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm font-medium">
        <Link href="/giris?tur=firma" className={`rounded-md py-2 text-center ${!isSupplier ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"}`}>Firma (Alıcı)</Link>
        <Link href="/giris?tur=toptanci" className={`rounded-md py-2 text-center ${isSupplier ? "bg-white text-navy-900 shadow-sm" : "text-slate-500"}`}>Toptancı</Link>
      </div>
      <ActionForm action={loginAction} schema="login" className="space-y-4">
        <input type="hidden" name="portal" value={portal} />
        <Input name="email" type="email" label="E-posta" autoComplete="email" required />
        <Input name="password" type="password" label="Şifre" autoComplete="current-password" required />
        <SubmitButton className={`btn w-full py-2.5 ${isSupplier ? "btn-accent" : "btn-primary"}`}>Giriş yap</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-slate-500">
        Hesabınız yok mu? <Link href={`/kayit?tur=${isSupplier ? "SUPPLIER" : "BUYER"}`} className="link">{isSupplier ? "Toptancı olarak başvurun" : "Firma olarak başvurun"}</Link>
      </p>
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
        <p className="font-semibold">Demo hesapları</p>
        <p className="mt-1"><code>{isSupplier ? "yaylasut@demo.isagi.local" : "deneme@isagi.local"}</code></p>
        <p><code>{isSupplier ? "tedarikci@demo.isagi.local" : "alici@demo.isagi.local"}</code></p>
        <p className="mt-1 text-slate-500">Demo şifresi platform yöneticisinden alınır (kaynak kodda tutulmaz).</p>
      </div>
    </AuthCard>
  );
}
