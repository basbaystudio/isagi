import { requireBuyerPage } from "@/lib/auth";
import { BalancePage } from "@/components/shared/balance";
import type { SP } from "@/lib/list";
export const metadata = { title: "Bakiye İşlemlerim" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("finance");
  return <BalancePage companyId={u.company.id} sp={await searchParams} />;
}
