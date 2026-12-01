import { requireSupplierPage } from "@/lib/auth";
import { NotificationsPage } from "@/components/shared/notifications";
import type { SP } from "@/lib/list";
export const metadata = { title: "Bildirimler" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage();
  return <NotificationsPage where={{ companyId: u.company.id }} sp={await searchParams} />;
}
