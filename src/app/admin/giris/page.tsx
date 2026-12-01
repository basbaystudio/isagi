import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { ActionForm, Input, SubmitButton } from "@/components/forms";
import { adminLoginAction } from "@/server/auth-actions";
import { getCurrentUser } from "@/lib/auth";
import { isAdminRole } from "@/lib/permissions";

export const metadata = { title: "Yönetim Girişi" };

export default async function AdminLoginPage() {
  const u = await getCurrentUser();
  if (u && isAdminRole(u.role)) redirect("/admin");
  return (
    <AuthCard dark title="ISAGI Yönetim Merkezi" subtitle="Yalnızca platform yöneticileri ve yetkili personel içindir. Tüm girişler kayıt altına alınır.">
      <ActionForm action={adminLoginAction} schema="login" className="space-y-4">
        <Input name="email" type="email" label="E-posta" autoComplete="username" required />
        <Input name="password" type="password" label="Şifre" autoComplete="current-password" required />
        <SubmitButton className="btn btn-accent w-full py-2.5">Yönetim paneline giriş</SubmitButton>
      </ActionForm>
    </AuthCard>
  );
}
