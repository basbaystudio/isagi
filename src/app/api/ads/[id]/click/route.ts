import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { recordAdClick } from "@/lib/ads";
import { withBase } from "@/lib/paths";

// Reklam tıklamasını kaydeder ve hedef sayfaya yönlendirir.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ad = await db.adCampaign.findUnique({ where: { id }, select: { id: true, status: true, productId: true, supplierId: true } });
  if (!ad) return NextResponse.redirect(new URL(withBase("/firma/urunler"), req.url));
  if (ad.status === "ACTIVE") await recordAdClick(ad.id);
  const target = ad.productId ? `/firma/urunler/${ad.productId}` : `/firma/tedarikciler/${ad.supplierId}`;
  return NextResponse.redirect(new URL(withBase(target), req.url));
}
