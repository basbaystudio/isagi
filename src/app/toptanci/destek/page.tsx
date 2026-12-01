import { requireSupplierPage } from "@/lib/auth";
import { SupportPage } from "@/components/shared/support";
import type { SP } from "@/lib/list";
export const metadata = { title: "Destek" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage();
  return <SupportPage companyId={u.company.id} base="/toptanci" sp={await searchParams} />;
}
