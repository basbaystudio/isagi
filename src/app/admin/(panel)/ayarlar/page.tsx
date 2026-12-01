import { requireAdminPage } from "@/lib/auth";
import { ActionForm, Checkbox, Input, SubmitButton, Textarea } from "@/components/forms";
import { Card, DL, Notice, PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { saveSettingsAction } from "@/server/admin-actions";
import { BASE_PATH } from "@/lib/paths";

export const metadata = { title: "Sistem Ayarları" };

export default async function Settings() {
  await requireAdminPage("settings.manage");
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Sistem Ayarları" description="Platform genelindeki ayarlar. Değişiklikler işlem kayıtlarına yazılır." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Genel ayarlar" className="lg:col-span-2">
          <ActionForm action={saveSettingsAction} schema="settings" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="platformName" label="Platform adı" required defaultValue={s.platformName} />
              <Input name="rfqExpiryDays" type="number" min={1} max={90} label="Teklif talebi geçerlilik süresi (gün)" required defaultValue={s.rfqExpiryDays} />
              <Input name="supportEmail" type="email" label="Destek e-postası" required defaultValue={s.supportEmail} />
              <Input name="supportPhone" label="Destek telefonu" required defaultValue={s.supportPhone} />
            </div>
            <Textarea name="announcement" label="Panel duyurusu (tüm firma panellerinin üstünde gösterilir)" rows={2} defaultValue={s.announcement ?? ""} />
            <Checkbox name="registrationOpen" label="Yeni firma kayıtları açık" defaultChecked={s.registrationOpen} />
            <div className="flex justify-end"><SubmitButton>Ayarları kaydet</SubmitButton></div>
          </ActionForm>
        </Card>
        <Card title="Sistem bilgisi">
          <DL items={[["Sürüm", "MVP 0.1"], ["Yayın yolu", BASE_PATH || "/"], ["Ödeme entegrasyonu", "Yok (manuel havale/EFT onayı)"], ["E-posta / SMS bildirimi", "Yok (yalnızca panel içi bildirim)"], ["Dosya depolama", "Sunucu disk (yetki kontrollü)"]]} />
          <div className="mt-4"><Notice tone="warn">Bu sürümde harici entegrasyonlar (ödeme, e-posta, SMS, e-fatura) bulunmamaktadır. Yol haritası için docs/ARCHITECTURE.md dosyasına bakın.</Notice></div>
        </Card>
      </div>
    </>
  );
}
