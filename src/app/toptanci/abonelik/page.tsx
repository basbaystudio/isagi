import { requireSupplierPage } from "@/lib/auth";
import { SubscriptionPage } from "@/components/shared/subscription";
export const metadata = { title: "Abonelik Paketim" };
export default async function Page() {
  const u = await requireSupplierPage("owner");
  return <SubscriptionPage companyId={u.company.id} type="SUPPLIER" />;
}
