import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { productCardInclude, visibleProductWhere, visibleSupplierWhere } from "@/lib/catalog";
import { fileUrl } from "@/lib/storage";
import { ActionButton, Input, ModalForm, Textarea } from "@/components/forms";
import { Avatar, Badge, Card, DL, DemoBadge, EmptyState, Notice, PageHeader, PremiumBadge, Stars, VerifiedBadge } from "@/components/ui";
import { ProductCard } from "@/components/product-card";
import { formatDate } from "@/lib/format";
import { startConversationAction } from "@/server/trade-actions";
import { toggleFavoriteAction } from "@/server/catalog-actions";
import { hasCompanyPermission } from "@/lib/permissions";

export default async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireBuyerPage();
  const { id } = await params;
  const s = await db.company.findFirst({ where: { id, ...visibleSupplierWhere } });
  if (!s) notFound();
  await db.company.update({ where: { id: s.id }, data: { profileViews: { increment: 1 } } });
  const [products, reviews, completed, fav] = await Promise.all([
    db.product.findMany({ where: { ...visibleProductWhere, supplierId: s.id }, include: productCardInclude, orderBy: { views: "desc" }, take: 12 }),
    db.review.findMany({ where: { supplierId: s.id }, orderBy: { createdAt: "desc" }, take: 5, include: { buyer: { select: { name: true } } } }),
    db.order.count({ where: { supplierId: s.id, status: "COMPLETED" } }),
    db.favorite.findFirst({ where: { companyId: u.company.id, supplierId: s.id } }),
  ]);
  const ok = s.status === "APPROVED" && u.company.status === "APPROVED";
  return (
    <>
      <PageHeader title={s.name} back={{ href: "/firma/tedarikciler", label: "Tedarikçiler" }} actions={<ActionButton action={toggleFavoriteAction} fields={{ supplierId: s.id }} label={fav ? "♥ Favorilerde" : "♡ Favorilere ekle"} className={`btn ${fav ? "btn-accent" : "btn-outline"}`} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <Avatar name={s.name} src={fileUrl(s.logoFileId)} size={80} />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">{s.isPremium && <PremiumBadge label="Premium Toptancı" />}{s.status === "APPROVED" ? <VerifiedBadge /> : <Badge tone="yellow">Doğrulama sürecinde</Badge>}<Stars value={s.rating} count={s.ratingCount} />{s.isDemo && <DemoBadge />}</div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">{s.description ?? "Firma açıklaması eklenmemiş."}</p>
              </div>
            </div>
            <div className="mt-5 border-t border-slate-100 pt-5">
              <DL items={[
                ["Faaliyet alanları", <div key="s" className="flex flex-wrap gap-1">{s.sectors.map((x) => <Badge key={x} tone="navy">{x}</Badge>)}</div>],
                ["Hizmet bölgeleri", s.serviceRegions.join(", ") || "—"],
                ["Merkez", s.city],
                ["Kuruluş yılı", s.foundedYear],
                ["Çalışan sayısı", s.employeeCount],
                ["Tamamlanan sipariş", completed],
                ["Platform üyeliği", formatDate(s.approvedAt ?? s.createdAt)],
              ]} />
            </div>
          </Card>
          <div>
            <h2 className="mb-3 text-lg font-bold">Ürünler</h2>
            {products.length === 0 ? <EmptyState title="Yayında ürün yok" /> : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{products.map((p) => <ProductCard key={p.id} p={p} href={`/firma/urunler/${p.id}`} />)}</div>
            )}
          </div>
        </div>
        <div className="space-y-6">
          <Card title="İletişim ve teklif">
            {!ok && <Notice tone="warn">Teklif ve mesaj için hem sizin hem tedarikçinin doğrulanmış olması gerekir.</Notice>}
            {ok && (
              <div className="flex flex-col gap-2">
                {hasCompanyPermission(u, "rfq") && <Link href={`/firma/teklif-talepleri/yeni?tedarikci=${s.id}`} className="btn btn-accent">Teklif iste</Link>}
                {hasCompanyPermission(u, "messages") && (
                  <ModalForm trigger="Mesaj gönder" triggerClassName="btn btn-outline" title={`${s.name} ile mesajlaşma`} action={startConversationAction} schema="newConversation" submitLabel="Gönder">
                    <input type="hidden" name="supplierId" value={s.id} />
                    <Input name="subject" label="Konu" required />
                    <Textarea name="body" label="Mesajınız" required rows={5} />
                  </ModalForm>
                )}
              </div>
            )}
          </Card>
          <Card title="Değerlendirmeler">
            {reviews.length === 0 ? <p className="text-sm text-slate-500">Henüz değerlendirme yok.</p> : (
              <ul className="space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} className="border-b border-slate-100 pb-3 last:border-0">
                    <Stars value={r.rating} />
                    {r.comment && <p className="mt-1 text-sm text-slate-700">{r.comment}</p>}
                    <p className="text-xs text-slate-400">{r.buyer.name} · {formatDate(r.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
