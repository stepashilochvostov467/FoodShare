import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { currentUser } from '../../../lib/auth';
import { availableOffers } from '../../../lib/offers';
import { body, fail, field, integer, InputError } from '../../../lib/request';

export async function POST(req: Request) {
  try {
    const data = await body(req);
    if (data.action != null) throw new InputError('Действие недоступно');
    const user = await currentUser();
    if (user && user.role !== 'CUSTOMER') throw new InputError('Для брони войдите как покупатель или выйдите из кабинета', 403);
    const id = integer(data.offerId);
    const customer = user?.name ?? field(data.customer, 'имя', 100, 2);
    const phone = field(data.phone, 'телефон', 30);
    if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new InputError('Проверьте номер телефона');
    const booking = await db.$transaction(async tx => {
      const updated = await tx.offer.updateMany({
        where: { ...availableOffers(), id, quantity: { gt: 0 } },
        data: { quantity: { decrement: 1 } },
      });
      if (!updated.count) throw new InputError('Бокс уже недоступен', 409);
      const offer = await tx.offer.findUniqueOrThrow({ where: { id } });
      return tx.booking.create({
        data: { offerId: id, customer, phone, userId: user?.id, price: offer.price, oldPrice: offer.oldPrice },
      });
    });
    return NextResponse.json({ id: booking.id }, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}

