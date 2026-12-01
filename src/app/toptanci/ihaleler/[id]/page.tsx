import { notFound } from "next/navigation";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Input, SubmitButton, Textarea } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { BID_STATUS, TENDER_STATUS } from "@/lib/labels";
import { fileUrl } from "@/lib/storage";
import { submitBidAction, withdrawBidAction } from "@/server/tender-actions";

export default async function SupplierTender({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireSupplierPage("tenders");
  const { id } = await params;
  // Tedarikçi: açık ihaleleri veya teklif verdiği ihaleleri görebilir. Diğer tekliflerin bilgisi asla yüklenmez.
  const t = await db.tender.findFirst({
    where: { id, OR: [{ status: "OPEN" }, { bids: { some: { supplierId: u.company.id } } }] },
    include: { category: { include: { parent: true } }, buyer: { select: { name: true, city: true, rating: true } }, attachments: { include: { file: true } } },
  });
  if (!t) notFound();
  const myBid = await db.tenderBid.findUnique({ where: { tenderId_supplierId: { tenderId: t.id, supplierId: u.company.id } } });
  const open = t.status === "OPEN" && t.deadline > new Date();
  return (
    <>
      <PageHeader title={t.title} description={<>{code("IH", t.no)} · <StatusBadge map={TENDER_STATUS} value={t.status} /> · Son katılım {formatDateTime(t.deadline)}</>} back={{ href: "/toptanci/ihaleler", label: "İhaleler" }} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="İhale bilgileri">
            <DL items={[["Alıcı", `${t.buyer.name} (${t.buyer.city ?? ""})`], ["Kategori", `${t.category.parent?.name ?? ""} › ${t.category.name}`], ["Miktar", `${formatNumber(t.quantity)} ${t.unit}`], ["Teslimat bölgesi", t.deliveryRegion], ["Tahmini teslimat", formatDate(t.estimatedDelivery)], ["Ödeme koşulları", t.paymentTerms]]} />
            <h3 className="mt-5 text-sm font-semibold">Açıklama</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.description}</p>
            {t.specs && <><h3 className="mt-4 text-sm font-semibold">Teknik özellikler</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specs}</p></>}
            {t.specialTerms && <><h3 className="mt-4 text-sm font-semibold">Özel şartlar</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specialTerms}</p></>}
            {t.attachments.length > 0 && (
              <><h3 className="mt-4 text-sm font-semibold">Ek dosyalar</h3><ul className="mt-1 text-sm">{t.attachments.map((a) => <li key={a.id}><a className="link" target="_blank" href={fileUrl(a.fileId)!}>{a.file.originalName}</a></li>)}</ul></>
            )}
          </Card>
        </div>
        <Card title="Teklifiniz">
          <Notice tone="info">Kapalı teklif: teklifiniz diğer tedarikçiler tarafından görülmez. Alıcı teklifleri son tarihten sonra görür.</Notice>
          {myBid && (
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">{formatTL(myBid.unitPrice)} / {t.unit}</span><StatusBadge map={BID_STATUS} value={myBid.status} /></div>
              <p className="text-slate-500">Toplam {formatTL(myBid.totalPrice)} · {myBid.leadTimeDays} gün</p>
              {myBid.status === "WON" && <p className="mt-2 font-semibold text-emerald-700">Tebrikler, bu ihaleyi kazandınız. Alıcı siparişi oluşturduğunda bildirim alacaksınız.</p>}
              {open && myBid.status === "SUBMITTED" && <div className="mt-2"><ActionButton action={withdrawBidAction} fields={{ id: myBid.id }} label="Teklifi geri çek" confirm="Teklifiniz geri çekilsin mi?" /></div>}
            </div>
          )}
          {open ? (
            <ActionForm action={submitBidAction} schema="bid" className="mt-4 space-y-3">
              <input type="hidden" name="tenderId" value={t.id} />
              <Input name="unitPrice" type="number" step="0.01" min={0.01} label={`Birim fiyat (TL / ${t.unit})`} required defaultValue={myBid ? Number(myBid.unitPrice) : ""} />
              <Input name="leadTimeDays" type="number" min={1} label="Teslim süresi (gün)" required defaultValue={myBid?.leadTimeDays ?? ""} />
              <Textarea name="productSpecs" label="Önerilen ürün özellikleri" required rows={4} defaultValue={myBid?.productSpecs ?? ""} />
              <Input name="paymentTerms" label="Ödeme koşulları" defaultValue={myBid?.paymentTerms ?? ""} />
              <Textarea name="notes" label="Not" rows={2} defaultValue={myBid?.notes ?? ""} />
              <SubmitButton className="btn btn-accent w-full">{myBid && myBid.status !== "WITHDRAWN" ? "Teklifi güncelle" : "Kapalı teklif ver"}</SubmitButton>
            </ActionForm>
          ) : (
            !myBid && <p className="mt-4 text-sm text-slate-500">İhale teklife kapandı.</p>
          )}
        </Card>
      </div>
    </>
  );
}
