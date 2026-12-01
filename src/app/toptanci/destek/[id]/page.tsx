import { requireSupplierPage } from "@/lib/auth";
import { TicketView } from "@/components/shared/support";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage();
  return <TicketView id={(await params).id} companyId={u.company.id} base="/toptanci" />;
}
