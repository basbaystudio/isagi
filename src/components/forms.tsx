"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { useRouter } from "next/navigation";
import type { ZodTypeAny } from "zod";
import { formToObject, schemas, zodFieldErrors, type SchemaName } from "@/lib/forms";
import { toast } from "./toast";

export type ActionState = { ok: boolean; message?: string; fieldErrors?: Record<string, string>; ts?: number; data?: Record<string, string> };
type ServerAction = (prev: ActionState | undefined, fd: FormData) => Promise<ActionState>;

const ErrCtx = createContext<{ errors: Record<string, string>; pending: boolean }>({ errors: {}, pending: false });

/**
 * Sunucu işlemini çalıştıran form.
 * - schema verilirse aynı Zod şemasıyla istemci tarafında ön doğrulama yapar
 * - sonucu bildirim (toast) olarak gösterir, alan hatalarını alanların altında gösterir
 */
export function ActionForm({
  action,
  schema,
  children,
  className,
  resetOnSuccess,
  redirectTo,
  onSuccess,
  id,
}: {
  action: ServerAction;
  schema?: SchemaName;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string;
  onSuccess?: (s: ActionState) => void;
  id?: string;
}) {
  const [pending, start] = useTransition();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();

  // Sonuç, bileşen yaşam döngüsünden bağımsız ele alınır: başarılı işlemden sonra
  // sayfa yenilendiğinde bu form kaldırılmış olsa bile bildirim gösterilir.
  const run = (fd: FormData) =>
    start(async () => {
      const r = await action(undefined, fd);
      if (r?.message) toast(r.message, r.ok ? "success" : "error");
      setServerErrors(r && !r.ok ? r.fieldErrors ?? {} : {});
      if (r?.ok) {
        if (resetOnSuccess) ref.current?.reset();
        onSuccess?.(r);
        if (redirectTo) router.push(redirectTo);
      }
    });

  const errors = { ...serverErrors, ...clientErrors };

  return (
    <ErrCtx.Provider value={{ errors, pending }}>
      <form
        ref={ref}
        id={id}
        className={className}
        noValidate={!!schema}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (schema) {
            const r = (schemas[schema] as ZodTypeAny).safeParse(formToObject(fd));
            if (!r.success) {
              setClientErrors(zodFieldErrors(r.error));
              toast("Lütfen formdaki hataları düzeltin.", "error");
              return;
            }
          }
          setClientErrors({});
          run(fd);
        }}
      >
        {children}
      </form>
    </ErrCtx.Provider>
  );
}

export function useFormErrors() {
  return useContext(ErrCtx);
}

export function FieldError({ name }: { name: string }) {
  const { errors } = useContext(ErrCtx);
  const e = errors[name];
  return e ? <p className="mt-1 text-xs font-medium text-red-600">{e}</p> : null;
}

type Common = { label?: ReactNode; hint?: ReactNode; name: string; className?: string };

export function Input({ label, hint, name, className, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const { errors } = useContext(ErrCtx);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={rest.id ?? name} className="label">
          {label} {rest.required && <span className="text-red-500">*</span>}
        </label>
      )}
      <input id={rest.id ?? name} name={name} className="input" aria-invalid={!!errors[name]} {...rest} />
      {hint && !errors[name] && <p className="hint">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

export function Textarea({ label, hint, name, className, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { errors } = useContext(ErrCtx);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={rest.id ?? name} className="label">
          {label} {rest.required && <span className="text-red-500">*</span>}
        </label>
      )}
      <textarea id={rest.id ?? name} name={name} rows={4} className="input" aria-invalid={!!errors[name]} {...rest} />
      {hint && !errors[name] && <p className="hint">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

export function Select({
  label,
  hint,
  name,
  className,
  options,
  placeholder,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const { errors } = useContext(ErrCtx);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={rest.id ?? name} className="label">
          {label} {rest.required && <span className="text-red-500">*</span>}
        </label>
      )}
      <select id={rest.id ?? name} name={name} className="input" aria-invalid={!!errors[name]} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && !errors[name] && <p className="hint">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

/** Çoklu seçim için onay kutuları; değerler "name[]" olarak gönderilir. */
export function CheckboxGroup({
  label,
  name,
  options,
  defaultValues = [],
  columns = 3,
  hint,
}: {
  label?: ReactNode;
  name: string;
  options: { value: string; label: string }[];
  defaultValues?: string[];
  columns?: 2 | 3 | 4;
  hint?: ReactNode;
}) {
  const { errors } = useContext(ErrCtx);
  const cols = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" }[columns];
  return (
    <fieldset>
      {label && <legend className="label">{label}</legend>}
      <div className={`grid grid-cols-1 gap-2 ${cols}`}>
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
            <input type="checkbox" name={`${name}[]`} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="h-4 w-4 accent-navy-800" />
            {o.label}
          </label>
        ))}
      </div>
      {hint && !errors[name] && <p className="hint">{hint}</p>}
      <FieldError name={name} />
    </fieldset>
  );
}

export function Checkbox({ name, label, defaultChecked }: { name: string; label: ReactNode; defaultChecked?: boolean }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 accent-navy-800" />
        <span>{label}</span>
      </label>
      <FieldError name={name} />
    </div>
  );
}

export function SubmitButton({ children, className = "btn btn-primary", pendingText = "İşleniyor…" }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useContext(ErrCtx);
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

/**
 * Tek tıklık işlem butonu. Gerekirse onay penceresi ve gerekçe alanı açar.
 */
export function ActionButton({
  action,
  fields = {},
  label,
  className = "btn btn-outline btn-sm",
  confirm,
  reason,
  extra,
}: {
  action: ServerAction;
  fields?: Record<string, string>;
  label: ReactNode;
  className?: string;
  confirm?: string;
  reason?: { label: string; required?: boolean; minLength?: number; placeholder?: string };
  extra?: ReactNode; // pencerede gösterilecek ek alanlar
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [reasonError, setReasonError] = useState<string | undefined>();
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dlg.current?.showModal();
  }, [open]);

  const needsDialog = !!(confirm || reason || extra);
  const submit = (fd: FormData) => {
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    start(async () => {
      const r = await action(undefined, fd);
      if (r?.message) toast(r.message, r.ok ? "success" : "error");
      setReasonError(r && !r.ok ? r.fieldErrors?.reason : undefined);
      if (r?.ok) {
        dlg.current?.close();
        setOpen(false);
      }
    });
  };

  if (!needsDialog)
    return (
      <button type="button" className={className} disabled={pending} onClick={() => submit(new FormData())}>
        {pending ? "…" : label}
      </button>
    );

  return (
    <>
      <button type="button" className={className} disabled={pending} onClick={() => setOpen(true)}>
        {pending ? "…" : label}
      </button>
      {open && (
        <dialog ref={dlg} onClose={() => setOpen(false)} className="m-auto w-[min(92vw,32rem)] rounded-xl p-0 shadow-2xl backdrop:bg-navy-950/50">
          <form
            className="space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit(new FormData(e.currentTarget));
            }}
          >
            <h3 className="text-base font-semibold text-navy-900">{confirm ?? "İşlemi onaylayın"}</h3>
            {reason && (
              <div>
                <label className="label" htmlFor="reason-input">
                  {reason.label} {reason.required && <span className="text-red-500">*</span>}
                </label>
                <textarea id="reason-input" name="reason" rows={3} className="input" required={reason.required} minLength={reason.minLength} placeholder={reason.placeholder} />
                {reasonError && <p className="mt-1 text-xs text-red-600">{reasonError}</p>}
              </div>
            )}
            {extra}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-outline" onClick={() => dlg.current?.close()}>
                Vazgeç
              </button>
              <button type="submit" className={className.replace("btn-sm", "")} disabled={pending}>
                {pending ? "İşleniyor…" : label}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}

/** Formu bir modal pencere içinde açan buton. */
export function ModalForm({
  trigger,
  title,
  triggerClassName = "btn btn-primary",
  children,
  action,
  schema,
  submitLabel = "Kaydet",
}: {
  trigger: ReactNode;
  title: string;
  triggerClassName?: string;
  children: ReactNode;
  action: ServerAction;
  schema?: SchemaName;
  submitLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dlg.current?.showModal();
  }, [open]);
  return (
    <>
      <button type="button" className={triggerClassName} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      {open && (
        <dialog ref={dlg} onClose={() => setOpen(false)} className="m-auto w-[min(94vw,40rem)] rounded-xl p-0 shadow-2xl backdrop:bg-navy-950/50">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h3 className="font-semibold text-navy-900">{title}</h3>
            <button type="button" className="text-xl leading-none text-slate-400 hover:text-slate-600" onClick={() => dlg.current?.close()} aria-label="Kapat">
              ×
            </button>
          </div>
          <ActionForm action={action} schema={schema} className="max-h-[75vh] space-y-4 overflow-y-auto p-5" onSuccess={() => dlg.current?.close()}>
            {children}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-outline" onClick={() => dlg.current?.close()}>
                Vazgeç
              </button>
              <SubmitButton>{submitLabel}</SubmitButton>
            </div>
          </ActionForm>
        </dialog>
      )}
    </>
  );
}
