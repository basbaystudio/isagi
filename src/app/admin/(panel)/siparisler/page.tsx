import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatTL } from "@/lib/format";
import { ORDER_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Sipariş Yönetimi" };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("trade.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", tutar: "totalAmount" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), ORDER_STATUS);
  const where: Prisma.OrderWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ productName: ilike(lp.q) }, { buyer: { name: ilike(lp.q) } }, { supplier: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total, sum] = await Promise.all([
    db.order.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { buyer: { select: { name: true } }, supplier: { select: { name: true } } } }),
    db.order.count({ where }),
    db.order.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { totalAmount: true } }),
  ]);
  return (
    <>
      <PageHeader title="Sipariş Yönetimi" description={`Filtreye uyan sipariş hacmi (iptaller hariç): ${formatTL(sum._sum.totalAmount)}. Uyuşmazlık durumundaki siparişlere müdahale edebilirsiniz.`} actions={<Link href="?durum=DISPUTED" className="btn btn-outline">Uyuşmazlıklar</Link>} />
      <ListToolbar placeholder="Ürün, alıcı veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(ORDER_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Ürün" }, { label: "Alıcı" }, { label: "Tedarikçi" }, { label: "Tutar", sort: "tutar", className: "text-right" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((o) => (
          <tr key={o.id}>
            <td className="font-mono text-xs"><Link className="link" href={`/admin/siparisler/${o.id}`}>{code("SP", o.no)}</Link></td>
            <td className="max-w-[14rem]">{o.productName}</td>
            <td>{o.buyer.name}</td>
            <td>{o.supplier.name}</td>
            <td className="whitespace-nowrap text-right font-semibold">{formatTL(o.totalAmount)}</td>
            <td><StatusBadge map={ORDER_STATUS} value={o.status} /></td>
            <td className="whitespace-nowrap">{formatDate(o.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
