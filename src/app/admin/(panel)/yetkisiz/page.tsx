import { EmptyState } from "@/components/ui";
export default function Forbidden() {
  return <EmptyState title="Bu sayfaya erişim yetkiniz yok" description="Bu bölüm için Süper Admin’in size yetki tanımlaması gerekir." />;
}
