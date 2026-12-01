import { requireAdminPage } from "@/lib/auth";
import { AdminCompanyList } from "@/components/shared/admin-companies";
import type { SP } from "@/lib/list";
export const metadata = { title: "Firma Yönetimi" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("companies.view");
  return <AdminCompanyList type="BUYER" sp={await searchParams} title="Firma Yönetimi" description="Alıcı firmalar. Detay sayfasından belgeleri inceleyip başvuruları yönetebilirsiniz." />;
}
