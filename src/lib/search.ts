import "server-only";
import { db } from "./db";

/**
 * Yazım hatasına dayanıklı arama (PostgreSQL pg_trgm + Türkçe karakter normalizasyonu).
 * - "salca" → "Salçası", "mercimke" → "Mercimek", "PİRİNÇ" → "pirinç" eşleşir.
 * - Önce birebir (içeren) eşleşmeler, ardından trigram benzerliğine göre yakın sonuçlar gelir.
 * normalize_tr() fonksiyonu ve trigram indeksleri migration ile oluşturulur.
 */
const FUZZY_THRESHOLD = 0.38;

export type Hit = { id: string; score: number; exact: boolean };

export async function searchProducts(q: string, limit = 500): Promise<Hit[]> {
  const term = q.trim().slice(0, 100);
  if (!term) return [];
  // Sorgu kelimelere ayrılır; her kelime ürün adı, kategori, firma adı veya açıklamada (birebir ya da benzer) eşleşmelidir.
  return db.$queryRaw<Hit[]>`
    WITH p AS (
      SELECT pr.id, normalize_tr(pr.name) n, normalize_tr(pr.description) d, normalize_tr(s.name) sn,
             normalize_tr(c.name) cn, normalize_tr(coalesce(pc.name, '')) pcn
      FROM "Product" pr
      JOIN "Company" s ON s.id = pr."supplierId"
      JOIN "Category" c ON c.id = pr."categoryId"
      LEFT JOIN "Category" pc ON pc.id = c."parentId"
      WHERE pr.status = 'ACTIVE' AND s.type = 'SUPPLIER' AND s.status IN ('APPROVED', 'IN_REVIEW')
    ), toks AS (
      SELECT DISTINCT t FROM unnest(regexp_split_to_array(normalize_tr(${term}), '[^a-z0-9]+')) t WHERE length(t) > 1
    ), scored AS (
      SELECT p.id, t,
             (p.n LIKE '%' || t || '%' OR p.cn LIKE '%' || t || '%' OR p.pcn LIKE '%' || t || '%' OR p.sn LIKE '%' || t || '%' OR p.d LIKE '%' || t || '%') AS ex,
             GREATEST(
               CASE WHEN p.n LIKE '%' || t || '%' THEN 1.0 ELSE 0 END,
               word_similarity(t, p.n),
               CASE WHEN p.cn LIKE '%' || t || '%' OR p.pcn LIKE '%' || t || '%' THEN 0.8 ELSE 0 END,
               word_similarity(t, p.cn) * 0.9, word_similarity(t, p.pcn) * 0.9,
               CASE WHEN p.sn LIKE '%' || t || '%' THEN 0.75 ELSE 0 END, word_similarity(t, p.sn) * 0.8,
               CASE WHEN p.d LIKE '%' || t || '%' THEN 0.6 ELSE 0 END
             ) AS ts
      FROM p CROSS JOIN toks
    )
    SELECT id, bool_and(ex) AS exact, avg(ts)::float AS score
    FROM scored GROUP BY id
    HAVING min(ts) >= ${FUZZY_THRESHOLD}
    ORDER BY score DESC
    LIMIT ${limit}`;
}

export async function searchSuppliers(q: string, limit = 200): Promise<Hit[]> {
  const term = q.trim().slice(0, 100);
  if (!term) return [];
  return db.$queryRaw<Hit[]>`
    WITH s AS (
      SELECT id, normalize_tr(name) n, normalize_tr(coalesce(description, '')) d,
             normalize_tr(array_to_string(sectors, ' ')) sec, normalize_tr(coalesce(city, '')) city, normalize_tr(${term}) q
      FROM "Company" WHERE type = 'SUPPLIER' AND status IN ('APPROVED', 'IN_REVIEW')
    )
    SELECT id,
           (n LIKE '%' || q || '%' OR d LIKE '%' || q || '%' OR sec LIKE '%' || q || '%' OR city LIKE '%' || q || '%') AS exact,
           GREATEST(CASE WHEN n LIKE '%' || q || '%' THEN 1.0 ELSE 0 END, word_similarity(q, n), word_similarity(q, sec) * 0.8,
                    CASE WHEN d LIKE '%' || q || '%' OR sec LIKE '%' || q || '%' OR city LIKE '%' || q || '%' THEN 0.6 ELSE 0 END)::float AS score
    FROM s
    WHERE n LIKE '%' || q || '%' OR d LIKE '%' || q || '%' OR sec LIKE '%' || q || '%' OR city LIKE '%' || q || '%'
       OR word_similarity(q, n) >= ${FUZZY_THRESHOLD} OR word_similarity(q, sec) >= ${FUZZY_THRESHOLD + 0.1}
    ORDER BY score DESC
    LIMIT ${limit}`;
}
