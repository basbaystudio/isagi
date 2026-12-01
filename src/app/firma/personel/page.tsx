import { requireBuyerPage } from "@/lib/auth";
import { StaffPage } from "@/components/shared/staff-page";
export const metadata = { title: "Personel Yönetimi" };
export default async function Page() {
  const u = await requireBuyerPage("owner");
  return <StaffPage company={u.company} />;
}
