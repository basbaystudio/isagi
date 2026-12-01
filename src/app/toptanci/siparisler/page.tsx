import { requireSupplierPage } from "@/lib/auth";
import { OrderList } from "@/components/shared/orders";
import type { SP } from "@/lib/list";
export const metadata = { title: "Siparişler" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("orders");
  return <OrderList side="supplier" companyId={u.company.id} sp={await searchParams} />;
}
