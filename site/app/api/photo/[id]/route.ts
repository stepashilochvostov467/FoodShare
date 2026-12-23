import { db } from '../../../../lib/db';
import { currentUser } from '../../../../lib/auth';
import { availableOffers } from '../../../../lib/offers';

export async function GET(_req: Request, { params }: { params: Promise<{id: string}> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return new Response(null, { status: 404 });
  const user = await currentUser();
  const offer = await db.offer.findFirst({
    where: { id, OR: [availableOffers(), ...(user?.role === 'ADMIN' ? [{}] : user?.role === 'PARTNER' ? [{ place: { ownerId: user.id } }] : [])] },
    select: { photo: true },
  });
  const match = offer?.photo?.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(match[2], 'base64')), {
    headers: { 'Content-Type': match[1], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' },
  });
}
