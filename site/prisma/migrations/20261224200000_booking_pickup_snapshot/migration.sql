ALTER TYPE "BookingStatus" ADD VALUE 'EXPIRED';

ALTER TABLE "Booking"
    ADD COLUMN "pickupVenue" TEXT,
    ADD COLUMN "pickupAddress" TEXT,
    ADD COLUMN "pickupWindow" TEXT,
    ADD COLUMN "pickupDeadline" TIMESTAMP(3);

UPDATE "Booking" AS booking
SET "pickupVenue" = COALESCE(venue."name", offer."venue"),
    "pickupAddress" = COALESCE(venue."address", offer."address"),
    "pickupWindow" = offer."pickup",
    "pickupDeadline" = LEAST(offer."pickupEnd", offer."expiresAt")
FROM "Offer" AS offer LEFT JOIN "Venue" AS venue ON venue."id" = offer."venueId"
WHERE booking."offerId" = offer."id";

CREATE INDEX "Booking_status_pickupDeadline_idx" ON "Booking"("status", "pickupDeadline");
