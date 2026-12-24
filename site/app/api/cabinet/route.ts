import { BookingStatus, Prisma } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getSearchedAddress, searchKirovAddress } from '../../../lib/venue-address';
import { getYandexMapsKey, saveYandexMapsKey } from '../../../lib/map-settings';
import { currentUser, userFields } from '../../../lib/auth';
import { availableOffers, offerData, offerDetails } from '../../../lib/offers';
import { digest, verifyPassword } from '../../../lib/credentials.mjs';
import { body, fail, field, integer, InputError } from '../../../lib/request';

const bookingOffer = {
  select: {
    title: true, venue: true, pickup: true, address: true, price: true, oldPrice: true,
    place: { select: { owner: { select: { phone: true } } } },
  },
};
const bookingDetails = { offer: bookingOffer };
const newest = { id: 'desc' } as const;
const transitions: Record<BookingStatus, BookingStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  PAID: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['READY', 'CANCELLED'],
  READY: ['COLLECTED', 'CANCELLED'],
  COLLECTED: [],
  CANCELLED: [],
  EXPIRED: [],
};

function expireBookings(scope: Prisma.BookingWhereInput) {
  return db.booking.updateMany({
    where: {
      ...scope,
      status: { in: ['PENDING', 'PAID', 'CONFIRMED', 'READY'] },
      pickupDeadline: { lte: new Date() },
    },
    data: { status: 'EXPIRED' },
  });
}

async function signedIn() {
  const user = await currentUser();
  if (!user) throw new InputError('Сначала войдите в аккаунт', 401);
  return user;
}

export async function GET() {
  try {
    const user = await signedIn();
    const headers = { 'Cache-Control': 'no-store' };
    const scope = user.role === 'CUSTOMER' ? { userId: user.id }
      : user.role === 'PARTNER' ? { offer: { place: { ownerId: user.id } } }
      : {};
    await expireBookings(scope);
    if (user.role === 'CUSTOMER') {
      const [bookings, favorites] = await Promise.all([
        db.booking.findMany({ where: { userId: user.id }, include: bookingDetails, orderBy: newest }),
        db.favorite.findMany({ where: { userId: user.id, offer: availableOffers() }, include: { offer: { include: offerDetails } } }),
      ]);
      const customerBookings = bookings.map(({ pickupCode, lookupHash: _lookupHash, consentedAt: _consentedAt, ...booking }) => ({
        ...booking,
        pickupCode: booking.status === 'CONFIRMED' || booking.status === 'READY' ? pickupCode : null,
      }));
      return NextResponse.json({ user, bookings: customerBookings, favorites: favorites.map(item => offerData(item.offer)) }, { headers });
    }
    if (user.role === 'PARTNER') {
      const [venue, offers, bookings] = await Promise.all([
        db.venue.findUnique({ where: { ownerId: user.id } }),
        db.offer.findMany({ where: { place: { ownerId: user.id }, status: { not: 'DELETED' } }, orderBy: newest }),
        db.booking.findMany({ where: { offer: { place: { ownerId: user.id } } }, include: bookingDetails, orderBy: newest }),
      ]);
      const partnerBookings = bookings.map(({ pickupCode: _pickupCode, lookupHash: _lookupHash, consentedAt: _consentedAt, ...booking }) => booking);
      return NextResponse.json({ user, venue, offers: offers.map(offerData), bookings: partnerBookings }, { headers });
    }
    const [users, venues, offers, bookings] = await Promise.all([
      db.user.findMany({ select: userFields, orderBy: newest }),
      db.venue.findMany({ include: { owner: { select: userFields } }, orderBy: newest }),
      db.offer.findMany({ where: { status: { not: 'DELETED' } }, orderBy: newest }),
      db.booking.findMany({ include: bookingDetails, orderBy: newest }),
    ]);
    const adminBookings = bookings.map(({ pickupCode: _pickupCode, lookupHash: _lookupHash, consentedAt: _consentedAt, ...booking }) => booking);
    return NextResponse.json({ user, users, venues, offers: offers.map(offerData), bookings: adminBookings, mapKeyConfigured: !!await getYandexMapsKey() }, { headers });
  } catch (error) {
    return fail(error);
  }
}

function pickupDate(value: unknown, label: string) {
  const local = field(value, label);
  const date = new Date(local + ':00+03:00');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) || !Number.isFinite(date.getTime())) throw new InputError('Проверьте «' + label + '»');
  return date;
}

function priceInKopecks(value: unknown, label: string) {
  const input = typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
  const parts = /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(input);
  if (!parts) throw new InputError(`Укажите ${label} в рублях, например 249,90`);
  const amount = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
  if (amount < 100 || amount > 100_000_000) {
    throw new InputError(`Укажите ${label} от 1 до 1 000 000 ₽`);
  }
  return amount;
}

function photoData(value: unknown) {
  if (value === '') return null;
  const match = typeof value === 'string' && value.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new InputError('Выберите фото PNG, JPEG или WebP');
  const bytes = Buffer.from(match[2], 'base64');
  const signatures: Record<string, boolean> = {
    png: bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    jpeg: bytes.subarray(0, 3).toString('hex') === 'ffd8ff',
    webp: bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
  };
  if (bytes.length > 1000000 || !signatures[match[1]]) throw new InputError('Проверьте формат фото и размер до 1 МБ');
  return value as string;
}

export async function POST(req: Request) {
  try {
    const data = await body(req);
    const user = await signedIn();
    if (data.action === 'customerProfile' && user.role === 'CUSTOMER') {
      const name = field(data.name, 'имя');
      const email = field(data.email, 'электронная почта', 150).toLowerCase();
      const phone = field(data.phone, 'телефон', 30, 7);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Проверьте адрес почты');
      if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new InputError('Проверьте номер телефона');
      if (email !== user.email) {
        const account = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { password: true } });
        if (typeof data.currentPassword !== 'string' || data.currentPassword.length > 128 || !verifyPassword(data.currentPassword, account.password)) {
          throw new InputError('Для смены почты введите текущий пароль', 403);
        }
      }
      try {
        await db.user.update({
          where: { id: user.id },
          data: { name, phone, ...(email !== user.email ? { email } : {}) },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new InputError('Этот адрес уже занят', 409);
        }
        throw error;
      }
    } else if (data.action === 'accountPhone' && (user.role === 'CUSTOMER' || user.role === 'PARTNER')) {
      const phone = field(data.phone, 'телефон', 30, 7);
      if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new InputError('Проверьте номер телефона');
      await db.user.update({ where: { id: user.id }, data: { phone } });
    } else if (data.action === 'favorite' && user.role === 'CUSTOMER') {
      const offerId = integer(data.id);
      if (data.enabled === true) {
        if (!await db.offer.findFirst({ where: { ...availableOffers(), id: offerId } })) throw new InputError('Бокс недоступен', 404);
        const key = { userId: user.id, offerId };
        await db.favorite.upsert({ where: { userId_offerId: key }, create: key, update: {} });
      } else {
        await db.favorite.deleteMany({ where: { userId: user.id, offerId } });
      }
    } else if (data.action === 'bookingStatus') {
      if (user.role === 'ADMIN') throw new InputError('Статус заказа меняет партнёр, который его получил', 403);
      const id = integer(data.id);
      const next = data.status as BookingStatus;
      const scope: Prisma.BookingWhereInput = user.role === 'PARTNER' ? { offer: { place: { ownerId: user.id } } }
        : { userId: user.id };
      await expireBookings({ ...scope, id });
      await db.$transaction(async tx => {
        const booking = await tx.booking.findFirst({ where: { ...scope, id } });
        if (!booking) throw new InputError('Заказ не найден', 404);
        if (booking.status === 'EXPIRED') throw new InputError('Время выдачи истекло', 409);
        const canCustomerCancel = booking.status === 'PENDING' || booking.status === 'PAID';
        if (!transitions[booking.status].includes(next) ||
          (user.role === 'CUSTOMER' && (next !== 'CANCELLED' || !canCustomerCancel))) {
          throw new InputError('Такое изменение статуса недоступно', 409);
        }
        if (next === 'COLLECTED' && user.role === 'PARTNER') {
          const pickupCode = field(data.pickupCode, 'код получения', 6, 6);
          const submittedHash = digest(pickupCode);
          if (!booking.lookupHash || !timingSafeEqual(Buffer.from(submittedHash), Buffer.from(booking.lookupHash))) {
            throw new InputError('Код получения не совпадает', 403);
          }
        }
        const updated = await tx.booking.updateMany({
          where: { id, status: booking.status, OR: [{ pickupDeadline: null }, { pickupDeadline: { gt: new Date() } }] },
          data: { status: next },
        });
        if (!updated.count) throw new InputError('Статус уже изменился. Обновите страницу.', 409);
        if (next === 'CANCELLED') await tx.offer.update({ where: { id: booking.offerId }, data: { quantity: { increment: booking.quantity } } });
      });
    } else if (data.action === 'venueSearch' && user.role === 'PARTNER') {
      const query = field(data.query, 'улица и номер дома', 160, 4);
      return NextResponse.json(await searchKirovAddress(query), { headers: { 'Cache-Control': 'no-store' } });
    } else if (data.action === 'venue' && user.role === 'PARTNER') {
      const address = field(data.address, 'адрес');
      const name = field(data.name, 'название');
      const description = field(data.description ?? '', 'описание', 600, 0);
      const selected = data.addressId ? getSearchedAddress(field(data.addressId, 'результат поиска', 20), address) : null;
      await db.$transaction(async tx => {
        const previous = await tx.venue.findUnique({ where: { ownerId: user.id } });
        const point = selected ?? previous;
        if (!point || (!selected && previous?.address !== address) || point.lat == null || point.lon == null) {
          throw new InputError('Найдите адрес и выберите дом из списка');
        }
        const fields = { name, address, description, lat: point.lat, lon: point.lon };
        const venue = await tx.venue.upsert({
          where: { ownerId: user.id },
          create: { ...fields, ownerId: user.id },
          update: {
            ...fields,
            approved: !!previous?.approved && previous.name === name && previous.address === address
              && previous.lat === point.lat && previous.lon === point.lon,
            moderationReason: null,
          },
        });
        await tx.offer.updateMany({ where: { venueId: venue.id }, data: { venue: fields.name, address: fields.address } });
      });
    } else if (data.action === 'offer' && user.role === 'PARTNER') {
      const venue = await db.venue.findUnique({ where: { ownerId: user.id } });
      if (!venue) throw new InputError('Сначала заполните профиль заведения');
      if (!venue.approved) throw new InputError('Публикация доступна после одобрения заведения', 403);
      const copyFromId = !data.id && data.copyFromId ? integer(data.copyFromId) : null;
      const copyTemplate = copyFromId ? await db.offer.findFirst({
        where: { id: copyFromId, venueId: venue.id, status: { not: 'DELETED' } },
        select: { photo: true },
      }) : null;
      if (copyFromId && !copyTemplate) throw new InputError('Исходное предложение не найдено', 404);
      const price = priceInKopecks(data.price, 'цену со скидкой');
      const oldPrice = priceInKopecks(data.oldPrice, 'обычную цену');
      if (oldPrice < price) throw new InputError('Обычная цена не может быть ниже цены со скидкой');
      const pickupStart = pickupDate(data.pickupStart, 'начало выдачи');
      const pickupEnd = pickupDate(data.pickupEnd, 'конец выдачи');
      const expiresAt = pickupDate(data.expiresAt, 'годен до');
      if (pickupStart >= pickupEnd || pickupEnd > expiresAt || pickupEnd <= new Date()) {
        throw new InputError('Выдача должна закончиться в будущем, до истечения срока годности');
      }
      const category = field(data.category, 'категория');
      if (!['Выпечка', 'Готовая еда', 'Продукты'].includes(category)) throw new InputError('Выберите категорию');
      const format = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow' });
      const fields = {
        title: field(data.title, 'название'), category, price, oldPrice,
        description: field(data.description ?? '', 'описание', 600, 0),
        ingredients: field(data.ingredients, 'состав', 600),
        allergens: field(data.allergens, 'аллергены', 600),
        storage: field(data.storage, 'хранение', 600),
        pickupStart, pickupEnd, expiresAt,
        pickup: format.formatRange(pickupStart, pickupEnd),
        ...(data.photo !== undefined ? { photo: photoData(data.photo) } : copyTemplate ? { photo: copyTemplate.photo } : {}),
      };
      if (data.id) {
        const resubmit = data.resubmit === true;
        const result = await db.offer.updateMany({
          where: { id: integer(data.id), venueId: venue.id, status: { in: resubmit ? ['REJECTED'] : ['ACTIVE', 'PAUSED'] } },
          data: { ...fields, ...(resubmit ? { status: 'PENDING_REVIEW', moderationReason: null } : {}) },
        });
        if (!result.count) throw new InputError('Это предложение недоступно для редактирования', 409);
      } else {
        await db.offer.create({
          data: { ...fields, status: 'ACTIVE', quantity: integer(data.quantity, 1, 1000), venue: venue.name, address: venue.address, venueId: venue.id },
        });
      }
    } else if (data.action === 'pause' && user.role === 'PARTNER') {
      const result = await db.offer.updateMany({
        where: { id: integer(data.id), place: { ownerId: user.id }, status: 'ACTIVE' },
        data: { status: 'PAUSED' },
      });
      if (!result.count) throw new InputError('Бокс уже недоступен для паузы', 409);
    } else if (data.action === 'resume' && user.role === 'PARTNER') {
      const now = new Date();
      const result = await db.offer.updateMany({
        where: {
          id: integer(data.id),
          place: { ownerId: user.id, approved: true },
          status: 'PAUSED',
          pickupEnd: { gt: now },
          expiresAt: { gt: now },
        },
        data: { status: 'ACTIVE' },
      });
      if (!result.count) throw new InputError('Проверьте одобрение заведения и сроки выдачи бокса', 409);
    } else if (data.action === 'stock' && user.role === 'PARTNER') {
      const delta = integer(data.delta, -1000, 1000);
      if (!delta) throw new InputError('Укажите изменение количества');
      const result = await db.offer.updateMany({
        where: { id: integer(data.id), place: { ownerId: user.id }, quantity: { gte: Math.max(0, -delta), lte: 1000 - Math.max(0, delta) } },
        data: { quantity: { increment: delta } },
      });
      if (!result.count) throw new InputError('Остаток изменился или находится вне диапазона 0–1000', 409);
    } else if (user.role === 'ADMIN' && data.action === 'yandexMapKey') {
      const key = field(data.key, 'ключ Яндекс Карт', 128, 16);
      if (!/^[A-Za-z0-9_-]+$/.test(key)) throw new InputError('Вставьте только ключ, без ссылки и пробелов');
      await saveYandexMapsKey(key);
    } else if (user.role === 'ADMIN') {
      const id = integer(data.id);
      if (data.action === 'userEnabled') {
        if (id === user.id) throw new InputError('Свой аккаунт заблокировать нельзя');
        const enabled = data.enabled === true;
        await db.$transaction(async tx => {
          await tx.user.update({ where: { id }, data: { enabled } });
          if (!enabled) await tx.session.deleteMany({ where: { userId: id } });
        });
      } else if (data.action === 'venueApproval') {
        const approved = data.enabled === true;
        const reason = approved ? null : field(data.reason, 'причина отказа', 600, 5);
        await db.$transaction(async tx => {
          await tx.venue.update({ where: { id }, data: { approved, moderationReason: reason } });
          if (approved) {
            await tx.offer.updateMany({ where: { venueId: id, status: 'DRAFT' }, data: { status: 'ACTIVE' } });
          }
        });
      } else if (data.action === 'offerApproval') {
        const status = data.enabled === true ? 'ACTIVE' : 'REJECTED';
        const reason = status === 'REJECTED' ? field(data.reason, 'причина снятия', 600, 5) : null;
        const updated = await db.offer.updateMany({
          where: {
            id,
            status: status === 'ACTIVE' ? { in: ['REJECTED', 'PENDING_REVIEW'] } : { not: 'DELETED' },
            ...(status === 'ACTIVE' ? { OR: [{ venueId: null }, { place: { approved: true, owner: { enabled: true } } }] } : {}),
          },
          data: { status, moderationReason: reason },
        });
        if (!updated.count) throw new InputError('Сначала одобрите заведение и проверьте аккаунт партнёра', 409);
      } else if (data.action === 'offerDelete') {
        const deleted = await db.offer.updateMany({
          where: { id, status: { not: 'DELETED' } },
          data: { status: 'DELETED', moderationReason: null },
        });
        if (!deleted.count) throw new InputError('Предложение не найдено', 404);
      } else throw new InputError('Действие недоступно', 403);
    } else {
      throw new InputError('Действие недоступно для вашей роли', 403);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
