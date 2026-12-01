import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { visibleProductWhere } from "@/lib/catalog";
import { fileUrl } from "@/lib/storage";
import { ActionButton, Input, ModalForm, Textarea } from "@/components/forms";
import { Avatar, Badge, Card, DemoBadge, Notice, PageHeader, ProductThumb, Stars, VerifiedBadge } from "@/components/ui";
import { formatNumber, formatTL } from "@/lib/format";
import { createSampleAction } from "@/server/trade-actions";
import { toggleFavoriteAction } from "@/server/catalog-actions";
import { hasCompanyPermission } from "@/lib/permissions";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage();
  const { id } = await params;
  const p = await db.product.findFirst({
    where: { id, ...visibleProductWhere },
    include: { images: { orderBy: { sortOrder: "asc" } }, priceTiers: { orderBy: { minQty: "asc" } }, category: { include: { parent: true } }, supplier: true },
  });
  if (!p) notFound();
  await db.product.update({ where: { id: p.id }, data: { views: { increment: 1 } } });
  const fav = await db.favorite.findFirst({ where: { companyId: u.company.id, productId: p.id } });
  const specs = (p.specs as { key: string; value: string }[]) ?? [];
  const vars = (p.variations as { name: string; options: string[] }[]) ?? [];
  const supplierOk = p.supplier.status === "APPROVED";
  const buyerOk = u.company.status === "APPROVED";
  return (
    <>
      <PageHeader
        title={p.name}
        description={<>{p.category.parent?.name} › {p.category.name} {p.isDemo && <DemoBadge />}</>}
        back={{ href: "/firma/urunler", label: "Ürün arama" }}
        actions={<ActionButton action={toggleFavoriteAction} fields={{ productId: p.id }} label={fav ? "♥ Favorilerde" : "♡ Favorilere ekle"} className={`btn ${fav ? "btn-accent" : "btn-outline"}`} />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card pad={false}>
            <div className="grid gap-0 md:grid-cols-2">
              <div className="overflow-hidden rounded-tl-xl md:rounded-bl-xl">
                <ProductThumb src={fileUrl(p.images[0]?.fileId)} name={p.name} category={p.category.parent?.name} className="h-72" />
                {p.images.length > 1 && (
                  <div className="grid grid-cols-5 gap-1 p-1">
                    {p.images.slice(1).map((im) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a key={im.id} href={fileUrl(im.fileId)!} target="_blank"><img src={fileUrl(im.fileId)!} alt="" className="h-14 w-full rounded object-cover" /></a>
                    ))}
                  </div>
                )}
              </div>
              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kademeli fiyatlandırma</p>
                <table className="mt-2 w-full text-sm">
                  <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Miktar</th><th className="py-1 text-right">Birim fiyat</th></tr></thead>
                  <tbody>
                    {p.priceTiers.map((t, i) => (
                      <tr key={t.id} className="border-t border-slate-100">
                        <td className="py-2">{formatNumber(t.minQty)}{p.priceTiers[i + 1] ? ` – ${formatNumber(p.priceTiers[i + 1].minQty - 1)}` : "+"} {p.unit}</td>
                        <td className="py-2 text-right font-semibold text-navy-900">{formatTL(t.unitPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-slate-500">Fiyatlar KDV hariç, bilgi amaçlıdır. Kesin fiyat için teklif isteyin.</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-slate-500">Min. sipariş</dt><dd className="font-medium">{formatNumber(p.moq)} {p.unit}</dd></div>
                  <div><dt className="text-xs text-slate-500">Stok</dt><dd className="font-medium">{formatNumber(p.stock)} {p.unit}</dd></div>
                  <div className="col-span-2"><dt className="text-xs text-slate-500">Teslimat bölgeleri</dt><dd className="mt-1 flex flex-wrap gap-1">{p.regions.map((r) => <Badge key={r} tone="navy">{r}</Badge>)}</dd></div>
                </dl>
                <div className="mt-5 flex flex-col gap-2">
                  {!supplierOk && <Notice tone="warn">Bu tedarikçinin doğrulaması devam ediyor; doğrulama tamamlanınca teklif ve numune talep edebilirsiniz.</Notice>}
                  {supplierOk && !buyerOk && <Notice tone="warn">Teklif ve numune talebi için firmanızın doğrulanması gerekir.</Notice>}
                  {supplierOk && buyerOk && hasCompanyPermission(u, "rfq") && <Link href={`/firma/teklif-talepleri/yeni?urun=${p.id}`} className="btn btn-accent py-2.5">Teklif iste</Link>}
                  {supplierOk && buyerOk && hasCompanyPermission(u, "samples") && (
                    <ModalForm trigger="Numune talep et" triggerClassName="btn btn-outline" title={`Numune talebi – ${p.name}`} action={createSampleAction} schema="sample" submitLabel="Numune talebini gönder">
                      <input type="hidden" name="productId" value={p.id} />
                      <Input name="quantity" type="number" min={1} defaultValue={1} label={`Numune miktarı (${p.unit})`} required />
                      <Textarea name="address" label="Teslimat adresi" required rows={2} defaultValue={u.company.address ?? ""} />
                      <Textarea name="notes" label="Not (opsiyonel)" rows={2} />
                    </ModalForm>
                  )}
                </div>
              </div>
            </div>
          </Card>
          <Card title="Ürün açıklaması"><p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{p.description}</p></Card>
          {(specs.length > 0 || vars.length > 0) && (
            <Card title="Teknik özellikler">
              <table className="w-full text-sm">
                <tbody>
                  {specs.map((s) => <tr key={s.key} className="border-b border-slate-100 last:border-0"><td className="w-1/3 py-2 text-slate-500">{s.key}</td><td className="py-2 font-medium">{s.value}</td></tr>)}
                  {vars.map((v) => <tr key={v.name} className="border-b border-slate-100 last:border-0"><td className="py-2 text-slate-500">{v.name} (varyasyon)</td><td className="py-2"><div className="flex flex-wrap gap-1">{v.options.map((o) => <Badge key={o}>{o}</Badge>)}</div></td></tr>)}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        <Card title="Tedarikçi">
          <div className="flex items-center gap-3">
            <Avatar name={p.supplier.name} src={fileUrl(p.supplier.logoFileId)} size={48} />
            <div className="min-w-0">
              <Link href={`/firma/tedarikciler/${p.supplier.id}`} className="block truncate font-semibold text-navy-900 hover:underline">{p.supplier.name}</Link>
              <p className="text-xs text-slate-500">{p.supplier.city}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">{supplierOk && <VerifiedBadge />}<Stars value={p.supplier.rating} count={p.supplier.ratingCount} /></div>
          {p.supplier.description && <p className="mt-3 line-clamp-4 text-sm text-slate-600">{p.supplier.description}</p>}
          <Link href={`/firma/tedarikciler/${p.supplier.id}`} className="btn btn-outline mt-4 w-full">Tedarikçi profili</Link>
        </Card>
      </div>
    </>
  );
}
