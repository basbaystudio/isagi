-- İhale yönü değişti: ihaleyi toptancı (satıcı) açar, alıcı firmalar teklif verir.
-- Eski yöndeki (alıcının açtığı) ihale kayıtları yeni anlamla uyumsuz olduğu için temizlenir.
UPDATE "Order" SET "tenderBidId" = NULL WHERE "tenderBidId" IS NOT NULL;
UPDATE "Tender" SET "awardedBidId" = NULL;
DELETE FROM "TenderBid";
DELETE FROM "TenderAttachment";
DELETE FROM "Tender";

ALTER TABLE "Tender" RENAME COLUMN "buyerId" TO "ownerId";
ALTER TABLE "Tender" RENAME CONSTRAINT "Tender_buyerId_fkey" TO "Tender_ownerId_fkey";
ALTER TABLE "Tender" ADD COLUMN "startPrice" DECIMAL(14,2);

ALTER TABLE "TenderBid" RENAME COLUMN "supplierId" TO "bidderId";
ALTER TABLE "TenderBid" RENAME CONSTRAINT "TenderBid_supplierId_fkey" TO "TenderBid_bidderId_fkey";
ALTER INDEX "TenderBid_tenderId_supplierId_key" RENAME TO "TenderBid_tenderId_bidderId_key";
ALTER TABLE "TenderBid" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TenderBid" ALTER COLUMN "quantity" DROP DEFAULT;
ALTER TABLE "TenderBid" ALTER COLUMN "leadTimeDays" DROP NOT NULL;
ALTER TABLE "TenderBid" ALTER COLUMN "productSpecs" DROP NOT NULL;
