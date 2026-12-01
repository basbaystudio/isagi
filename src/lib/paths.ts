/**
 * Uygulama bir alt dizinde yayınlanır (ör. https://dijispark.com/isagi).
 * Next.js <Link> ve redirect() basePath'i otomatik ekler; ancak <img src>, ham <a href>
 * ve Route Handler yönlendirmeleri için bu yardımcı kullanılmalıdır.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "/isagi";
export const withBase = (p: string) => `${BASE_PATH}${p}`;
