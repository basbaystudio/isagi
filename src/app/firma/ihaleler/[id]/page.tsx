import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Badge, Card, DL, Notice, PageHeader, Stars, StatusBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { BID_STATUS, TENDER_STATUS } from "@/lib/labels";
import { fileUrl } from "@/lib/storage";
import { awardTenderAction, cancelTenderAction, closeTenderEarlyAction } from "@/server/tender-actions";

export default async function TenderDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage("tenders");
  const { id } = await params;
  const t = await db.tender.findFirst({
    where: { id, buyerId: u.company.id },
    include: { category: { include: { parent: true } }, attachments: { include: { file: true } }, bids: { where: { status: { not: "WITHDRAWN" } }, include: { supplier: true, order: { select: { id: true, no: true } } }, orderBy: { totalPrice: "asc" } } },
  });
  if (!t) notFound();
  const revealed = t.status !== "OPEN";
  const perf = revealed
    ? await Promise.all(
        t.bids.map(async (b) => ({
          id: b.id,
          completed: await db.order.count({ where: { supplierId: b.supplierId, status: "COMPLETED" } }),
          disputes: await db.order.count({ where: { supplierId: b.supplierId, status: "DISPUTED" } }),
          cancelled: await db.order.count({ where: { supplierId: b.supplierId, status: "CANCELLED", cancelledBy: "SUPPLIER" } }),
        })),
      )
    : [];
  const minPrice = Math.min(...t.bids.map((b) => Number(b.unitPrice)));
  const minLead = Math.min(...t.bids.map((b) => b.leadTimeDays));
  return (
    <>
      <PageHeader
        title={t.title}
        description={<>{code("IH", t.no)} · <StatusBadge map={TENDER_STATUS} value={t.status} /> · Son katılım {formatDateTime(t.deadline)}</>}
        back={{ href: "/firma/ihaleler", label: "İhaleler" }}
        actions={
          <>
            {t.status === "OPEN" && <ActionButton action={closeTenderEarlyAction} fields={{ id: t.id }} label="Teklife kapat" className="btn btn-primary" confirm="İhale teklife kapatılsın mı? Tedarikçiler artık teklif veremez ve teklifler görünür hale gelir." />}
            {["OPEN", "EVALUATION"].includes(t.status) && <ActionButton action={cancelTenderAction} fields={{ id: t.id }} label="İhaleyi iptal et" className="btn btn-outline text-red-600" confirm="İhaleyi iptal et" reason={{ label: "İptal gerekçesi (tedarikçilere iletilir)", required: true, minLength: 10 }} />}
          </>
        }
      />
      {t.status === "CANCELLED" && <div className="mb-4"><Notice tone="error">İptal gerekçesi: {t.cancelReason}</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={`Teklifler (${t.bids.length})`}>
            {!revealed ? (
              <Notice tone="info" title="Kapalı teklif">
                Şu ana kadar <b>{t.bids.length}</b> tedarikçi teklif verdi. Teklif detayları son katılım tarihinden sonra veya ihaleyi erken kapattığınızda görünür.
              </Notice>
            ) : t.bids.length === 0 ? (
              <p className="text-sm text-slate-500">Bu ihaleye teklif verilmedi.</p>
            ) : (
              <>
                <Notice tone="warn">En düşük fiyat otomatik olarak kazanmaz. Fiyat, teslim süresi, ürün özellikleri, tedarikçi puanı ve geçmiş performansı birlikte değerlendirin.</Notice>
                <div className="mt-4 overflow-x-auto">
                  <table className="tbl min-w-[720px]">
                    <thead><tr><th>Tedarikçi</th><th className="text-right">Birim / Toplam</th><th>Teslim</th><th>Performans</th><th>Durum</th><th></th></tr></thead>
                    <tbody>
                      {t.bids.map((b) => {
                        const p = perf.find((x) => x.id === b.id)!;
                        return (
                          <tr key={b.id} className={b.status === "WON" ? "bg-emerald-50/60" : ""}>
                            <td className="max-w-[14rem]">
                              <p className="font-semibold text-navy-900">{b.supplier.name}</p>
                              <div className="mt-0.5 flex flex-wrap gap-1">{b.supplier.status === "APPROVED" && <Badge tone="green">Doğrulanmış</Badge>}</div>
                              <Stars value={b.supplier.rating} count={b.supplier.ratingCount} />
                              <details className="mt-1 text-xs text-slate-600"><summary className="cursor-pointer text-navy-600">Ürün özellikleri</summary><p className="mt-1 whitespace-pre-line">{b.productSpecs}</p>{b.notes && <p className="mt-1 italic">{b.notes}</p>}</details>
                            </td>
                            <td className="whitespace-nowrap text-right">
                              <p className="font-semibold">{formatTL(b.unitPrice)} {Number(b.unitPrice) === minPrice && <Badge tone="blue">En düşük</Badge>}</p>
                              <p className="text-xs text-slate-500">{formatTL(b.totalPrice)}</p>
                            </td>
                            <td className="whitespace-nowrap">{b.leadTimeDays} gün {b.leadTimeDays === minLead && <Badge tone="blue">En hızlı</Badge>}<p className="text-xs text-slate-500">{b.paymentTerms}</p></td>
                            <td className="text-xs text-slate-600">✓ {p.completed} tamamlanan<br />⚠ {p.disputes} uyuşmazlık<br />✕ {p.cancelled} iptal</td>
                            <td><StatusBadge map={BID_STATUS} value={b.status} /></td>
                            <td className="whitespace-nowrap">
                              {t.status === "EVALUATION" && b.status === "SUBMITTED" && <ActionButton action={awardTenderAction} fields={{ id: t.id, bidId: b.id }} label="Kazanan seç" className="btn btn-success btn-sm" confirm={`${b.supplier.name} kazanan olarak seçilsin mi?`} reason={{ label: "Seçim gerekçesi (kayıt altına alınır)", required: true, minLength: 10 }} />}
                              {b.status === "WON" && !b.order && <Link href={`/firma/siparisler/yeni?ihale-teklif=${b.id}`} className="btn btn-accent btn-sm">Sipariş oluştur</Link>}
                              {b.order && <Link href={`/firma/siparisler/${b.order.id}`} className="btn btn-outline btn-sm">{code("SP", b.order.no)}</Link>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {t.awardNote && <p className="mt-3 text-sm text-slate-600"><b>Seçim gerekçesi:</b> {t.awardNote}</p>}
              </>
            )}
          </Card>
          <Card title="İhale açıklaması">
            <p className="whitespace-pre-line text-sm text-slate-700">{t.description}</p>
            {t.specs && <><h3 className="mt-4 text-sm font-semibold">Teknik özellikler</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specs}</p></>}
            {t.specialTerms && <><h3 className="mt-4 text-sm font-semibold">Özel şartlar</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{t.specialTerms}</p></>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Bilgiler">
            <DL items={[["Kategori", `${t.category.parent?.name ?? ""} › ${t.category.name}`], ["Miktar", `${formatNumber(t.quantity)} ${t.unit}`], ["Teslimat bölgesi", t.deliveryRegion], ["Son katılım", formatDateTime(t.deadline)], ["Tahmini teslimat", formatDate(t.estimatedDelivery)], ["Ödeme koşulları", t.paymentTerms], ["Usul", "Kapalı teklif"]]} />
          </Card>
          <Card title="Ek dosyalar">
            {t.attachments.length === 0 ? <p className="text-sm text-slate-500">Ek dosya yok.</p> : (
              <ul className="space-y-1 text-sm">{t.attachments.map((a) => <li key={a.id}><a className="link" target="_blank" href={fileUrl(a.fileId)!}>{a.file.originalName}</a></li>)}</ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
