import { db } from "@/lib/db";
import { ActionForm, Input, SubmitButton } from "@/components/forms";
import { Card, EmptyState, Notice, PageHeader, Pagination, StatCard, StatusBadge, Table } from "@/components/ui";
import { code, formatDateTime, formatTL, toNum } from "@/lib/format";
import { TX_STATUS, TX_TYPE, options } from "@/lib/labels";
import { enumOrUndef, listParams, type SP } from "@/lib/list";
import { companyBalance } from "@/lib/subscription";
import { requestTopupAction } from "@/server/company-actions";
import { ListToolbar } from "@/components/list-toolbar";
import { getSettings } from "@/lib/settings";

export async function BalancePage({ companyId, sp, showAdsNote }: { companyId: string; sp: SP; showAdsNote?: boolean }) {
  const lp = listParams(sp, { sort: { createdAt: "createdAt", amount: "amount" }, defaultSort: "createdAt:desc" });
  const type = enumOrUndef(lp.get("tur"), TX_TYPE);
  const status = enumOrUndef(lp.get("durum"), TX_STATUS);
  const where = { companyId, ...(type ? { type } : {}), ...(status ? { status } : {}), ...(lp.q ? { OR: [{ description: { contains: lp.q, mode: "insensitive" as const } }, { reference: { contains: lp.q, mode: "insensitive" as const } }] } : {}) };
  const [balance, txs, total, pending, settings] = await Promise.all([
    companyBalance(companyId),
    db.transaction.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take }),
    db.transaction.count({ where }),
    db.transaction.aggregate({ where: { companyId, type: "BALANCE_TOPUP", status: "PENDING" }, _sum: { amount: true } }),
    getSettings(),
  ]);
  return (
    <>
      <PageHeader title="Bakiye İşlemleri" description="Bakiyeniz reklam ve ek hizmet ödemelerinde kullanılır." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Kullanılabilir bakiye" value={formatTL(balance)} tone="green" />
        <StatCard label="Onay bekleyen yükleme" value={formatTL(pending._sum.amount)} tone="orange" />
        <StatCard label="Toplam işlem" value={total} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ListToolbar placeholder="Açıklama veya referans ara…" filters={[{ name: "tur", label: "Tür", options: options(TX_TYPE) }, { name: "durum", label: "Durum", options: options(TX_STATUS) }]} />
          <Table sp={sp} cols={[{ label: "No" }, { label: "Tarih", sort: "createdAt" }, { label: "Tür" }, { label: "Açıklama" }, { label: "Tutar", sort: "amount", className: "text-right" }, { label: "Durum" }]} empty={<EmptyState title="Henüz işlem yok" description="Bakiye yükleme talebi oluşturarak başlayabilirsiniz." />}>
            {txs.map((t) => (
              <tr key={t.id}>
                <td className="font-mono text-xs">{code("IS", t.no)}</td>
                <td className="whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                <td><StatusBadge map={TX_TYPE} value={t.type} /></td>
                <td className="max-w-xs">{t.description}{t.reference && <p className="text-xs text-slate-500">Ref: {t.reference}</p>}</td>
                <td className={`whitespace-nowrap text-right font-semibold ${!t.affectsBalance ? "text-slate-500" : toNum(t.amount) < 0 ? "text-red-600" : "text-emerald-700"}`}>
                  {t.affectsBalance ? formatTL(t.amount) : formatTL(t.revenue)}
                  {!t.affectsBalance && <p className="text-[10px] font-normal">platform dışı ödeme</p>}
                </td>
                <td><StatusBadge map={TX_STATUS} value={t.status} /></td>
              </tr>
            ))}
          </Table>
          <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
        </div>
        <Card title="Bakiye yükle">
          <Notice tone="warn">Bu MVP sürümünde online ödeme entegrasyonu yoktur. Tutarı havale/EFT ile gönderip talep oluşturun; ISAGI finans ekibi ödemeyi doğruladıktan sonra bakiyenize yansır.</Notice>
          <div className="my-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-700">Havale bilgileri (örnek)</p>
            <p>Alıcı: ISAGI Teknoloji A.Ş.</p>
            <p>IBAN: TR00 0000 0000 0000 0000 0000 00</p>
            <p>Açıklamaya firma adınızı yazın. Sorular: {settings.supportEmail}</p>
          </div>
          <ActionForm action={requestTopupAction} schema="topup" resetOnSuccess className="space-y-3">
            <Input name="amount" type="number" min={100} step="0.01" label="Tutar (TL)" required />
            <Input name="reference" label="Dekont no / açıklama" required />
            <SubmitButton className="btn btn-accent w-full">Yükleme talebi oluştur</SubmitButton>
          </ActionForm>
          {showAdsNote && <p className="mt-3 text-xs text-slate-500">Reklam başvurularında tutar, ISAGI onayı sonrasında bakiyenizden düşülür.</p>}
        </Card>
      </div>
    </>
  );
}
