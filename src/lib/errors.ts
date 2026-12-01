/** Kullanıcıya gösterilebilecek, beklenen hata. */
export class UserError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "UserError";
    this.fieldErrors = fieldErrors;
  }
}

/** Yetki hatası: oturum yok veya bu işleme yetkisi yok. */
export class AuthError extends Error {
  constructor(message = "Bu işlem için yetkiniz bulunmuyor.") {
    super(message);
    this.name = "AuthError";
  }
}
