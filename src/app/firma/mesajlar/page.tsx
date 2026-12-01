import { requireBuyerPage } from "@/lib/auth";
import { ConversationList } from "@/components/shared/messages";
import type { SP } from "@/lib/list";
export const metadata = { title: "Mesajlar" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("messages");
  return <ConversationList side="buyer" base="/firma" companyId={u.company.id} sp={await searchParams} />;
}
