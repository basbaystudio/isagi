import "server-only";
import { z } from "zod";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AuthError, UserError } from "./errors";
import { formToObject, schemas, zodFieldErrors, type SchemaName } from "./forms";

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  ts?: number;
  data?: Record<string, string>;
};

type Handler = (fd: FormData) => Promise<string | void | { message?: string; data?: Record<string, string> }>;

/**
 * Tüm server action'lar bu sarmalayıcıdan geçer:
 * - Beklenen hataları kullanıcıya anlaşılır mesaj olarak döndürür
 * - Beklenmeyen hataları loglar, kullanıcıya genel mesaj gösterir
 * - redirect() çağrılarını korur
 */
export function action(handler: Handler, successMessage = "İşlem başarıyla tamamlandı.") {
  return async (_prev: ActionState | undefined, fd: FormData): Promise<ActionState> => {
    try {
      const r = await handler(fd);
      revalidatePath("/", "layout");
      if (typeof r === "string") return { ok: true, message: r, ts: Date.now() };
      return { ok: true, message: r?.message ?? successMessage, data: r?.data, ts: Date.now() };
    } catch (e) {
      unstable_rethrow(e);
      if (e instanceof UserError) return { ok: false, message: e.message, fieldErrors: e.fieldErrors, ts: Date.now() };
      if (e instanceof AuthError) return { ok: false, message: e.message, ts: Date.now() };
      if (e instanceof z.ZodError)
        return { ok: false, message: "Lütfen formdaki hataları düzeltin.", fieldErrors: zodFieldErrors(e), ts: Date.now() };
      console.error("[action error]", e);
      return { ok: false, message: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.", ts: Date.now() };
    }
  };
}

/** Sunucu tarafı şema doğrulaması (istemcideki ile aynı şema). */
export function parse<N extends SchemaName>(name: N, fd: FormData): z.output<(typeof schemas)[N]> {
  const r = (schemas[name] as z.ZodTypeAny).safeParse(formToObject(fd));
  if (!r.success) throw r.error;
  return r.data;
}

export function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function reqStr(fd: FormData, key: string, label = "Alan") {
  const v = str(fd, key);
  if (!v) throw new UserError(`${label} zorunludur.`);
  return v;
}

/** Yönlendirme sonrası gösterilecek bildirim (istemci tarafından okunup silinir). */
export async function flash(message: string, type: "success" | "error" = "success") {
  (await cookies()).set("isagi_flash", encodeURIComponent(JSON.stringify({ message, type })), {
    path: "/",
    maxAge: 30,
    sameSite: "lax",
  });
}
