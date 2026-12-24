-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "consentedAt" TIMESTAMP(3),
ADD COLUMN     "pickupCode" TEXT,
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "moderationReason" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "consentedAt" TIMESTAMP(3),
ADD COLUMN     "phone" TEXT;

-- AlterTable
ALTER TABLE "Venue" ADD COLUMN     "moderationReason" TEXT;
