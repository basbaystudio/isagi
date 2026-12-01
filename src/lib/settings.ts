import "server-only";
import { db } from "./db";

export type PlatformSettings = {
  platformName: string;
  supportEmail: string;
  supportPhone: string;
  rfqExpiryDays: number;
  registrationOpen: boolean;
  announcement?: string;
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  platformName: "ISAGI",
  supportEmail: "destek@isagi.com.tr",
  supportPhone: "0850 000 00 00",
  rfqExpiryDays: 14,
  registrationOpen: true,
  announcement: "",
};

export async function getSettings(): Promise<PlatformSettings> {
  const row = await db.systemSetting.findUnique({ where: { key: "platform" } });
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<PlatformSettings>) ?? {}) };
}
