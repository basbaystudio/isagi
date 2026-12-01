import { Shell, type MenuItem } from "@/components/shell";
import { CompanyStatusBanner } from "@/components/company-banner";
import { requireBuyerPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasCompanyPermission, ROLE_LABELS, type CompanyPermission } from "@/lib/permissions";
import { logoutAction } from "@/server/auth-actions";
import { unreadMessages, unreadNotifications } from "@/server/panel-data";
import { currentSubscription } from "@/lib/subscription";
import { getSettings } from "@/lib/settings";
import { runMaintenance } from "@/lib/maintenance";

export default async function BuyerLayout({ children }: { children: React.ReactNode }) {
  const u = await requireBuyerPage();
  await runMaintenance();
  const cid = u.company.id;
  const [msgs, notifs, newQuotes, sub, settings] = await Promise.all([
    unreadMessages(cid),
    unreadNotifications(cid),
    db.quote.count({ where: { status: "SENT", request: { buyerId: cid } } }),
    currentSubscription(cid),
    getSettings(),
  ]);
  const all: (MenuItem & { perm?: CompanyPermission })[] = [
    { href: "/firma", label: "Genel Bakış", icon: "home" },
    { href: "/firma/urunler", label: "Ürün Ara", icon: "search" },
    { href: "/firma/tedarikciler", label: "Tedarikçiler", icon: "building" },
    { href: "/firma/kategoriler", label: "Kategoriler", icon: "grid" },
    { href: "/firma/teklif-talepleri", label: "Teklif Taleplerim", icon: "doc", perm: "rfq" },
    { href: "/firma/gelen-teklifler", label: "Gelen Teklifler", icon: "inbox", perm: "rfq", badge: newQuotes },
    { href: "/firma/numuneler", label: "Numune Taleplerim", icon: "flask", perm: "samples" },
    { href: "/firma/siparisler", label: "Siparişlerim", icon: "cart", perm: "orders" },
    { href: "/firma/ihaleler", label: "İhaleler", icon: "gavel", perm: "tenders" },
    { href: "/firma/katildigim-ihaleler", label: "Katıldığım İhaleler", icon: "list", perm: "tenders" },
    { href: "/firma/mesajlar", label: "Mesajlar", icon: "chat", perm: "messages", badge: msgs },
    { href: "/firma/favoriler", label: "Favorilerim", icon: "heart" },
    { href: "/firma/bildirimler", label: "Bildirimler", icon: "bell", badge: notifs },
    { href: "/firma/uyelik", label: "Üyelik Paketim", icon: "badge", perm: "owner" },
    { href: "/firma/bakiye", label: "Bakiye İşlemlerim", icon: "wallet", perm: "finance" },
    { href: "/firma/profil", label: "Firma Bilgilerim", icon: "building" },
    { href: "/firma/personel", label: "Personel Yönetimi", icon: "users", perm: "owner" },
    { href: "/firma/destek", label: "Destek", icon: "help" },
  ];
  const menu = all.filter((m) => !m.perm || hasCompanyPermission(u, m.perm)).map(({ perm: _p, ...m }) => m);
  return (
    <Shell
      variant="buyer"
      panelLabel="Alıcı"
      menu={menu}
      user={{ name: u.name, email: u.email, roleLabel: ROLE_LABELS[u.role] }}
      companyName={u.company.name}
      logoutAction={logoutAction}
      notificationHref="/firma/bildirimler"
      unread={notifs}
      topNotice={<CompanyStatusBanner company={u.company} base="/firma" subscriptionPending={!sub || sub.status === "PENDING_PAYMENT"} trialDaysLeft={sub?.status === "TRIALING" && sub.trialEndsAt ? Math.max(0, Math.ceil((sub.trialEndsAt.getTime() - Date.now()) / 864e5)) : undefined} announcement={settings.announcement} />}
    >
      {children}
    </Shell>
  );
}
