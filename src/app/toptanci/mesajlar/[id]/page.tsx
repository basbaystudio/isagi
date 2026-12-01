import { requireSupplierPage } from "@/lib/auth";
import { ConversationView } from "@/components/shared/messages";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("messages");
  return <ConversationView id={(await params).id} companyId={u.company.id} base="/toptanci" />;
}
