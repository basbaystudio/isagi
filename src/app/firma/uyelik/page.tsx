import { requireBuyerPage } from "@/lib/auth";
import { SubscriptionPage } from "@/components/shared/subscription";
export const metadata = { title: "Üyelik Paketim" };
export default async function Page() {
  const u = await requireBuyerPage("owner");
  return <SubscriptionPage companyId={u.company.id} type="BUYER" />;
}
