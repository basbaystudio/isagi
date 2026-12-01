import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";

/** Son N ayın etiketleri (TR) ve anahtarları. */
export function lastMonths(n = 6) {
  const out: { key: string; label: string }[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`, label: x.toLocaleDateString("tr-TR", { month: "short", year: "2-digit" }) });
  }
  return out;
}

/**
 * Bir tabloda aylık sayım / toplam. Tablo ve sütun adları sabit listeden gelir (kullanıcı girdisi değildir).
 */
export async function monthly(table: string, opts: { where?: Prisma.Sql; sum?: string; dateCol?: string; months?: number } = {}) {
  const months = opts.months ?? 6;
  const dateCol = Prisma.raw(`"${opts.dateCol ?? "createdAt"}"`);
  const agg = opts.sum ? Prisma.raw(`COALESCE(SUM("${opts.sum}"),0)::float`) : Prisma.raw("COUNT(*)::float");
  const rows = await db.$queryRaw<{ m: string; v: number }[]>`
    SELECT to_char(date_trunc('month', ${dateCol} AT TIME ZONE 'Europe/Istanbul'), 'YYYY-MM') AS m, ${agg} AS v
    FROM ${Prisma.raw(`"${table}"`)}
    WHERE ${dateCol} >= date_trunc('month', now()) - (${months - 1} || ' months')::interval
    ${opts.where ? Prisma.sql`AND ${opts.where}` : Prisma.empty}
    GROUP BY 1`;
  const map = new Map(rows.map((r) => [r.m, Number(r.v)]));
  return lastMonths(months).map((m) => ({ ...m, value: map.get(m.key) ?? 0 }));
}
