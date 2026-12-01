import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { Checkbox, Input, ModalForm, Select, Textarea } from "@/components/forms";
import { Badge, Card, Notice, PageHeader, Table } from "@/components/ui";
import { formatTL } from "@/lib/format";
import { saveAddonAction, savePackageAction } from "@/server/admin-actions";

export const metadata = { title: "Üyelik Paketleri" };

type Pkg = Awaited<ReturnType<typeof db.package.findMany>>[number];

function PackageFields({ p }: { p?: Pkg }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Input name="name" label="Paket adı" required defaultValue={p?.name} />
      <Textarea name="description" label="Açıklama" rows={2} defaultValue={p?.description ?? ""} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Select name="audience" label="Hedef" options={[{ value: "BUYER", label: "Firma (alıcı)" }, { value: "SUPPLIER", label: "Toptancı (tedarikçi)" }, { value: "BOTH", label: "Her ikisi" }]} defaultValue={p?.audience ?? "BUYER"} />
        <Select name="tier" label="Seviye" options={[{ value: "STANDARD", label: "Standart" }, { value: "PREMIUM", label: "Premium (rozet + öne çıkma)" }]} defaultValue={p?.tier ?? "STANDARD"} />
        <Input name="trialDays" type="number" min={0} max={365} label="Ücretsiz deneme (gün)" required defaultValue={p?.trialDays ?? 30} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="monthlyFee" type="number" step="0.01" min={0} label="Aylık ücret (TL)" required defaultValue={p ? Number(p.monthlyFee) : ""} />
        <Input name="yearlyFee" type="number" step="0.01" min={0} label="Yıllık ücret (TL)" required defaultValue={p ? Number(p.yearlyFee) : ""} />
        <Input name="setupFee" type="number" step="0.01" min={0} label="Kurulum ücreti (TL, tek seferlik)" required defaultValue={p ? Number(p.setupFee) : 0} />
      </div>
      <fieldset className="rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-sm font-medium text-slate-700">İşlem ücretleri (TL, deneme sonrası · 0 = ücretsiz)</legend>
        <div className="grid gap-3 sm:grid-cols-5">
          <Input name="tenderCreateFee" type="number" step="0.01" min={0} label="İhale oluşturma" required defaultValue={p ? Number(p.tenderCreateFee) : 0} />
          <Input name="tenderBidFee" type="number" step="0.01" min={0} label="İhaleye teklif" required defaultValue={p ? Number(p.tenderBidFee) : 0} />
          <Input name="rfqCreateFee" type="number" step="0.01" min={0} label="Teklif talebi" required defaultValue={p ? Number(p.rfqCreateFee) : 0} />
          <Input name="quoteFee" type="number" step="0.01" min={0} label="Teklif verme" required defaultValue={p ? Number(p.quoteFee) : 0} />
          <Input name="orderCreateFee" type="number" step="0.01" min={0} label="Sipariş oluşturma" required defaultValue={p ? Number(p.orderCreateFee) : 0} />
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-4">
        <Input name="maxProducts" type="number" min={0} label="Ürün limiti" required defaultValue={p?.maxProducts ?? 50} />
        <Input name="maxStaff" type="number" min={0} label="Kullanıcı limiti" required defaultValue={p?.maxStaff ?? 3} />
        <Input name="maxRfqPerMonth" type="number" min={0} label="Aylık teklif talebi" required defaultValue={p?.maxRfqPerMonth ?? 50} />
        <Input name="maxActiveTenders" type="number" min={0} label="Aktif ihale" required defaultValue={p?.maxActiveTenders ?? 3} />
      </div>
      <Textarea name="features" label="Özellikler (her satıra bir özellik)" rows={5} defaultValue={p?.features.join("\n")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="sortOrder" type="number" min={0} label="Sıra" defaultValue={p?.sortOrder ?? 0} />
        <div className="pt-6"><Checkbox name="isActive" label="Aktif (satışta)" defaultChecked={p?.isActive ?? true} /></div>
        <div className="pt-6"><Checkbox name="isFeatured" label="Öne çıkan" defaultChecked={p?.isFeatured} /></div>
      </div>
    </>
  );
}

export default async function Packages() {
  await requireAdminPage("packages.manage");
  const [pkgs, addons] = await Promise.all([
    db.package.findMany({ orderBy: [{ audience: "asc" }, { sortOrder: "asc" }], include: { _count: { select: { subscriptions: { where: { status: "ACTIVE" } } } } } }),
    db.addonService.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Üyelik Paketleri" description="Firma ve toptancı paketleri; aylık/yıllık üyelik ücreti, ücretsiz deneme süresi, işlem ücretleri ve (opsiyonel) kurulum ücreti ayrı tutulur. Değişiklikler herkese açık fiyatlandırma sayfasına anında yansır." actions={<ModalForm trigger="Yeni paket" title="Yeni paket" action={savePackageAction} schema="package"><PackageFields /></ModalForm>} />
      <Notice tone="info">Fiyat değişiklikleri mevcut abonelikleri etkilemez; yeni abonelik ve paket geçişlerinde uygulanır. Tüm değişiklikler işlem kayıtlarına yazılır.</Notice>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {pkgs.map((p) => (
          <Card key={p.id}>
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-bold text-navy-900">{p.name}</p><p className="text-xs text-slate-500">{p._count.subscriptions} aktif abone</p></div>
              <div className="flex gap-1">{p.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Pasif</Badge>}{p.isFeatured && <Badge tone="orange">Öne çıkan</Badge>}</div>
            </div>
            <p className="mt-1 text-xs text-slate-500">{p.audience === "BUYER" ? "Firma (alıcı)" : p.audience === "SUPPLIER" ? "Toptancı" : "Her ikisi"} · {p.tier === "PREMIUM" ? "Premium" : "Standart"} · {p.trialDays} gün deneme</p>
            <p className="mt-3 text-2xl font-black">{formatTL(p.monthlyFee)}<span className="text-sm font-medium text-slate-500"> / ay</span></p>
            <p className="text-sm text-slate-500">Yıllık: {formatTL(p.yearlyFee)}{Number(p.setupFee) > 0 && <> · Kurulum: {formatTL(p.setupFee)}</>}</p>
            <p className="mt-2 text-xs text-slate-600">İşlem: ihale {formatTL(p.tenderCreateFee)} · ihale teklifi {formatTL(p.tenderBidFee)} · talep {formatTL(p.rfqCreateFee)} · teklif {formatTL(p.quoteFee)} · sipariş {formatTL(p.orderCreateFee)}</p>
            <p className="mt-2 text-xs text-slate-600">Limitler: {p.maxProducts} ürün · {p.maxStaff} kullanıcı · {p.maxRfqPerMonth} talep/ay · {p.maxActiveTenders} ihale</p>
            <ul className="mt-2 space-y-0.5 text-xs text-slate-600">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
            <div className="mt-4"><ModalForm trigger="Düzenle" triggerClassName="btn btn-outline btn-sm" title={`Düzenle: ${p.name}`} action={savePackageAction} schema="package"><PackageFields p={p} /></ModalForm></div>
          </Card>
        ))}
      </div>
      <div className="mb-3 mt-10 flex items-center justify-between">
        <h2 className="text-lg font-bold">Ek hizmet fiyatları</h2>
        <ModalForm trigger="Yeni ek hizmet" triggerClassName="btn btn-outline" title="Yeni ek hizmet" action={saveAddonAction} schema="addon">
          <Input name="name" label="Hizmet adı" required />
          <Textarea name="description" label="Açıklama" rows={2} />
          <div className="grid grid-cols-2 gap-3"><Input name="price" type="number" step="0.01" min={0} label="Fiyat (TL)" required /><Input name="unit" label="Birim" required placeholder="tek seferlik / aylık" /></div>
          <Checkbox name="isActive" label="Aktif" defaultChecked />
        </ModalForm>
      </div>
      <Table cols={[{ label: "Hizmet" }, { label: "Fiyat", className: "text-right" }, { label: "Birim" }, { label: "Durum" }, { label: "" }]}>
        {addons.map((a) => (
          <tr key={a.id}>
            <td>{a.name}<p className="text-xs text-slate-500">{a.description}</p></td>
            <td className="text-right font-semibold">{formatTL(a.price)}</td>
            <td>{a.unit}</td>
            <td>{a.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Pasif</Badge>}</td>
            <td>
              <ModalForm trigger="Düzenle" triggerClassName="btn btn-outline btn-sm" title={`Düzenle: ${a.name}`} action={saveAddonAction} schema="addon">
                <input type="hidden" name="id" value={a.id} />
                <Input name="name" label="Hizmet adı" required defaultValue={a.name} />
                <Textarea name="description" label="Açıklama" rows={2} defaultValue={a.description ?? ""} />
                <div className="grid grid-cols-2 gap-3"><Input name="price" type="number" step="0.01" min={0} label="Fiyat (TL)" required defaultValue={Number(a.price)} /><Input name="unit" label="Birim" required defaultValue={a.unit} /></div>
                <Checkbox name="isActive" label="Aktif" defaultChecked={a.isActive} />
              </ModalForm>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
