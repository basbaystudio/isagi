/** Liste sayfaları için arama / filtre / sıralama / sayfalama parametreleri. */
export type SP = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 15;

export function spGet(sp: SP, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

type SortMap = Record<string, string>; // anahtar -> prisma alan yolu (örn. "buyer.name")

function pathToOrder(path: string, dir: "asc" | "desc"): Record<string, unknown> {
  const parts = path.split(".");
  return parts.reduceRight<Record<string, unknown> | "asc" | "desc">((acc, p) => ({ [p]: acc }), dir) as Record<string, unknown>;
}

export function listParams(sp: SP, opts: { sort: SortMap; defaultSort: string; pageSize?: number }) {
  const q = spGet(sp, "q");
  const page = Math.max(1, parseInt(spGet(sp, "page") || "1", 10) || 1);
  const take = opts.pageSize ?? PAGE_SIZE;
  const sortRaw = spGet(sp, "sort") || opts.defaultSort;
  const [key, dirRaw] = sortRaw.split(":");
  const dir: "asc" | "desc" = dirRaw === "asc" ? "asc" : "desc";
  const field = opts.sort[key] ?? opts.sort[opts.defaultSort.split(":")[0]];
  return {
    q,
    page,
    take,
    skip: (page - 1) * take,
    sort: `${key}:${dir}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    orderBy: pathToOrder(field, dir) as any,
    get: (k: string) => spGet(sp, k),
  };
}

/** Prisma "contains" araması (büyük/küçük harf duyarsız). */
export const ilike = (q: string) => ({ contains: q, mode: "insensitive" as const });

export function buildQuery(sp: SP, patch: Record<string, string | number | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val) p.set(k, val);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === "") p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "?";
}

/** Değer bir enum listesinde ise döndürür, değilse undefined. */
// Dönüş tipi Prisma enum filtrelerine doğrudan verilebilmesi için gevşek tutulmuştur; değer çalışma zamanında doğrulanır.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function enumOrUndef(v: string, values: readonly string[] | Record<string, unknown>): any {
  const list = Array.isArray(values) ? values : Object.keys(values);
  return (list as string[]).includes(v) ? v : undefined;
}
