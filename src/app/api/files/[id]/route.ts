import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { readStored } from "@/lib/storage";
import { hasAdminPermission, isAdminRole } from "@/lib/permissions";

// Dosyalar yalnızca bu uç nokta üzerinden, görünürlük kurallarına göre sunulur.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const file = await db.storedFile.findUnique({ where: { id } });
  if (!file) return new NextResponse("Bulunamadı", { status: 404 });

  if (file.visibility !== "PUBLIC") {
    const u = await getCurrentUser();
    if (!u) return new NextResponse("Yetkisiz", { status: 401 });
    if (file.visibility === "PRIVATE") {
      const ownCompany = !!u.companyId && u.companyId === file.ownerCompanyId;
      const admin = isAdminRole(u.role) && hasAdminPermission(u, "companies.view");
      if (!ownCompany && !admin) return new NextResponse("Erişim engellendi", { status: 403 });
    }
  }

  let buf: Buffer;
  try {
    buf = await readStored(file.storageKey);
  } catch {
    return new NextResponse("Dosya bulunamadı", { status: 404 });
  }
  const inline = file.mimeType.startsWith("image/") || file.mimeType === "application/pdf";
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(buf.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": file.visibility === "PUBLIC" ? "public, max-age=3600" : "private, no-store",
    },
  });
}
