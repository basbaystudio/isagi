import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate } from "@/lib/format";
import { SAMPLE_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export const metadata = { title: "Numune Talepleri" };

export default async function AdminSamples({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("trade.view");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", guncelleme: "updatedAt" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), SAMPLE_STATUS);
  const where: Prisma.SampleRequestWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ product: { name: ilike(lp.q) } }, { buyer: { name: ilike(lp.q) } }, { supplier: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total] = await Promise.all([
    db.sampleRequest.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { product: { select: { name: true, unit: true } }, buyer: { select: { id: true, name: true } }, supplier: { select: { id: true, name: true } } } }),
    db.sampleRequest.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Numune Talepleri" description="Tüm numune talepleri. Sipariş oluşturmadan tekrarlanan talepler Risk ve Güven modülünde sinyal olarak izlenir." />
      <ListToolbar placeholder="Ürün, alıcı veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(SAMPLE_STATUS) }]} />
      <Table sp={sp} cols={[{ label: "No" }, { label: "Ürün" }, { label: "Alıcı" }, { label: "Tedarikçi" }, { label: "Miktar" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }, { label: "Güncelleme", sort: "guncelleme" }]} empty={<EmptyState title="Kayıt yok" />}>
        {rows.map((s) => (
          <tr key={s.id}>
            <td className="font-mono text-xs">{code("NT", s.no)}</td>
            <td>{s.product.name}</td>
            <td><Link className="link" href={`/admin/firmalar/${s.buyer.id}`}>{s.buyer.name}</Link></td>
            <td><Link className="link" href={`/admin/firmalar/${s.supplier.id}`}>{s.supplier.name}</Link></td>
            <td>{s.quantity} {s.product.unit}</td>
            <td><StatusBadge map={SAMPLE_STATUS} value={s.status} /></td>
            <td className="whitespace-nowrap">{formatDate(s.createdAt)}</td>
            <td className="whitespace-nowrap">{formatDate(s.updatedAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
