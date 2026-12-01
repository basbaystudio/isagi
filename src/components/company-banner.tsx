import Link from "next/link";
import type { Company } from "@prisma/client";

export function CompanyStatusBanner({ company, base, subscriptionPending, trialDaysLeft, announcement }: { company: Company; base: string; subscriptionPending: boolean; trialDaysLeft?: number; announcement?: string }) {
  const msgs: { tone: string; text: React.ReactNode }[] = [];
  if (announcement) msgs.push({ tone: "bg-navy-800 text-white", text: announcement });
  const s = company.status;
  if (s === "NEW" || s === "IN_REVIEW")
    msgs.push({ tone: "bg-amber-50 text-amber-900 border-b border-amber-200", text: <>Firmanız doğrulama sürecinde. Doğrulama tamamlanana kadar teklif, numune, sipariş ve ihale işlemleri kısıtlıdır. <Link className="font-semibold underline" href={`${base}/profil`}>Belgelerinizi kontrol edin</Link></> });
  if (s === "DOCS_REQUESTED")
    msgs.push({ tone: "bg-brand-50 text-brand-700 border-b border-brand-200", text: <>ISAGI ekibi ek belge talep etti{company.statusNote ? `: “${company.statusNote}”` : "."} <Link className="font-semibold underline" href={`${base}/profil`}>Belge yükle</Link></> });
  if (s === "REJECTED")
    msgs.push({ tone: "bg-red-50 text-red-800 border-b border-red-200", text: <>Firma başvurunuz reddedildi{company.statusNote ? `: “${company.statusNote}”` : "."} Belgelerinizi güncelleyerek yeniden incelemeye gönderebilirsiniz. <Link className="font-semibold underline" href={`${base}/profil`}>Firma bilgileri</Link></> });
  if (subscriptionPending)
    msgs.push({ tone: "bg-sky-50 text-sky-900 border-b border-sky-200", text: <>Aktif üyeliğiniz yok veya ödemeniz henüz onaylanmadı; ticari işlemler için üyeliğinizi aktifleştirin. <Link className="font-semibold underline" href={`${base}/${base === "/firma" ? "uyelik" : "abonelik"}`}>Ödeme bilgileri</Link></> });
  if (trialDaysLeft !== undefined && trialDaysLeft <= 7)
    msgs.push({ tone: "bg-emerald-50 text-emerald-900 border-b border-emerald-200", text: <>Ücretsiz deneme sürenizin bitmesine {trialDaysLeft} gün kaldı. <Link className="font-semibold underline" href={`${base}/${base === "/firma" ? "uyelik" : "abonelik"}`}>Paketinizi seçin</Link></> });
  if (!msgs.length) return null;
  return (
    <div>
      {msgs.map((m, i) => (
        <div key={i} className={`px-4 py-2.5 text-center text-sm sm:px-6 ${m.tone}`}>{m.text}</div>
      ))}
    </div>
  );
}
