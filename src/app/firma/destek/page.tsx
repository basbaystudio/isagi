import { requireBuyerPage } from "@/lib/auth";
import { SupportPage } from "@/components/shared/support";
import type { SP } from "@/lib/list";
export const metadata = { title: "Destek" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage();
  return <SupportPage companyId={u.company.id} base="/firma" sp={await searchParams} />;
}
