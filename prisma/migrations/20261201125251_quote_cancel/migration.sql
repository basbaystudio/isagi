-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelledBy" TEXT;

-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "buyerCancelReason" TEXT,
ADD COLUMN     "buyerCancelledAt" TIMESTAMP(3);
