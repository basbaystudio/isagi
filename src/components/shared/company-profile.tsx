import type { Company } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, CheckboxGroup, Input, ModalForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { Avatar, Badge, Card, DL, Notice, PageHeader, StatusBadge, Timeline } from "@/components/ui";
import { formatDate, formatDateTime, REGIONS, TR_CITIES } from "@/lib/format";
import { APPEAL_STATUS, COMPANY_STATUS, RISK_LEVEL } from "@/lib/labels";
import { fileUrl } from "@/lib/storage";
import { riskAppealAction, submitForReviewAction, updateCompanyProfileAction, uploadDocumentAction } from "@/server/company-actions";
import { changePasswordAction } from "@/server/auth-actions";

const DOC_TYPES = ["Vergi levhası", "Ticaret sicil gazetesi", "İmza sirküleri", "Faaliyet belgesi", "Kalite / ISO belgesi", "Diğer"].map((d) => ({ value: d, label: d }));

export async function CompanyProfilePage({ company, isOwner, title }: { company: Company; isOwner: boolean; title: string }) {
  const [cats, docs, history, riskEvents] = await Promise.all([
    db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.companyDocument.findMany({ where: { companyId: company.id }, include: { file: true }, orderBy: { createdAt: "desc" } }),
    db.companyStatusHistory.findMany({ where: { companyId: company.id }, orderBy: { createdAt: "desc" } }),
    isOwner ? db.riskEvent.findMany({ where: { companyId: company.id }, include: { appeals: true }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const canSubmit = isOwner && ["NEW", "DOCS_REQUESTED", "REJECTED"].includes(company.status);
  return (
    <>
      <PageHeader title={title} description="Firma bilgileriniz, doğrulama belgeleriniz ve hesap güvenliğiniz." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Firma bilgileri">
            {isOwner ? (
              <ActionForm action={updateCompanyProfileAction} schema="companyProfile" className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar name={company.name} src={fileUrl(company.logoFileId)} size={64} />
                  <Input name="logo" type="file" accept="image/png,image/jpeg,image/webp" label="Logo" hint="PNG, JPG veya WEBP · en fazla 5 MB" className="flex-1" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input name="name" label="Firma unvanı" defaultValue={company.name} required className="sm:col-span-2" />
                  <Input name="taxNumber" label="Vergi no" defaultValue={company.taxNumber} disabled hint="Vergi numarası değişikliği için destek talebi oluşturun." />
                  <Input name="taxOffice" label="Vergi dairesi" defaultValue={company.taxOffice ?? ""} required />
                  <Select name="city" label="İl" defaultValue={company.city ?? ""} required options={TR_CITIES.map((c) => ({ value: c, label: c }))} />
                  <Input name="phone" label="Telefon" defaultValue={company.phone ?? ""} />
                  <Input name="email" label="E-posta" type="email" defaultValue={company.email ?? ""} />
                  <Input name="website" label="Web sitesi" defaultValue={company.website ?? ""} placeholder="https://" />
                  <Input name="foundedYear" label="Kuruluş yılı" type="number" defaultValue={company.foundedYear ?? ""} />
                  <Select name="employeeCount" label="Çalışan sayısı" defaultValue={company.employeeCount ?? ""} placeholder="Seçin" options={["1-9", "10-49", "50-249", "250-999", "1000+"].map((v) => ({ value: v, label: v }))} />
                  <Textarea name="address" label="Adres" defaultValue={company.address ?? ""} rows={2} className="sm:col-span-2" />
                  <Textarea name="description" label="Firma açıklaması" defaultValue={company.description ?? ""} rows={4} className="sm:col-span-2" />
                </div>
                <CheckboxGroup name="sectors" label="Faaliyet alanları" options={cats.map((c) => ({ value: c.name, label: c.name }))} defaultValues={company.sectors} columns={4} />
                {company.type === "SUPPLIER" && <CheckboxGroup name="serviceRegions" label="Hizmet verilen bölgeler" options={REGIONS.map((r) => ({ value: r, label: r }))} defaultValues={company.serviceRegions} columns={4} />}
                <div className="flex justify-end"><SubmitButton>Bilgileri kaydet</SubmitButton></div>
              </ActionForm>
            ) : (
              <>
                <Notice tone="info">Firma bilgilerini yalnızca firma sahibi düzenleyebilir.</Notice>
                <div className="mt-4"><DL items={[["Unvan", company.name], ["Vergi no", company.taxNumber], ["İl", company.city], ["Telefon", company.phone], ["Faaliyet alanları", company.sectors.join(", ")]]} /></div>
              </>
            )}
          </Card>

          {isOwner && riskEvents.length > 0 && (
            <Card title="Güven değerlendirmesi">
              <p className="mb-3 text-sm text-slate-600">Mevcut seviye: <StatusBadge map={RISK_LEVEL} value={company.riskLevel} /></p>
              <div className="space-y-4">
                {riskEvents.map((e) => {
                  const openAppeal = e.appeals.find((a) => a.status === "OPEN");
                  return (
                    <div key={e.id} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <StatusBadge map={RISK_LEVEL} value={e.previousLevel} /> → <StatusBadge map={RISK_LEVEL} value={e.newLevel} />
                        <span className="text-xs text-slate-500">{formatDateTime(e.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-sm"><b>Gerekçe:</b> {e.reason}</p>
                      {e.appeals.map((a) => (
                        <div key={a.id} className="mt-2 rounded bg-slate-50 p-2 text-xs">
                          <StatusBadge map={APPEAL_STATUS} value={a.status} /> <span className="text-slate-600">İtirazınız: {a.message}</span>
                          {a.response && <p className="mt-1 text-slate-700">ISAGI yanıtı: {a.response}</p>}
                        </div>
                      ))}
                      {!openAppeal && e.newLevel !== "NORMAL" && (
                        <div className="mt-3">
                          <ModalForm trigger="İtiraz et" triggerClassName="btn btn-outline btn-sm" title="Risk değerlendirmesine itiraz" action={riskAppealAction} schema="appeal" submitLabel="İtirazı gönder">
                            <input type="hidden" name="riskEventId" value={e.id} />
                            <Textarea name="message" label="İtiraz gerekçeniz" required rows={5} hint="Lütfen açıklamanızı ve varsa destekleyici bilgileri yazın (en az 30 karakter)." />
                          </ModalForm>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <Card title="Şifre değiştir">
            <ActionForm action={changePasswordAction} schema="changePassword" resetOnSuccess className="grid gap-4 sm:grid-cols-3">
              <Input name="current" type="password" label="Mevcut şifre" required autoComplete="current-password" />
              <Input name="password" type="password" label="Yeni şifre" required autoComplete="new-password" />
              <Input name="passwordConfirm" type="password" label="Yeni şifre (tekrar)" required autoComplete="new-password" />
              <div className="sm:col-span-3 flex justify-end"><SubmitButton className="btn btn-outline">Şifreyi güncelle</SubmitButton></div>
            </ActionForm>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Doğrulama durumu">
            <div className="mb-3 flex items-center gap-2"><StatusBadge map={COMPANY_STATUS} value={company.status} />{company.approvedAt && <span className="text-xs text-slate-500">{formatDate(company.approvedAt)}</span>}</div>
            {company.statusNote && <Notice tone={company.status === "REJECTED" ? "error" : "warn"}>ISAGI notu: {company.statusNote}</Notice>}
            {canSubmit && (
              <div className="mt-4">
                <ActionButton action={submitForReviewAction} label="Belgeleri incelemeye gönder" className="btn btn-accent w-full" confirm="Belgeleriniz ISAGI ekibinin incelemesine gönderilsin mi?" />
              </div>
            )}
            <div className="mt-5">
              <Timeline items={history.map((h) => ({ title: <StatusBadge map={COMPANY_STATUS} value={h.toStatus} />, meta: `${formatDateTime(h.createdAt)} · ${h.actorName ?? "Sistem"}`, body: h.note }))} />
            </div>
          </Card>
          <Card title="Firma belgeleri">
            <ul className="mb-4 space-y-2">
              {docs.length === 0 && <li className="text-sm text-slate-500">Henüz belge yüklenmedi. Doğrulama için en az vergi levhanızı yükleyin.</li>}
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{d.docType}</p>
                    <a href={fileUrl(d.fileId)!} target="_blank" className="block truncate text-xs text-navy-600 hover:underline">{d.file.originalName}</a>
                  </div>
                  <Badge tone="gray">{formatDate(d.createdAt)}</Badge>
                </li>
              ))}
            </ul>
            {isOwner && (
              <ActionForm action={uploadDocumentAction} resetOnSuccess className="space-y-3 border-t border-slate-100 pt-4">
                <Select name="docType" label="Belge türü" options={DOC_TYPES} required />
                <Input name="file" type="file" accept="application/pdf,image/png,image/jpeg" label="Dosya" hint="PDF, JPG veya PNG · en fazla 10 MB. Belgeler yalnızca ISAGI ekibi tarafından görüntülenir." required />
                <SubmitButton className="btn btn-primary w-full">Belge yükle</SubmitButton>
              </ActionForm>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
