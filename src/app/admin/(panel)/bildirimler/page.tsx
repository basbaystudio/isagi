import { requireAdminPage } from "@/lib/auth";
import { NotificationsPage } from "@/components/shared/notifications";
import type { SP } from "@/lib/list";
export const metadata = { title: "Bildirimler" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage();
  return <NotificationsPage where={{ forAdmins: true }} sp={await searchParams} />;
}
