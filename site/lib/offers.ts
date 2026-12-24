import type { Prisma } from '@prisma/client';

export function availableOffers(): Prisma.OfferWhereInput {
  const now = new Date();
  return {
    status: 'ACTIVE',
    AND: [
      { OR: [{ venueId: null }, { place: { approved: true, owner: { enabled: true } } }] },
      { OR: [{ pickupEnd: null }, { pickupEnd: { gt: now } }] },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    ],
  };
}

export const offerDetails = {
  place: { select: { name: true, address: true, lat: true, lon: true, owner: { select: { phone: true } } } },
} as const;

export function offerData<T extends { id: number; photo: string | null }>(offer: T) {
  return { ...offer, photo: offer.photo ? '/api/photo/' + offer.id : null };
}
