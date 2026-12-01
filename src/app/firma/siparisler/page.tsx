import { requireBuyerPage } from "@/lib/auth";
import { OrderList } from "@/components/shared/orders";
import type { SP } from "@/lib/list";
export const metadata = { title: "Siparişlerim" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("orders");
  return <OrderList side="buyer" companyId={u.company.id} sp={await searchParams} />;
}
