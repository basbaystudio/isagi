import { Shell, type MenuItem } from "@/components/shell";
import { CompanyStatusBanner } from "@/components/company-banner";
import { requireSupplierPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasCompanyPermission, ROLE_LABELS, type CompanyPermission } from "@/lib/permissions";
import { logoutAction } from "@/server/auth-actions";
import { unreadMessages, unreadNotifications } from "@/server/panel-data";
import { currentSubscription } from "@/lib/subscription";
import { getSettings } from "@/lib/settings";
import { runMaintenance } from "@/lib/maintenance";

export default async function SupplierLayout({ children }: { children: React.ReactNode }) {
  const u = await requireSupplierPage();
  await runMaintenance();
  const cid = u.company.id;
  const [msgs, notifs, newRfqs, newSamples, newOrders, sub, settings] = await Promise.all([
    unreadMessages(cid),
    unreadNotifications(cid),
    db.quoteRequest.count({ where: { supplierId: cid, status: "PENDING" } }),
    db.sampleRequest.count({ where: { supplierId: cid, status: { in: ["CREATED", "IN_REVIEW"] } } }),
    db.order.count({ where: { supplierId: cid, status: "PENDING_APPROVAL" } }),
    currentSubscription(cid),
    getSettings(),
  ]);
  const all: (MenuItem & { perm?: CompanyPermission })[] = [
    { href: "/toptanci", label: "Genel Bakış", icon: "home" },
    { href: "/toptanci/urunler", label: "Ürünlerim", icon: "box", perm: "products" },
    { href: "/toptanci/urunler/yeni", label: "Yeni Ürün Ekle", icon: "plus", perm: "products", exact: true },
    { href: "/toptanci/teklif-talepleri", label: "Teklif Talepleri", icon: "inbox", perm: "quotes", badge: newRfqs },
    { href: "/toptanci/verilen-teklifler", label: "Verdiğim Teklifler", icon: "send", perm: "quotes" },
    { href: "/toptanci/ihaleler", label: "İhaleler", icon: "gavel", perm: "tenders" },
    { href: "/toptanci/katildigim-ihaleler", label: "Katıldığım İhaleler", icon: "list", perm: "tenders" },
    { href: "/toptanci/numuneler", label: "Numune Talepleri", icon: "flask", perm: "samples", badge: newSamples },
    { href: "/toptanci/siparisler", label: "Siparişler", icon: "cart", perm: "orders", badge: newOrders },
    { href: "/toptanci/musteriler", label: "Müşterilerim", icon: "users", perm: "orders" },
    { href: "/toptanci/mesajlar", label: "Mesajlar", icon: "chat", perm: "messages", badge: msgs },
    { href: "/toptanci/reklamlar", label: "Reklam Yönetimi", icon: "megaphone", perm: "ads" },
    { href: "/toptanci/reklam-ver", label: "Reklam Ver", icon: "tag", perm: "ads" },
    { href: "/toptanci/bakiye", label: "Bakiye İşlemleri", icon: "wallet", perm: "finance" },
    { href: "/toptanci/abonelik", label: "Abonelik Paketim", icon: "badge", perm: "owner" },
    { href: "/toptanci/profil", label: "Firma Profilim", icon: "building" },
    { href: "/toptanci/raporlar", label: "Performans Raporlarım", icon: "chart" },
    { href: "/toptanci/bildirimler", label: "Bildirimler", icon: "bell", badge: notifs },
    { href: "/toptanci/destek", label: "Destek", icon: "help" },
  ];
  const menu = all.filter((m) => !m.perm || hasCompanyPermission(u, m.perm)).map(({ perm: _p, ...m }) => m);
  return (
    <Shell
      variant="supplier"
      panelLabel="Tedarikçi"
      menu={menu}
      user={{ name: u.name, email: u.email, roleLabel: ROLE_LABELS[u.role] }}
      companyName={u.company.name}
      logoutAction={logoutAction}
      notificationHref="/toptanci/bildirimler"
      unread={notifs}
      topNotice={<CompanyStatusBanner company={u.company} base="/toptanci" subscriptionPending={!sub || sub.status === "PENDING_PAYMENT"} trialDaysLeft={sub?.status === "TRIALING" && sub.trialEndsAt ? Math.max(0, Math.ceil((sub.trialEndsAt.getTime() - Date.now()) / 864e5)) : undefined} announcement={settings.announcement} />}
    >
      {children}
    </Shell>
  );
}
