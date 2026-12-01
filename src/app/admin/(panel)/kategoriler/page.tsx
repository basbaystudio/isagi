import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionButton, Checkbox, Input, ModalForm, Select, Textarea } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { deleteCategoryAction, moveCategoryAction, saveCategoryAction } from "@/server/admin-actions";

export const metadata = { title: "Kategori Yönetimi" };

type Cat = { id: string; name: string; parentId: string | null; description: string | null; sortOrder: number; isActive: boolean };

function CatForm({ c, mains }: { c?: Cat; mains: { value: string; label: string }[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <Input name="name" label="Kategori adı" required defaultValue={c?.name} />
      <Select name="parentId" label="Üst kategori" placeholder="— Ana kategori —" options={mains.filter((m) => m.value !== c?.id)} defaultValue={c?.parentId ?? ""} />
      <Textarea name="description" label="Açıklama" rows={2} defaultValue={c?.description ?? ""} />
      <Input name="sortOrder" type="number" min={0} label="Sıra" defaultValue={c?.sortOrder ?? 0} />
      <Checkbox name="isActive" label="Aktif (alıcılara görünür)" defaultChecked={c?.isActive ?? true} />
    </>
  );
}

export default async function AdminCategories() {
  await requireAdminPage("categories.manage");
  const cats = await db.category.findMany({
    where: { parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { children: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } }, _count: { select: { adSlots: true } } },
  });
  const mains = cats.map((c) => ({ value: c.id, label: c.name }));
  const Row = ({ c, count, sub }: { c: Cat; count?: number; sub?: boolean }) => (
    <div className={`flex flex-wrap items-center justify-between gap-2 py-2 ${sub ? "pl-6" : ""}`}>
      <div className="flex items-center gap-2">
        <span className={sub ? "text-sm" : "font-semibold text-navy-900"}>{c.name}</span>
        {!c.isActive && <Badge tone="gray">Pasif</Badge>}
        {count !== undefined && <span className="text-xs text-slate-500">{count} ürün</span>}
      </div>
      <div className="flex gap-1">
        <ActionButton action={moveCategoryAction} fields={{ id: c.id, dir: "up" }} label="↑" className="btn btn-ghost btn-sm" />
        <ActionButton action={moveCategoryAction} fields={{ id: c.id, dir: "down" }} label="↓" className="btn btn-ghost btn-sm" />
        <ModalForm trigger="Düzenle" triggerClassName="btn btn-outline btn-sm" title={`Düzenle: ${c.name}`} action={saveCategoryAction} schema="category"><CatForm c={c} mains={mains} /></ModalForm>
        <ActionButton action={deleteCategoryAction} fields={{ id: c.id }} label="Sil" className="btn btn-ghost btn-sm text-red-600" confirm={`"${c.name}" silinsin mi? Bağlı ürün/alt kategori varsa silme engellenir.`} />
      </div>
    </div>
  );
  return (
    <>
      <PageHeader title="Kategori Yönetimi" description="Ana ve alt kategoriler. Yeni ana kategori oluşturulduğunda kategoriye ait 5 reklam alanı otomatik oluşturulur." actions={<ModalForm trigger="Yeni kategori" title="Yeni kategori" action={saveCategoryAction} schema="category"><CatForm mains={mains} /></ModalForm>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {cats.map((c) => (
          <Card key={c.id}>
            <Row c={c} />
            <p className="mb-1 text-xs text-slate-500">{c._count.adSlots} reklam alanı · {c.children.length} alt kategori</p>
            <div className="divide-y divide-slate-100 border-t border-slate-100">{c.children.map((s) => <Row key={s.id} c={s} count={s._count.products} sub />)}</div>
          </Card>
        ))}
      </div>
    </>
  );
}
