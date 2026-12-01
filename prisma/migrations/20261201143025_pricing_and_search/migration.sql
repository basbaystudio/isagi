-- AlterEnum
ALTER TYPE "SubscriptionStatus" ADD VALUE 'TRIALING';

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'TRANSACTION_FEE';

-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "orderCreateFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "quoteFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "rfqCreateFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "tenderBidFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "tenderCreateFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "tier" TEXT NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "trialDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "yearlyFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ALTER COLUMN "setupFee" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
ADD COLUMN     "periodFeeAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "trialEndsAt" TIMESTAMP(3);

-- ───── Bulanık (yazım hatasına dayanıklı) arama ─────
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Türkçe karakterleri sadeleştirip küçük harfe çevirir (ç→c, ğ→g, ı/İ→i, ö→o, ş→s, ü→u).
CREATE OR REPLACE FUNCTION normalize_tr(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(translate(coalesce(t, ''), 'ÇĞİIÖŞÜÂÎÛçğıöşüâîû', 'CGIIOSUAIUcgiosuaiu'))
$$;

CREATE INDEX IF NOT EXISTS product_name_trgm ON "Product" USING gin (normalize_tr(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS company_name_trgm ON "Company" USING gin (normalize_tr(name) gin_trgm_ops);
