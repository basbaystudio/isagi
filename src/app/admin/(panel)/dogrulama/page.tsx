import { requireAdminPage } from "@/lib/auth";
import { AdminCompanyList } from "@/components/shared/admin-companies";
import type { SP } from "@/lib/list";
export const metadata = { title: "Firma Doğrulama Talepleri" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("companies.view");
  return <AdminCompanyList sp={await searchParams} statuses={["NEW", "IN_REVIEW", "DOCS_REQUESTED", "REJECTED"]} title="Firma Doğrulama Talepleri" description="Yeni başvurular, incelemedeki ve ek belge beklenen firmalar. Firmaya tıklayarak belgeleri inceleyin ve karar verin." />;
}
