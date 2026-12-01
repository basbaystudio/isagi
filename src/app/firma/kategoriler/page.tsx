import Link from "next/link";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Kategoriler" };

export default async function Categories() {
  await requireBuyerPage();
  const cats = await db.category.findMany({
    where: { parentId: null, isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { children: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { status: "ACTIVE" } } } } } } },
  });
  return (
    <>
      <PageHeader title="Kategoriler" description="Sektörlere göre ürün ve tedarikçileri keşfedin." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cats.map((c) => {
          const n = c.children.reduce((a, x) => a + x._count.products, 0);
          return (
            <div key={c.id} className="card p-5">
              <Link href={`/firma/kategoriler/${c.slug}`} className="flex items-center justify-between">
                <h2 className="font-bold text-navy-900 hover:text-brand-600">{c.name}</h2>
                <span className="text-xs text-slate-500">{n} ürün</span>
              </Link>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {c.children.map((s) => (
                  <li key={s.id}><Link href={`/firma/kategoriler/${s.slug}`} className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-navy-100">{s.name}</Link></li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
