import { requireBuyerPage } from "@/lib/auth";
import { CompanyProfilePage } from "@/components/shared/company-profile";
import { hasCompanyPermission } from "@/lib/permissions";
export const metadata = { title: "Firma Bilgilerim" };
export default async function Page() {
  const u = await requireBuyerPage();
  return <CompanyProfilePage company={u.company} isOwner={hasCompanyPermission(u, "owner")} title="Firma Bilgilerim" />;
}
