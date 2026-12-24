import { randomInt } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { digest } from '../lib/credentials.mjs';

const db = new PrismaClient();
const guestCodesFile = new URL('../Коды гостевых заказов.local.txt', import.meta.url);

try {
  const accounts = await db.user.findMany({
    where: { phone: null, bookings: { some: { phone: { not: '' } } } },
    include: { bookings: { orderBy: { createdAt: 'desc' }, take: 1, select: { phone: true } } },
  });
  const bookings = await db.booking.findMany({
    where: { pickupCode: null, lookupHash: null, status: { notIn: ['CANCELLED', 'COLLECTED'] } },
    select: { id: true, userId: true, offer: { select: { title: true } } },
  });
  const guestCodes = [];

  await db.$transaction(async tx => {
    for (const account of accounts) {
      const phone = account.bookings[0]?.phone;
      if (phone) await tx.user.update({ where: { id: account.id }, data: { phone } });
    }
    for (const booking of bookings) {
      const code = String(randomInt(100000, 1000000));
      await tx.booking.update({ where: { id: booking.id }, data: { pickupCode: code, lookupHash: digest(code) } });
      if (!booking.userId) guestCodes.push(`Заказ №${booking.id} · ${booking.offer.title}\nКод: ${code}\n`);
    }
  });

  if (guestCodes.length) await appendFile(guestCodesFile, guestCodes.join('\n'), { encoding: 'utf8', mode: 0o600 });
  console.log(`Backfilled phone for ${accounts.length} accounts and pickup codes for ${bookings.length} active orders.`);
} finally {
  await db.$disconnect();
}
