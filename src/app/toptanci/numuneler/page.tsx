import { requireSupplierPage } from "@/lib/auth";
import { SampleList } from "@/components/shared/samples";
import type { SP } from "@/lib/list";
export const metadata = { title: "Numune Talepleri" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("samples");
  return <SampleList side="supplier" companyId={u.company.id} sp={await searchParams} />;
}
