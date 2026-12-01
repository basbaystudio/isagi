import { requireBuyerPage } from "@/lib/auth";
import { OrderDetail } from "@/components/shared/orders";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage("orders");
  return <OrderDetail side="buyer" companyId={u.company.id} id={(await params).id} canManage />;
}
