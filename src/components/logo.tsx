export function Logo({ dark = false, size = "md" }: { dark?: boolean; size?: "md" | "lg" }) {
  const t = size === "lg" ? "text-2xl" : "text-xl";
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 ring-1 ring-white/20">
        <span className="absolute right-1 top-1 h-2 w-2 rounded-sm bg-brand-500" />
        <span className="text-sm font-black text-white">I</span>
      </span>
      <span className={`${t} font-black tracking-tight ${dark ? "text-white" : "text-navy-900"}`}>
        ISA<span className="text-brand-500">GI</span>
      </span>
    </span>
  );
}
