import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Input, SubmitButton, Textarea } from "@/components/forms";
import { Card, DL, Notice, PageHeader, PremiumBadge, Stars, StatusBadge, VerifiedBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { BID_STATUS, TENDER_STATUS } from "@/lib/labels";
import { fileUrl } from "@/lib/storage";
import { submitBidAction, withdrawBidAction } from "@/server/tender-actions";

export default async function BuyerTenderDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage("tenders");
  const { id } = await params;
  // Alıcı: açık ihaleleri veya teklif verdiği ihaleleri görebilir. Diğer tekliflerin bilgisi asla yüklenmez.
  const t = await db.tender.findFirst({
    where: { id, OR: [{ status: "OPEN" }, { bids: { some: { bidderId: u.company.id } } }] },
    include: { category: { include: { parent: true } }, owner: true, attachments: { include: { file: true } } },
  });
  if (!t) notFound();
  const myBid = await db.tenderBid.findUnique({ where: { tenderId_bidderId: { tenderId: t.id, bidderId: u.company.id } }, include: { order: { select: { id: true, no: true } } } });
  const open = t.status === "OPEN" && t.deadline > new Date();
  const active = myBid && myBid.status !== "WITHDRAWN";
  return (
    <>
      <PageHeader title={t.title} description={<>{code("IH", t.no)} · <StatusBadge map={TENDER_STATUS} value={t.status} /> · Son katılım {formatDateTime(t.deadline)}</>} back={{ href: "/firma/ihaleler", label: "İhaleler" }} />
      {myBid?.status === "WON" && (
        <div className="mb-4">
          <Notice tone="success" title="Tebrikler, bu ihaleyi kazandınız">
            {myBid.order ? <>Siparişiniz oluşturuldu: <Link className="font-semibold underline" href={`/firma/siparisler/${myBid.order.id}`}>{code("SP", myBid.order.no)}</Link></> : <>Toptancıyla süreci başlatmak için siparişinizi oluşturun. <Link className="btn btn-accent btn-sm ml-2" href={`/firma/siparisler/yeni?ihale-teklif=${myBid.id}`}>Sipariş oluştur</Link></>}
          </Notice>
        </div>
      )}
      {t.status === "CANCELLED" && <div className="mb-4"><Notice tone="error">İhale iptal edildi: {t.cancelReason}</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="İhale bilgileri">
            <DL items={[["Kategori", `${t.category.parent?.name ?? ""} › ${t.category.name}`], ["Satılan miktar", `${formatNumber(t.quantity)} ${t.unit}`], ["Başlangıç fiyatı", t.startPrice ? `${formatTL(t.startPrice)} / ${t.unit}` : "Belirtilmedi"], ["Teslimat / sevk bölgesi", t.deliveryRegion], ["Tahmini sevk", formatDate(t.estimatedDelivery)], ["Beklenen ödeme koşulları", t.paymentTerms]]} />
            <h3 className="mt-5 text-sm font-semibold">Açıklama</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.description}</p>
            {t.specs && <><h3 className="mt-4 text-sm font-semibold">Ürün / teknik özellikler</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specs}</p></>}
            {t.specialTerms && <><h3 className="mt-4 text-sm font-semibold">Özel şartlar</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specialTerms}</p></>}
            {t.attachments.length > 0 && (
              <><h3 className="mt-4 text-sm font-semibold">Ek dosyalar</h3><ul className="mt-1 text-sm">{t.attachments.map((a) => <li key={a.id}><a className="link" target="_blank" href={fileUrl(a.fileId)!}>{a.file.originalName}</a></li>)}</ul></>
            )}
          </Card>
          <Card title="İhaleyi açan toptancı">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/firma/tedarikciler/${t.owner.id}`} className="font-semibold text-navy-900 hover:underline">{t.owner.name}</Link>
              {t.owner.status === "APPROVED" && <VerifiedBadge />}
              {t.owner.isPremium && <PremiumBadge label="Premium Toptancı" />}
              <Stars value={t.owner.rating} count={t.owner.ratingCount} />
            </div>
            <p className="mt-1 text-sm text-slate-500">{t.owner.city}</p>
          </Card>
        </div>
        <Card title="Teklifiniz">
          <Notice tone="info">Kapalı teklif: teklifiniz diğer alıcı firmalar tarafından görülmez. Toptancı teklifleri son tarihten sonra görür ve kazananı seçer.</Notice>
          {active && (
            <div className="mt-4 rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">{formatTL(myBid.unitPrice)} / {t.unit}</span><StatusBadge map={BID_STATUS} value={myBid.status} /></div>
              <p className="text-slate-500">{formatNumber(myBid.quantity)} {t.unit} · Toplam {formatTL(myBid.totalPrice)}</p>
              {open && myBid.status === "SUBMITTED" && <div className="mt-2"><ActionButton action={withdrawBidAction} fields={{ id: myBid.id }} label="Teklifi geri çek" confirm="Teklifiniz geri çekilsin mi?" /></div>}
            </div>
          )}
          {open ? (
            u.company.status !== "APPROVED" ? (
              <div className="mt-4"><Notice tone="warn">Teklif verebilmek için firmanızın doğrulanmış olması gerekir.</Notice></div>
            ) : (
              <ActionForm action={submitBidAction} schema="bid" className="mt-4 space-y-3">
                <input type="hidden" name="tenderId" value={t.id} />
                <Input name="unitPrice" type="number" step="0.01" min={t.startPrice ? Number(t.startPrice) : 0.01} label={`Birim alım fiyatınız (TL / ${t.unit})`} required defaultValue={active ? Number(myBid.unitPrice) : ""} hint={t.startPrice ? `Başlangıç fiyatı: ${formatTL(t.startPrice)}` : undefined} />
                <Input name="quantity" type="number" min={1} max={t.quantity} label={`Almak istediğiniz miktar (${t.unit})`} required defaultValue={active ? myBid.quantity : t.quantity} hint={`En fazla ${formatNumber(t.quantity)} ${t.unit}`} />
                <Input name="paymentTerms" label="Ödeme koşulunuz" defaultValue={active ? myBid.paymentTerms ?? "" : t.paymentTerms} />
                <Input name="leadTimeDays" type="number" min={1} label="İstenen teslim süresi (gün, opsiyonel)" defaultValue={active ? myBid.leadTimeDays ?? "" : ""} />
                <Textarea name="productSpecs" label="Talepleriniz (ambalaj, teslimat vb.)" rows={3} defaultValue={active ? myBid.productSpecs ?? "" : ""} />
                <Textarea name="notes" label="Not" rows={2} defaultValue={active ? myBid.notes ?? "" : ""} />
                <SubmitButton className="btn btn-accent w-full">{active ? "Teklifi güncelle" : "Kapalı teklif ver"}</SubmitButton>
              </ActionForm>
            )
          ) : (
            !active && <p className="mt-4 text-sm text-slate-500">İhale teklife kapandı.</p>
          )}
        </Card>
      </div>
    </>
  );
}
