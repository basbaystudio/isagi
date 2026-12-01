import Link from "next/link";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { Badge, EmptyState, PageHeader, Pagination, Table } from "@/components/ui";
import { code, formatDateTime, formatNumber } from "@/lib/format";
import { ilike, listParams, type SP } from "@/lib/list";
import { mainCategories } from "@/lib/catalog";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "İhaleler" };

export default async function OpenTenders({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireSupplierPage("tenders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { son: "deadline", tarih: "createdAt", miktar: "quantity" }, defaultSort: "son:asc" });
  const cats = await mainCategories();
  const kat = lp.get("kategori");
  const mine = lp.get("ilgili") === "1";
  const where: Prisma.TenderWhereInput = {
    status: "OPEN",
    deadline: { gt: new Date() },
    buyerId: { not: u.company.id },
    ...(kat ? { category: { OR: [{ id: kat }, { parentId: kat }] } } : {}),
    ...(mine ? { category: { parent: { name: { in: u.company.sectors } } } } : {}),
    ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { description: ilike(lp.q) }] } : {}),
  };
  const [rows, total, myBids] = await Promise.all([
    db.tender.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { category: { include: { parent: true } }, buyer: { select: { name: true, city: true } } } }),
    db.tender.count({ where }),
    db.tenderBid.findMany({ where: { supplierId: u.company.id }, select: { tenderId: true, status: true } }),
  ]);
  return (
    <>
      <PageHeader title="İhaleler" description="Teklife açık ihaleler. Kapalı teklif usulüyle çalışır: diğer tedarikçilerin fiyatlarını göremezsiniz, onlar da sizinkini göremez." />
      <ListToolbar placeholder="İhale ara…" filters={[{ name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) }, { name: "ilgili", label: "Kapsam", options: [{ value: "1", label: "Faaliyet alanlarımla ilgili" }] }]} sorts={[{ value: "son:asc", label: "Son tarihi yakın" }, { value: "tarih:desc", label: "En yeni" }, { value: "miktar:desc", label: "En yüksek miktar" }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "İhale" }, { label: "Alıcı" }, { label: "Kategori" }, { label: "Miktar", sort: "miktar" }, { label: "Son katılım", sort: "son" }, { label: "" }]} empty={<EmptyState title="Şu anda açık ihale yok" description="Faaliyet alanlarınızda yeni ihale açıldığında bildirim alırsınız." />}>
        {rows.map((t) => {
          const bid = myBids.find((b) => b.tenderId === t.id && b.status !== "WITHDRAWN");
          return (
            <tr key={t.id}>
              <td className="font-mono text-xs">{code("IH", t.no)}</td>
              <td><Link className="link" href={`/toptanci/ihaleler/${t.id}`}>{t.title}</Link></td>
              <td>{t.buyer.name}<p className="text-xs text-slate-500">{t.buyer.city}</p></td>
              <td className="text-xs">{t.category.parent?.name} › {t.category.name}</td>
              <td className="whitespace-nowrap">{formatNumber(t.quantity)} {t.unit}</td>
              <td className="whitespace-nowrap">{formatDateTime(t.deadline)}</td>
              <td>{bid ? <Badge tone="green">Teklif verdiniz</Badge> : <Link href={`/toptanci/ihaleler/${t.id}`} className="btn btn-accent btn-sm">Teklif ver</Link>}</td>
            </tr>
          );
        })}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
