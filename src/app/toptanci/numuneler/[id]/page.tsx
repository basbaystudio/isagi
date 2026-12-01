import { requireSupplierPage } from "@/lib/auth";
import { SampleDetail } from "@/components/shared/samples";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("samples");
  return <SampleDetail side="supplier" companyId={u.company.id} id={(await params).id} canManage />;
}
