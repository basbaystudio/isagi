import { requireAdminPage } from "@/lib/auth";
import { AdminCompanyList } from "@/components/shared/admin-companies";
import type { SP } from "@/lib/list";
export const metadata = { title: "Tedarikçi Yönetimi" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("companies.view");
  return <AdminCompanyList type="SUPPLIER" sp={await searchParams} title="Tedarikçi Yönetimi" description="Üretici, toptancı ve tedarikçi firmalar." />;
}
