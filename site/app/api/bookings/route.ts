import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { currentUser } from '../../../lib/auth';
import { digest } from '../../../lib/credentials.mjs';
import { availableOffers } from '../../../lib/offers';
import { body, fail, field, integer, InputError } from '../../../lib/request';

class StockConflict extends Error {
  constructor(public offerId: number, public available: number, title?: string) {
    super(title ? `«${title}» — доступно ${available} шт.` : 'Одна из позиций больше недоступна');
  }
}

function validPhone(value: unknown) {
  const phone = field(value, 'телефон', 30, 7);
  if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new InputError('Проверьте номер телефона');
  return phone;
}

export async function POST(req: Request) {
  try {
    const data = await body(req);
    if (data.action != null) throw new InputError('Действие недоступно');
    if (data.consent !== true) throw new InputError('Подтвердите согласие на обработку персональных данных');

    const user = await currentUser();
    if (!user) throw new InputError('Для оформления заказа войдите или создайте аккаунт покупателя', 401);
    if (user.role !== 'CUSTOMER') throw new InputError('Для покупки войдите как покупатель', 403);
    const customer = user.name;
    const phone = user?.phone || validPhone(data.phone);
    const rawItems = Array.isArray(data.items) ? data.items : [{ offerId: data.offerId, quantity: 1 }];
    if (!rawItems.length || rawItems.length > 30) throw new InputError('В корзине должно быть от 1 до 30 позиций');
    const items = rawItems.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new InputError('Проверьте корзину');
      return { offerId: integer(item.offerId), quantity: integer(item.quantity ?? 1, 1, 1000) };
    });
    if (new Set(items.map(item => item.offerId)).size !== items.length) throw new InputError('Удалите повторяющиеся позиции из корзины');

    const orders = await db.$transaction(async tx => {
      if (user && !user.phone) await tx.user.update({ where: { id: user.id }, data: { phone } });
      const created = [];
      for (const item of [...items].sort((a, b) => a.offerId - b.offerId)) {
        const updated = await tx.offer.updateMany({
          where: { ...availableOffers(), id: item.offerId, quantity: { gte: item.quantity } },
          data: { quantity: { decrement: item.quantity } },
        });
        if (!updated.count) {
          const current = await tx.offer.findFirst({
            where: { ...availableOffers(), id: item.offerId },
            select: { quantity: true, title: true },
          });
          throw new StockConflict(item.offerId, current?.quantity ?? 0, current?.title);
        }
        const offer = await tx.offer.findUniqueOrThrow({
          where: { id: item.offerId },
          include: { place: { select: { name: true, address: true, owner: { select: { phone: true } } } } },
        });
        const venue = offer.place?.name ?? offer.venue;
        const address = offer.place?.address ?? offer.address;
        const deadline = offer.pickupEnd && offer.expiresAt
          ? new Date(Math.min(+offer.pickupEnd, +offer.expiresAt))
          : offer.pickupEnd ?? offer.expiresAt;
        const code = String(randomInt(100000, 1000000));
        const booking = await tx.booking.create({
          data: {
            offerId: offer.id,
            userId: user?.id,
            customer,
            phone,
            quantity: item.quantity,
            status: 'PAID',
            pickupCode: code,
            lookupHash: digest(code),
            consentedAt: new Date(),
            price: offer.price,
            oldPrice: offer.oldPrice,
            pickupVenue: venue,
            pickupAddress: address,
            pickupWindow: offer.pickup,
            pickupDeadline: deadline,
          },
        });
        created.push({
          id: booking.id,
          title: offer.title,
          venue,
          address,
          pickup: offer.pickup,
          contactPhone: offer.place?.owner.phone ?? null,
          quantity: item.quantity,
          price: offer.price * item.quantity,
        });
      }
      return created;
    });
    return NextResponse.json({ orders }, { status: 201 });
  } catch (error) {
    if (error instanceof StockConflict) {
      return NextResponse.json({ error: error.message, offerId: error.offerId, available: error.available }, { status: 409 });
    }
    return fail(error);
  }
}
