import Link from "next/link";
export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-black text-navy-900">404</p>
      <p className="mt-2 text-slate-600">Aradığınız sayfa bulunamadı veya bu kayda erişim yetkiniz yok.</p>
      <Link href="/" className="btn btn-primary mt-6">Ana sayfaya dön</Link>
    </div>
  );
}
