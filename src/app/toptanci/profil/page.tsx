import { requireSupplierPage } from "@/lib/auth";
import { CompanyProfilePage } from "@/components/shared/company-profile";
import { StaffPage } from "@/components/shared/staff-page";
import { hasCompanyPermission } from "@/lib/permissions";
export const metadata = { title: "Firma Profilim" };
export default async function Page() {
  const u = await requireSupplierPage();
  const owner = hasCompanyPermission(u, "owner");
  return (
    <>
      <CompanyProfilePage company={u.company} isOwner={owner} title="Firma Profilim" />
      {owner && <div id="personel" className="mt-10 border-t border-slate-200 pt-8"><StaffPage company={u.company} title="Personel ve Yetkiler" /></div>}
    </>
  );
}
