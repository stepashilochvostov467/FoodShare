UPDATE "Offer" AS offer
SET "status" = 'ACTIVE'
FROM "Venue" AS venue
WHERE offer."venueId" = venue."id"
  AND venue."approved" = true
  AND offer."status" = 'DRAFT';
