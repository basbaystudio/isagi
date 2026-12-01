import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/forms";
import { Card, DL, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { code, formatDate, formatDateTime, formatNumber, formatTL } from "@/lib/format";
import { BID_STATUS, TENDER_STATUS } from "@/lib/labels";
import { hasAdminPermission } from "@/lib/permissions";
import { adminCancelTenderAction } from "@/server/tender-actions";

export default async function AdminTenderDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireAdminPage("trade.view");
  const { id } = await params;
  const t = await db.tender.findUnique({ where: { id }, include: { owner: true, category: { include: { parent: true } }, bids: { include: { bidder: true }, orderBy: { createdAt: "asc" } } } });
  if (!t) notFound();
  return (
    <>
      <PageHeader title={t.title} description={<>{code("IH", t.no)} · <StatusBadge map={TENDER_STATUS} value={t.status} /></>} back={{ href: "/admin/ihaleler", label: "İhaleler" }}
        actions={hasAdminPermission(u, "trade.manage") && ["OPEN", "EVALUATION"].includes(t.status) && <ActionButton action={adminCancelTenderAction} fields={{ id: t.id }} label="İhaleyi iptal et" className="btn btn-danger" confirm="İhale ISAGI tarafından iptal edilsin mi?" reason={{ label: "Gerekçe (toptancıya ve teklif veren alıcılara iletilir)", required: true }} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={`Teklifler (${t.bids.length})`} className="lg:col-span-2" pad={false}>
          <div className="p-4"><Notice tone="info">Kapalı teklif bilgileri yalnızca yetkili ISAGI personeline ve (son tarihten sonra) ihaleyi açan toptancıya görünür.</Notice></div>
          <table className="tbl">
            <thead><tr><th>Alıcı firma</th><th className="text-right">Birim</th><th className="text-right">Toplam</th><th>Miktar</th><th>Durum</th><th>Tarih</th></tr></thead>
            <tbody>{t.bids.map((b) => <tr key={b.id}><td>{b.bidder.name}</td><td className="text-right">{formatTL(b.unitPrice)}</td><td className="text-right">{formatTL(b.totalPrice)}</td><td>{formatNumber(b.quantity)} {t.unit}</td><td><StatusBadge map={BID_STATUS} value={b.status} /></td><td className="text-xs">{formatDateTime(b.createdAt)}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card title="Bilgiler">
          <DL items={[["Toptancı (açan)", t.owner.name], ["Başlangıç fiyatı", t.startPrice ? formatTL(t.startPrice) : "—"], ["Kategori", `${t.category.parent?.name ?? ""} › ${t.category.name}`], ["Miktar", `${formatNumber(t.quantity)} ${t.unit}`], ["Son katılım", formatDateTime(t.deadline)], ["Tahmini teslimat", formatDate(t.estimatedDelivery)], ["Ödeme", t.paymentTerms], ["Seçim gerekçesi", t.awardNote], ["İptal gerekçesi", t.cancelReason]]} />
          <p className="mt-4 whitespace-pre-line text-sm text-slate-600">{t.description}</p>
        </Card>
      </div>
    </>
  );
}
