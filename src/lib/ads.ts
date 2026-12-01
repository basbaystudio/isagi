import "server-only";
import type { AdSlotType } from "@prisma/client";
import { db } from "./db";
import { productCardInclude } from "./catalog";

const DAY = 864e5;
const dayStart = (d: Date) => {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
};

/** Doluluğa sayılan reklam durumları. */
export const OCCUPYING = ["APPROVED", "ACTIVE", "PAUSED"] as const;

/**
 * Bir reklam alanının belirtilen gün aralığındaki doluluğu.
 * Her gün için: kullanılan kapasite, kapasite, admin tarafından kapatılmış mı.
 */
export async function slotAvailability(slotId: string, from: Date, days: number, excludeCampaignId?: string) {
  const slot = await db.adSlot.findUniqueOrThrow({ where: { id: slotId } });
  const start = dayStart(from);
  const end = new Date(start.getTime() + days * DAY);
  const [camps, blocks] = await Promise.all([
    db.adCampaign.findMany({
      where: { slotId, status: { in: [...OCCUPYING] }, startDate: { lt: end }, endDate: { gte: start }, ...(excludeCampaignId ? { id: { not: excludeCampaignId } } : {}) },
      select: { startDate: true, endDate: true },
    }),
    db.adSlotBlock.findMany({ where: { slotId, startDate: { lt: end }, endDate: { gte: start } } }),
  ]);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY);
    const used = camps.filter((c) => dayStart(c.startDate) <= d && dayStart(c.endDate) >= d).length;
    const blocked = blocks.some((b) => dayStart(b.startDate) <= d && dayStart(b.endDate) >= d);
    return { date: d, used, capacity: slot.capacity, blocked, available: !blocked && used < slot.capacity };
  });
}

export async function isRangeAvailable(slotId: string, startDate: Date, endDate: Date, excludeCampaignId?: string) {
  const days = Math.round((dayStart(endDate).getTime() - dayStart(startDate).getTime()) / DAY) + 1;
  const av = await slotAvailability(slotId, startDate, days, excludeCampaignId);
  return av.every((d) => d.available);
}

export const daysBetween = (a: Date, b: Date) => Math.round((dayStart(b).getTime() - dayStart(a).getTime()) / DAY) + 1;

/** Kategori sayfasında gösterilecek aktif reklamlar (alt kategoriler üst kategorinin alanlarını kullanır). */
export async function activeAdsForCategory(mainCategoryId: string, types?: AdSlotType[]) {
  return db.adCampaign.findMany({
    where: { status: "ACTIVE", slot: { categoryId: mainCategoryId, isActive: true, ...(types ? { type: { in: types } } : {}) } },
    include: {
      slot: true,
      supplier: { select: { id: true, name: true, description: true, city: true, rating: true, ratingCount: true, status: true, logoFileId: true, isDemo: true, isPremium: true } },
      product: { include: productCardInclude },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function recordImpressions(ids: string[]) {
  if (!ids.length) return;
  const date = dayStart(new Date());
  await db.adCampaign.updateMany({ where: { id: { in: ids } }, data: { impressions: { increment: 1 } } });
  for (const campaignId of ids) {
    await db.adDailyStat.upsert({
      where: { campaignId_date: { campaignId, date } },
      create: { campaignId, date, impressions: 1 },
      update: { impressions: { increment: 1 } },
    });
  }
}

export async function recordAdClick(campaignId: string) {
  const date = dayStart(new Date());
  await db.adCampaign.update({ where: { id: campaignId }, data: { clicks: { increment: 1 } } });
  await db.adDailyStat.upsert({
    where: { campaignId_date: { campaignId, date } },
    create: { campaignId, date, clicks: 1 },
    update: { clicks: { increment: 1 } },
  });
}

/** Her ana kategori için yayındaki üst banner reklamı (kategori id → reklam). */
export async function topBannersByCategory() {
  const ads = await db.adCampaign.findMany({
    where: { status: "ACTIVE", slot: { type: "CATEGORY_TOP_BANNER", isActive: true } },
    include: { slot: { select: { categoryId: true } }, supplier: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const map = new Map<string, (typeof ads)[number]>();
  for (const a of ads) if (!map.has(a.slot.categoryId)) map.set(a.slot.categoryId, a);
  return map;
}
