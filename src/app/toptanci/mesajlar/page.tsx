import { requireSupplierPage } from "@/lib/auth";
import { ConversationList } from "@/components/shared/messages";
import type { SP } from "@/lib/list";
export const metadata = { title: "Mesajlar" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("messages");
  return <ConversationList side="supplier" base="/toptanci" companyId={u.company.id} sp={await searchParams} />;
}
