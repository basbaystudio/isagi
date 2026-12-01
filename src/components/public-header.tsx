import Link from "next/link";
import { Logo } from "./logo";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="ISAGI ana sayfa"><Logo /></Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-2">
          <Link href="/fiyatlandirma" className="btn btn-ghost hidden sm:inline-flex">Fiyatlandırma</Link>
          <Link href="/giris?tur=firma" className="btn btn-primary">Firma Girişi</Link>
          <Link href="/giris?tur=toptanci" className="btn btn-accent">Toptancı Girişi</Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-navy-950 text-navy-200">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
        <div>
          <Logo dark />
          <p className="mt-3 text-sm">Türkiye&apos;nin Güvenilir B2B Tedarik Platformu.</p>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-white">Platform</p>
          <ul className="space-y-1">
            <li><Link href="/fiyatlandirma" className="hover:text-white">Fiyatlandırma</Link></li>
            <li><Link href="/kayit?tur=SUPPLIER" className="hover:text-white">Tedarikçi olun</Link></li>
            <li><Link href="/kayit?tur=BUYER" className="hover:text-white">Alıcı olarak katılın</Link></li>
          </ul>
        </div>
        <div className="text-xs leading-relaxed text-navy-300">
          Bu sürüm yatırımcı sunumu için hazırlanmış bir MVP&apos;dir. Platformda görüntülenen &quot;Demo&quot; etiketli firma ve ürünler örnek
          veridir ve gerçek ticari kuruluşları temsil etmez. ISAGI bu sürümde ödeme kuruluşu olarak çalışmaz; alıcı ve tedarikçi arasındaki
          ödemeler platform dışında gerçekleşir.
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-navy-400">© {new Date().getFullYear()} ISAGI</div>
    </footer>
  );
}
