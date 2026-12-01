import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma, SampleStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { ListToolbar } from "@/components/list-toolbar";
import { Card, DL, EmptyState, Notice, PageHeader, Pagination, Stars, StatusBadge, Table } from "@/components/ui";
import { code, formatDate, formatDateTime } from "@/lib/format";
import { SAMPLE_STATUS, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";
import { buyerSampleDeliveredAction, sampleFeedbackAction, supplierSampleAction } from "@/server/trade-actions";

type Side = "buyer" | "supplier";
const base = (s: Side) => (s === "buyer" ? "/firma" : "/toptanci");

export async function SampleList({ side, companyId, sp }: { side: Side; companyId: string; sp: SP }) {
  const lp = listParams(sp, { sort: { tarih: "createdAt", guncelleme: "updatedAt" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), SAMPLE_STATUS);
  const other = side === "buyer" ? "supplier" : "buyer";
  const where: Prisma.SampleRequestWhereInput = {
    ...(side === "buyer" ? { buyerId: companyId } : { supplierId: companyId }),
    ...(status ? { status } : {}),
    ...(lp.q ? { OR: [{ product: { name: ilike(lp.q) } }, { [other]: { name: ilike(lp.q) } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.sampleRequest.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { product: { select: { name: true, unit: true } }, buyer: { select: { name: true } }, supplier: { select: { name: true } } } }),
    db.sampleRequest.count({ where }),
  ]);
  return (
    <>
      <PageHeader title={side === "buyer" ? "Numune Taleplerim" : "Numune Talepleri"} description={side === "buyer" ? "Ürün sayfalarından talep ettiğiniz numuneler." : "Alıcıların numune talepleri. Kabul veya ret verebilir, gönderimi takip edebilirsiniz."} />
      <ListToolbar placeholder="Ürün veya firma ara…" filters={[{ name: "durum", label: "Durum", options: options(SAMPLE_STATUS) }]} />
      <Table
        sp={sp}
        cols={[{ label: "No" }, { label: "Ürün" }, { label: side === "buyer" ? "Tedarikçi" : "Alıcı" }, { label: "Miktar" }, { label: "Durum" }, { label: "Tarih", sort: "tarih" }, { label: "Güncelleme", sort: "guncelleme" }]}
        empty={<EmptyState title="Numune talebi yok" description={side === "buyer" ? "Bir ürün sayfasında “Numune talep et” butonunu kullanabilirsiniz." : "Alıcılar numune talep ettiğinde burada görünür."} action={side === "buyer" ? <Link className="btn btn-primary" href="/firma/urunler">Ürün ara</Link> : undefined} />}
      >
        {rows.map((s) => (
          <tr key={s.id}>
            <td className="font-mono text-xs"><Link className="link" href={`${base(side)}/numuneler/${s.id}`}>{code("NT", s.no)}</Link></td>
            <td><Link className="link" href={`${base(side)}/numuneler/${s.id}`}>{s.product.name}</Link></td>
            <td>{side === "buyer" ? s.supplier.name : s.buyer.name}</td>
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

const SUP_BTNS: Partial<Record<SampleStatus, { to: SampleStatus; label: string; cls: string; reason?: { label: string; required?: boolean } }[]>> = {
  CREATED: [
    { to: "IN_REVIEW", label: "İncelemeye al", cls: "btn btn-outline" },
    { to: "APPROVED", label: "Onayla", cls: "btn btn-success", reason: { label: "Alıcıya not (opsiyonel)" } },
    { to: "REJECTED", label: "Reddet", cls: "btn btn-danger", reason: { label: "Ret gerekçesi", required: true } },
  ],
  IN_REVIEW: [
    { to: "APPROVED", label: "Onayla", cls: "btn btn-success", reason: { label: "Alıcıya not (opsiyonel)" } },
    { to: "REJECTED", label: "Reddet", cls: "btn btn-danger", reason: { label: "Ret gerekçesi", required: true } },
  ],
  APPROVED: [{ to: "SHIPPED", label: "Gönderildi", cls: "btn btn-primary", reason: { label: "Kargo ve takip bilgisi", required: true } }],
  SHIPPED: [{ to: "DELIVERED", label: "Teslim edildi", cls: "btn btn-success" }],
  DELIVERED: [{ to: "FEEDBACK_PENDING", label: "Geri bildirim iste", cls: "btn btn-outline" }],
};

export async function SampleDetail({ side, companyId, id, canManage }: { side: Side; companyId: string; id: string; canManage: boolean }) {
  const s = await db.sampleRequest.findFirst({
    where: { id, ...(side === "buyer" ? { buyerId: companyId } : { supplierId: companyId }) },
    include: { product: true, buyer: true, supplier: true },
  });
  if (!s) notFound();
  const btns = side === "supplier" ? SUP_BTNS[s.status] ?? [] : [];
  return (
    <>
      <PageHeader title={`Numune ${code("NT", s.no)}`} description={<><StatusBadge map={SAMPLE_STATUS} value={s.status} /> · {formatDateTime(s.createdAt)}</>} back={{ href: `${base(side)}/numuneler`, label: "Numune talepleri" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Talep bilgileri">
            <DL items={[
              ["Ürün", side === "buyer" ? <Link key="p" className="link" href={`/firma/urunler/${s.productId}`}>{s.product.name}</Link> : s.product.name],
              ["Miktar", `${s.quantity} ${s.product.unit}`],
              [side === "buyer" ? "Tedarikçi" : "Alıcı", side === "buyer" ? s.supplier.name : s.buyer.name],
              ["Teslimat adresi", s.address],
              ["Alıcı notu", s.notes],
              ["Tedarikçi notu", s.supplierNote],
              ["Kargo / takip", s.trackingInfo],
              ["Son güncelleme", formatDateTime(s.updatedAt)],
            ]} />
          </Card>
          {s.feedback && (
            <Card title="Alıcı geri bildirimi"><Stars value={s.feedbackRating ?? 0} /><p className="mt-2 text-sm text-slate-700">{s.feedback}</p></Card>
          )}
        </div>
        <Card title="İşlemler">
          {!canManage && <p className="text-sm text-slate-500">Bu talep üzerinde işlem yetkiniz yok.</p>}
          {canManage && side === "supplier" && (btns.length ? (
            <div className="flex flex-col gap-2">{btns.map((b) => <ActionButton key={b.to} action={supplierSampleAction} fields={{ id: s.id, to: b.to }} label={b.label} className={b.cls} confirm={b.reason ? b.label : undefined} reason={b.reason} />)}</div>
          ) : <p className="text-sm text-slate-500">Bu aşamada yapılacak işlem yok.</p>)}
          {canManage && side === "buyer" && (
            <>
              {s.status === "SHIPPED" && <ActionButton action={buyerSampleDeliveredAction} fields={{ id: s.id }} label="Teslim aldım" className="btn btn-success w-full" confirm="Numuneyi teslim aldığınızı onaylıyor musunuz?" />}
              {["DELIVERED", "FEEDBACK_PENDING"].includes(s.status) && (
                <ActionForm action={sampleFeedbackAction} schema="sampleFeedback" className="space-y-3">
                  <input type="hidden" name="id" value={s.id} />
                  <Notice tone="info">Geri bildiriminiz tedarikçinin ürününü geliştirmesine yardımcı olur.</Notice>
                  <Select name="feedbackRating" label="Numune değerlendirmesi" defaultValue="4" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${"★".repeat(n)} (${n})` }))} />
                  <Textarea name="feedback" label="Geri bildirim" required rows={3} />
                  <SubmitButton className="btn btn-primary w-full">Gönder ve tamamla</SubmitButton>
                </ActionForm>
              )}
              {!["SHIPPED", "DELIVERED", "FEEDBACK_PENDING"].includes(s.status) && <p className="text-sm text-slate-500">Tedarikçinin işlem yapması bekleniyor.</p>}
            </>
          )}
        </Card>
      </div>
    </>
  );
}
