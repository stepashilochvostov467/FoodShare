import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { availableOffers, offerData, offerDetails } from '../../../lib/offers';
import { fail } from '../../../lib/request';

export async function GET() {
  try {
    const offers = await db.offer.findMany({
      where: availableOffers(), include: offerDetails, orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(offers.map(offerData), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return fail(error);
  }
}
