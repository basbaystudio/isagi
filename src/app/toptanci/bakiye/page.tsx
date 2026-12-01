import { requireSupplierPage } from "@/lib/auth";
import { BalancePage } from "@/components/shared/balance";
import type { SP } from "@/lib/list";
export const metadata = { title: "Bakiye İşlemleri" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("finance");
  return <BalancePage companyId={u.company.id} sp={await searchParams} showAdsNote />;
}
