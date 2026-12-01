import { requireSupplierPage } from "@/lib/auth";
import { OrderDetail } from "@/components/shared/orders";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("orders");
  return <OrderDetail side="supplier" companyId={u.company.id} id={(await params).id} canManage />;
}
