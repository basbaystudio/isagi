import Link from "next/link";
import type { CompanyStatus, CompanyType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ListToolbar } from "@/components/list-toolbar";
import { DemoBadge, EmptyState, PageHeader, Pagination, StatusBadge, Table } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { COMPANY_STATUS, COMPANY_TYPE, RISK_LEVEL, options } from "@/lib/labels";
import { enumOrUndef, ilike, listParams, type SP } from "@/lib/list";

export async function AdminCompanyList({ type, sp, title, description, statuses }: { type?: CompanyType; sp: SP; title: string; description: string; statuses?: CompanyStatus[] }) {
  const lp = listParams(sp, { sort: { tarih: "createdAt", ad: "name", puan: "rating" }, defaultSort: "tarih:desc" });
  const status = enumOrUndef(lp.get("durum"), COMPANY_STATUS);
  const risk = enumOrUndef(lp.get("risk"), RISK_LEVEL);
  const t = type ?? enumOrUndef(lp.get("tur"), COMPANY_TYPE);
  const where: Prisma.CompanyWhereInput = {
    ...(t ? { type: t } : {}),
    ...(status ? { status } : statuses ? { status: { in: statuses } } : {}),
    ...(risk ? { riskLevel: risk } : {}),
    ...(lp.q ? { OR: [{ name: ilike(lp.q) }, { taxNumber: { contains: lp.q } }, { city: ilike(lp.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.company.findMany({ where, orderBy: lp.orderBy, skip: lp.skip, take: lp.take, include: { _count: { select: { users: true, documents: true, products: true } }, subscriptions: { where: { status: { in: ["ACTIVE", "PENDING_PAYMENT"] } }, include: { package: true }, take: 1, orderBy: { createdAt: "desc" } } } }),
    db.company.count({ where }),
  ]);
  return (
    <>
      <PageHeader title={title} description={description} />
      <ListToolbar
        placeholder="Firma adı, vergi no veya il…"
        filters={[
          ...(!type ? [{ name: "tur", label: "Tür", options: options(COMPANY_TYPE) }] : []),
          { name: "durum", label: "Durum", options: options(COMPANY_STATUS).filter((o) => !statuses || statuses.includes(o.value as CompanyStatus)) },
          { name: "risk", label: "Risk", options: options(RISK_LEVEL) },
        ]}
      />
      <Table sp={sp} cols={[{ label: "Firma", sort: "ad" }, { label: "Tür" }, { label: "Vergi no" }, { label: "Paket" }, { label: type === "SUPPLIER" ? "Ürün" : "Belge" }, { label: "Durum" }, { label: "Risk" }, { label: "Kayıt", sort: "tarih" }]} empty={<EmptyState title="Kayıt bulunamadı" />}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td><Link className="link" href={`/admin/firmalar/${c.id}`}>{c.name}</Link> {c.isDemo && <DemoBadge />}<p className="text-xs text-slate-500">{c.city} · {c._count.users} kullanıcı</p></td>
            <td><StatusBadge map={COMPANY_TYPE} value={c.type} /></td>
            <td className="font-mono text-xs">{c.taxNumber}</td>
            <td className="text-xs">{c.subscriptions[0]?.package.name ?? "—"}</td>
            <td>{type === "SUPPLIER" ? c._count.products : c._count.documents}</td>
            <td><StatusBadge map={COMPANY_STATUS} value={c.status} /></td>
            <td><StatusBadge map={RISK_LEVEL} value={c.riskLevel} /></td>
            <td className="whitespace-nowrap">{formatDate(c.createdAt)}</td>
          </tr>
        ))}
      </Table>
      <Pagination total={total} page={lp.page} pageSize={lp.take} sp={sp} />
    </>
  );
}
