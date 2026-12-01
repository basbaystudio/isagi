import { requireBuyerPage } from "@/lib/auth";
import { SampleList } from "@/components/shared/samples";
import type { SP } from "@/lib/list";
export const metadata = { title: "Numune Taleplerim" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("samples");
  return <SampleList side="buyer" companyId={u.company.id} sp={await searchParams} />;
}
