import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { Badge, EmptyState, PageHeader, Pagination, PremiumBadge, Table } from "@/components/ui";
import { code, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { ilike, listParams, type SP } from "@/lib/list";
import { mainCategories } from "@/lib/catalog";

export const metadata = { title: "İhaleler" };

export default async function OpenTenders({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireBuyerPage("tenders");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { son: "deadline", tarih: "createdAt", miktar: "quantity" }, defaultSort: "son:asc" });
  const cats = await mainCategories();
  const kat = lp.get("kategori");
  const mine = lp.get("ilgili") === "1";
  const where: Prisma.TenderWhereInput = {
    status: "OPEN",
    deadline: { gt: new Date() },
    ...(kat ? { category: { OR: [{ id: kat }, { parentId: kat }] } } : {}),
    ...(mine ? { category: { parent: { name: { in: u.company.sectors } } } } : {}),
    ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { description: ilike(lp.q) }, { owner: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total, myBids] = await Promise.all([
    db.tender.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { category: { include: { parent: true } }, owner: { select: { name: true, city: true, isPremium: true } } } }),
    db.tender.count({ where }),
    db.tenderBid.findMany({ where: { bidderId: u.company.id, status: { not: "WITHDRAWN" } }, select: { tenderId: true } }),
  ]);
  const bidSet = new Set(myBids.map((b) => b.tenderId));
  return (
    <>
      <PageHeader
        title="İhaleler"
        description="Toptancıların açtığı, teklife açık ihaleler. Kapalı teklif usulüyle çalışır: diğer alıcıların tekliflerini göremezsiniz, onlar da sizinkini göremez."
        actions={<Link href="/firma/katildigim-ihaleler" className="btn btn-outline">Katıldığım ihaleler</Link>}
      />
      <ListToolbar placeholder="İhale, ürün veya toptancı ara…" filters={[{ name: "kategori", label: "Kategori", options: cats.map((c) => ({ value: c.id, label: c.name })) }, { name: "ilgili", label: "Kapsam", options: [{ value: "1", label: "Faaliyet alanlarımla ilgili" }] }]} sorts={[{ value: "son:asc", label: "Son tarihi yakın" }, { value: "tarih:desc", label: "En yeni" }, { value: "miktar:desc", label: "En yüksek miktar" }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "İhale" }, { label: "Toptancı" }, { label: "Kategori" }, { label: "Miktar", sort: "miktar" }, { label: "Başlangıç fiyatı" }, { label: "Son katılım", sort: "son" }, { label: "" }]} empty={<EmptyState title="Şu anda açık ihale yok" description="Faaliyet alanlarınızda yeni ihale açıldığında bildirim alırsınız." />}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs">{code("IH", t.no)}</td>
            <td><Link className="link" href={`/firma/ihaleler/${t.id}`}>{t.title}</Link></td>
            <td>{t.owner.name} {t.owner.isPremium && <PremiumBadge />}<p className="text-xs text-slate-500">{t.owner.city}</p></td>
            <td className="text-xs">{t.category.parent?.name} › {t.category.name}</td>
            <td className="whitespace-nowrap">{formatNumber(t.quantity)} {t.unit}</td>
            <td className="whitespace-nowrap">{t.startPrice ? formatTL(t.startPrice) : "—"}</td>
            <td className="whitespace-nowrap">{formatDateTime(t.deadline)}</td>
            <td>{bidSet.has(t.id) ? <Badge tone="green">Teklif verdiniz</Badge> : <Link href={`/firma/ihaleler/${t.id}`} className="btn btn-accent btn-sm">Teklif ver</Link>}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
