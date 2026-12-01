import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatTL } from "@/lib/format";
import { AD_SLOT_TYPE, AD_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { fileUrl } from "@/lib/storage";
import { companyBalance } from "@/lib/subscription";
import { reviewAdAction } from "@/server/admin-actions";

export const metadata = { title: "Reklam Onayları" };

export default async function AdApprovals({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("ads.manage");
  const sp = await searchParams;
  const lp = listParams(sp, { sort: { tarih: "createdAt", baslangic: "startDate" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), AD_STATUS) ?? (lp.get("durum") === "" ? "PENDING_REVIEW" : undefined);
  const where: Prisma.AdCampaignWhereInput = { ...(status ? { status } : {}), ...(lp.q ? { OR: [{ title: ilike(lp.q) }, { supplier: { name: ilike(lp.q) } }] } : {}) };
  const [rows, total] = await Promise.all([
    db.adCampaign.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { slot: { include: { category: true } }, supplier: { select: { id: true, name: true } }, product: { select: { name: true } } } }),
    db.adCampaign.count({ where }),
  ]);
  const balances = Object.fromEntries(await Promise.all([...new Set(rows.filter((r) => r.status === "PENDING_REVIEW").map((r) => r.supplierId))].map(async (id) => [id, await companyBalance(id)])));
  return (
    <>
      <PageHeader title="Reklam Onayları" description="Reklamlar ISAGI onayı olmadan yayınlanmaz. Onayda müsaitlik ve tedarikçi bakiyesi yeniden kontrol edilir, tutar bakiyeden düşülür." />
      <ListToolbar placeholder="Kampanya veya tedarikçi…" filters={[{ name: "durum", label: "Durum", options: options(AD_STATUS) }]} />
      <p className="mb-2 text-xs text-slate-500">Filtre seçilmediğinde onay bekleyen başvurular listelenir.</p>
      <Table sp={sp} cols={[{ label: "No" }, { label: "Kampanya" }, { label: "Tedarikçi" }, { label: "Alan" }, { label: "Dönem", sort: "baslangic" }, { label: "Tutar", className: "text-right" }, { label: "Durum" }, { label: "" }]} empty={<EmptyState title="Bekleyen reklam başvurusu yok" />}>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="font-mono text-xs">{code("RK", a.no)}</td>
            <td className="max-w-[14rem]"><p className="font-medium">{a.title}</p>{a.headline && <p className="text-xs text-slate-500">“{a.headline}”</p>}{a.product && <p className="text-xs text-slate-500">Ürün: {a.product.name}</p>}{a.creativeFileId && <a className="link text-xs" target="_blank" href={fileUrl(a.creativeFileId)!}>Görseli aç</a>}</td>
            <td><Link className="link" href={`/admin/firmalar/${a.supplier.id}`}>{a.supplier.name}</Link>{a.status === "PENDING_REVIEW" && <p className="text-xs text-slate-500">Bakiye: {formatTL(balances[a.supplierId])}</p>}</td>
            <td><StatusBadge map={AD_SLOT_TYPE} value={a.slot.type} /><p className="text-xs text-slate-500">{a.slot.category.name}</p></td>
            <td className="whitespace-nowrap text-xs">{formatDate(a.startDate)} – {formatDate(a.endDate)}<br />{a.days} gün</td>
            <td className="whitespace-nowrap text-right font-semibold">{formatTL(a.totalPrice)}</td>
            <td><StatusBadge map={AD_STATUS} value={a.status} />{a.rejectionReason && <p className="text-xs text-red-600">{a.rejectionReason}</p>}</td>
            <td className="whitespace-nowrap">
              <div className="flex flex-wrap gap-1">
                {a.status === "PENDING_REVIEW" && <ActionButton action={reviewAdAction} fields={{ id: a.id, op: "approve" }} label="Onayla" className="btn btn-success btn-sm" confirm={`Reklam onaylansın mı? ${formatTL(a.totalPrice)} tedarikçi bakiyesinden düşülecek.`} />}
                {a.status === "PENDING_REVIEW" && <ActionButton action={reviewAdAction} fields={{ id: a.id, op: "reject" }} label="Reddet" className="btn btn-danger btn-sm" confirm="Reklamı reddet" reason={{ label: "Ret gerekçesi (tedarikçiye iletilir)", required: true }} />}
                {a.status === "ACTIVE" && <ActionButton action={reviewAdAction} fields={{ id: a.id, op: "pause" }} label="Durdur" confirm="Reklam durdurulsun mu?" reason={{ label: "Not (opsiyonel)" }} />}
                {a.status === "PAUSED" && <ActionButton action={reviewAdAction} fields={{ id: a.id, op: "resume" }} label="Yayına al" className="btn btn-success btn-sm" />}
                {["ACTIVE", "PAUSED", "APPROVED"].includes(a.status) && <ActionButton action={reviewAdAction} fields={{ id: a.id, op: "stop" }} label="Sonlandır" className="btn btn-ghost btn-sm text-red-600" confirm="Reklam kalıcı olarak sonlandırılsın mı?" reason={{ label: "Gerekçe", required: true }} />}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
