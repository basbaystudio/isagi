import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, ActionForm, Checkbox, Input, ModalForm, Select, SubmitButton, Textarea } from "@/components/forms";
import { AdCalendar } from "@/components/ad-calendar";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/ui";
import { formatDate, formatTL } from "@/lib/format";
import { AD_SLOT_TYPE, options } from "@/lib/labels";
import { spGet, type SP } from "@/lib/list";
import { addAdBlockAction, removeAdBlockAction, saveAdSlotAction } from "@/server/admin-actions";

export const metadata = { title: "Reklam Alanları" };

type Slot = Awaited<ReturnType<typeof db.adSlot.findMany>>[number];

function SlotFields({ s, cats }: { s?: Slot; cats: { value: string; label: string }[] }) {
  return (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Input name="name" label="Alan adı" required defaultValue={s?.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select name="categoryId" label="Kategori" required options={cats} defaultValue={s?.categoryId} />
        <Select name="type" label="Tür" required options={options(AD_SLOT_TYPE)} defaultValue={s?.type} />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Input name="pricePerDay" type="number" step="0.01" min={0} label="Günlük fiyat" required defaultValue={s ? Number(s.pricePerDay) : ""} />
        <Input name="capacity" type="number" min={1} label="Kapasite" required defaultValue={s?.capacity ?? 1} />
        <Input name="minDays" type="number" min={1} label="Min. gün" required defaultValue={s?.minDays ?? 7} />
        <Input name="maxDays" type="number" min={1} label="Maks. gün" required defaultValue={s?.maxDays ?? 90} />
      </div>
      <Textarea name="description" label="Açıklama" rows={2} defaultValue={s?.description ?? ""} />
      <Checkbox name="isActive" label="Aktif (başvuruya açık)" defaultChecked={s?.isActive ?? true} />
    </>
  );
}

export default async function AdSlots({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("ads.manage");
  const sp = await searchParams;
  const selected = spGet(sp, "alan");
  const cats = await db.category.findMany({ where: { parentId: null }, orderBy: { sortOrder: "asc" }, include: { adSlots: { orderBy: { type: "asc" }, include: { _count: { select: { campaigns: { where: { status: { in: ["ACTIVE", "APPROVED", "PAUSED"] } } } } } } } } });
  const catOpts = cats.map((c) => ({ value: c.id, label: c.name }));
  const slot = selected ? await db.adSlot.findUnique({ where: { id: selected }, include: { category: true, blocks: { orderBy: { startDate: "asc" } }, campaigns: { where: { status: { in: ["ACTIVE", "APPROVED", "PAUSED", "PENDING_REVIEW"] } }, include: { supplier: { select: { name: true } } }, orderBy: { startDate: "asc" } } } }) : null;
  return (
    <>
      <PageHeader title="Reklam Alanları" description="Her ana kategorinin kendi reklam alanları vardır. Bir alanı seçerek müsaitlik takvimini yönetebilirsiniz." actions={<ModalForm trigger="Yeni reklam alanı" title="Yeni reklam alanı" action={saveAdSlotAction} schema="adSlot"><SlotFields cats={catOpts} /></ModalForm>} />
      {slot && (
        <Card title={`${slot.name} – müsaitlik takvimi`} className="mb-6" actions={<Link href="?" className="link text-xs">Kapat</Link>}>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2"><AdCalendar slotId={slot.id} /></div>
            <div className="space-y-4">
              <ActionForm action={addAdBlockAction} schema="adBlock" resetOnSuccess className="space-y-2">
                <p className="text-sm font-semibold">Tarih aralığını rezervasyona kapat</p>
                <input type="hidden" name="slotId" value={slot.id} />
                <div className="grid grid-cols-2 gap-2"><Input name="startDate" type="date" label="Başlangıç" required /><Input name="endDate" type="date" label="Bitiş" required /></div>
                <Input name="reason" label="Neden" placeholder="Bakım, iç kampanya…" />
                <SubmitButton className="btn btn-outline btn-sm">Kapat</SubmitButton>
              </ActionForm>
              <ul className="space-y-1 text-xs">
                {slot.blocks.map((b) => <li key={b.id} className="flex items-center justify-between gap-2"><span>{formatDate(b.startDate)} – {formatDate(b.endDate)} {b.reason && `(${b.reason})`}</span><ActionButton action={removeAdBlockAction} fields={{ id: b.id }} label="Kaldır" className="btn btn-ghost btn-sm" /></li>)}
              </ul>
            </div>
          </div>
          <h3 className="mt-5 text-sm font-semibold">Bu alandaki kampanyalar</h3>
          <ul className="mt-2 space-y-1 text-sm">{slot.campaigns.length === 0 ? <li className="text-slate-500">Yok</li> : slot.campaigns.map((c) => <li key={c.id}>{c.supplier.name} – {c.title} · {formatDate(c.startDate)}–{formatDate(c.endDate)} · {c.status}</li>)}</ul>
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {cats.map((c) => (
          <Card key={c.id} title={c.name} pad={false}>
            <table className="tbl">
              <tbody>
                {c.adSlots.map((s) => (
                  <tr key={s.id}>
                    <td><StatusBadge map={AD_SLOT_TYPE} value={s.type} />{!s.isActive && <Badge tone="gray">Pasif</Badge>}</td>
                    <td className="whitespace-nowrap text-right">{formatTL(s.pricePerDay)}/gün</td>
                    <td className="text-xs">kap. {s.capacity} · {s._count.campaigns} rezerve</td>
                    <td className="whitespace-nowrap">
                      <Link href={`?alan=${s.id}`} className="btn btn-ghost btn-sm">Takvim</Link>
                      <ModalForm trigger="Düzenle" triggerClassName="btn btn-outline btn-sm" title={`Düzenle: ${s.name}`} action={saveAdSlotAction} schema="adSlot"><SlotFields s={s} cats={catOpts} /></ModalForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
      </div>
    </>
  );
}
