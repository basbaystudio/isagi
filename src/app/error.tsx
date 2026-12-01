"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-lg font-semibold text-navy-900">Bir hata oluştu</p>
      <p className="mt-1 text-sm text-slate-500">Sayfa yüklenirken beklenmeyen bir sorun yaşandı. Lütfen tekrar deneyin.</p>
      <button onClick={reset} className="btn btn-primary mt-5">Tekrar dene</button>
    </div>
  );
}
