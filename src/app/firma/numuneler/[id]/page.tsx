import { requireBuyerPage } from "@/lib/auth";
import { SampleDetail } from "@/components/shared/samples";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage("samples");
  return <SampleDetail side="buyer" companyId={u.company.id} id={(await params).id} canManage />;
}
