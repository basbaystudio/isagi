"use client";
import { useState } from "react";
import { ActionButton, ActionForm, CheckboxGroup, Input, SubmitButton, type ActionState } from "@/components/forms";

type Action = (p: ActionState | undefined, fd: FormData) => Promise<ActionState>;

/** Yeni personel formu; oluşturulan geçici şifreyi yalnızca bir kez gösterir. */
export function NewStaffForm({ action, perms, schema = "staff" }: { action: Action; perms: { value: string; label: string }[]; schema?: "staff" | "adminStaff" }) {
  const [created, setCreated] = useState<Record<string, string> | null>(null);
  return (
    <>
      {created && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-semibold">{created.email} için geçici şifre:</p>
          <code className="mt-1 block select-all rounded bg-white px-2 py-1 text-base">{created.tempPassword}</code>
          <p className="mt-1 text-xs">Bu şifre yalnızca bir kez gösterilir. Personelinize güvenli bir kanaldan iletin; ilk girişte şifresini değiştirmesini isteyin.</p>
        </div>
      )}
      <ActionForm action={action} schema={schema} resetOnSuccess onSuccess={(s) => setCreated(s.data ?? null)} className="space-y-3">
        <Input name="name" label="Ad soyad" required />
        <Input name="email" type="email" label="E-posta" required />
        <Input name="title" label="Unvan" />
        <CheckboxGroup name="permissions" label="Yetkiler" options={perms} columns={2} />
        <SubmitButton className="btn btn-primary w-full">Personel oluştur</SubmitButton>
      </ActionForm>
    </>
  );
}

export function StaffPermForm({ action, id, perms, current }: { action: Action; id: string; perms: { value: string; label: string }[]; current: string[] }) {
  return (
    <ActionForm action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <CheckboxGroup name="permissions" options={perms} defaultValues={current} columns={2} />
      <div className="flex justify-end"><SubmitButton className="btn btn-outline btn-sm">Yetkileri kaydet</SubmitButton></div>
    </ActionForm>
  );
}

export { ActionButton };
