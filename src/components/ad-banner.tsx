import { fileUrl } from "@/lib/storage";
import { withBase } from "@/lib/paths";

export type BannerAd = { id: string; title: string; headline: string | null; creativeFileId: string | null; supplier: { name: string } };

/**
 * Kategori reklam banner'ı. Tıklama /api/ads/[id]/click üzerinden kaydedilir ve ilgili ürüne / toptancıya yönlenir.
 * size: lg (kategori sayfası üstü), md (liste arası), sm (kategori kartı üstü şeridi)
 */
export function AdBanner({ ad, size = "lg" }: { ad: BannerAd; size?: "lg" | "md" | "sm" }) {
  const href = withBase(`/api/ads/${ad.id}/click`);
  const h = { lg: "h-40 sm:h-48", md: "h-28", sm: "h-20" }[size];
  if (ad.creativeFileId)
    return (
      <a href={href} className="relative block overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fileUrl(ad.creativeFileId)!} alt={ad.headline ?? ad.title} className={`w-full object-cover ${h}`} />
        <span className="absolute right-2 top-2 rounded bg-black/50 px-1.5 text-[10px] text-white">Reklam</span>
      </a>
    );
  const pad = { lg: "px-6 py-8", md: "px-6 py-5", sm: "px-4 py-3" }[size];
  const text = { lg: "text-xl sm:text-2xl", md: "text-lg", sm: "text-sm" }[size];
  return (
    <a href={href} className={`relative flex items-center justify-between gap-4 overflow-hidden rounded-xl bg-gradient-to-r from-navy-900 to-navy-700 text-white ${pad}`}>
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-500/30 blur-2xl" />
      <div className="relative min-w-0">
        <p className="truncate text-[10px] uppercase tracking-wider text-navy-200">Reklam · {ad.supplier.name}</p>
        <p className={`mt-0.5 font-bold ${text} ${size === "sm" ? "line-clamp-2" : ""}`}>{ad.headline ?? ad.title}</p>
      </div>
      <span className={`relative shrink-0 btn btn-accent ${size === "sm" ? "btn-sm" : ""}`}>İncele</span>
    </a>
  );
}
