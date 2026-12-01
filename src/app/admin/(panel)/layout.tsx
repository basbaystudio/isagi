import { Shell, type MenuItem } from "@/components/shell";
import { requireAdminPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasAdminPermission, ROLE_LABELS, type AdminPermission } from "@/lib/permissions";
import { logoutAction } from "@/server/auth-actions";
import { runMaintenance } from "@/lib/maintenance";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdminPage();
  await runMaintenance();
  const [verif, ads, complaints, tickets, topups, appeals, notifs, disputes] = await Promise.all([
    db.company.count({ where: { status: { in: ["NEW", "IN_REVIEW"] } } }),
    db.adCampaign.count({ where: { status: "PENDING_REVIEW" } }),
    db.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    db.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.transaction.count({ where: { status: "PENDING" } }),
    db.riskAppeal.count({ where: { status: "OPEN" } }),
    db.notification.count({ where: { forAdmins: true, readAt: null } }),
    db.order.count({ where: { status: "DISPUTED" } }),
  ]);
  const all: (MenuItem & { perm?: AdminPermission | "SUPER" })[] = [
    { href: "/admin", label: "Genel Bakış", icon: "home" },
    { href: "/admin/firmalar", label: "Firma Yönetimi", icon: "building", perm: "companies.view" },
    { href: "/admin/tedarikciler", label: "Tedarikçi Yönetimi", icon: "box", perm: "companies.view" },
    { href: "/admin/kullanicilar", label: "Kullanıcı Yönetimi", icon: "users", perm: "users.manage" },
    { href: "/admin/personel", label: "Personel ve Yetkiler", icon: "key", perm: "SUPER" },
    { href: "/admin/dogrulama", label: "Firma Doğrulama Talepleri", icon: "check", perm: "companies.view", badge: verif },
    { href: "/admin/urunler", label: "Ürün Yönetimi", icon: "box", perm: "products.manage" },
    { href: "/admin/kategoriler", label: "Kategori Yönetimi", icon: "grid", perm: "categories.manage" },
    { href: "/admin/teklifler", label: "Teklif Yönetimi", icon: "doc", perm: "trade.view" },
    { href: "/admin/numuneler", label: "Numune Talepleri", icon: "flask", perm: "trade.view" },
    { href: "/admin/siparisler", label: "Sipariş Yönetimi", icon: "cart", perm: "trade.view", badge: disputes },
    { href: "/admin/ihaleler", label: "İhale Yönetimi", icon: "gavel", perm: "trade.view" },
    { href: "/admin/sikayetler", label: "Mesaj ve Şikâyet Yönetimi", icon: "chat", perm: "complaints.manage", badge: complaints },
    { href: "/admin/risk", label: "Risk ve Güven Yönetimi", icon: "shield", perm: "risk.view", badge: appeals },
    { href: "/admin/paketler", label: "Üyelik Paketleri", icon: "badge", perm: "packages.manage" },
    { href: "/admin/abonelikler", label: "Abonelik Yönetimi", icon: "calendar", perm: "finance.view" },
    { href: "/admin/kurulum-ucretleri", label: "Kurulum Ücretleri", icon: "coins", perm: "finance.view" },
    { href: "/admin/bakiye", label: "Bakiye ve İşlem Yönetimi", icon: "wallet", perm: "finance.view", badge: topups },
    { href: "/admin/reklam-alanlari", label: "Reklam Alanları", icon: "grid", perm: "ads.manage" },
    { href: "/admin/reklam-fiyatlari", label: "Reklam Fiyatlandırması", icon: "tag", perm: "ads.manage" },
    { href: "/admin/reklam-onaylari", label: "Reklam Onayları", icon: "megaphone", perm: "ads.manage", badge: ads },
    { href: "/admin/reklam-performansi", label: "Reklam Performansı", icon: "eye", perm: "ads.manage" },
    { href: "/admin/finans", label: "Finansal Raporlar", icon: "chart", perm: "finance.view" },
    { href: "/admin/raporlar", label: "Platform Raporları", icon: "chart", perm: "reports.view" },
    { href: "/admin/ayarlar", label: "Sistem Ayarları", icon: "cog", perm: "settings.manage" },
    { href: "/admin/kayitlar", label: "İşlem Kayıtları", icon: "list", perm: "audit.view" },
    { href: "/admin/destek", label: "Destek Talepleri", icon: "help", perm: "support.manage", badge: tickets },
  ];
  const menu = all
    .filter((m) => !m.perm || (m.perm === "SUPER" ? u.role === "SUPER_ADMIN" : hasAdminPermission(u, m.perm)))
    .map(({ perm: _p, ...m }) => m);
  return (
    <Shell
      variant="admin"
      panelLabel={u.role === "SUPER_ADMIN" ? "Süper Admin" : "Yönetim"}
      menu={menu}
      user={{ name: u.name, email: u.email, roleLabel: ROLE_LABELS[u.role] }}
      logoutAction={logoutAction}
      notificationHref="/admin/bildirimler"
      unread={notifs}
    >
      {children}
    </Shell>
  );
}
