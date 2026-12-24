import { Prisma, Role } from '@prisma/client';
import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { currentUser, openSession, closeSession, userFields } from '../../../lib/auth';
import { hashPassword, verifyPassword } from '../../../lib/credentials.mjs';
import { body, fail, field, InputError } from '../../../lib/request';
import { newPassword } from '../../../lib/password';

function validPhone(value: unknown, required: boolean) {
  if ((value == null || value === '') && !required) return null;
  const phone = field(value, 'телефон', 30, 7);
  if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new InputError('Проверьте номер телефона');
  return phone;
}

const dummyHash = hashPassword('FoodShare dummy value');

export async function GET() {
  return NextResponse.json(await currentUser(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  try {
    const data = await body(req);
    if (data.action === 'logout') {
      await closeSession();
      return NextResponse.json({ ok: true });
    }
    if (data.action === 'changePassword') {
      const user = await currentUser();
      if (!user || user.role === 'ADMIN') throw new InputError('Войдите как покупатель или партнёр', 403);
      const password = newPassword(data.password, data.confirmation);
      const account = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { password: true } });
      if (typeof data.currentPassword !== 'string' || data.currentPassword.length > 128 || !verifyPassword(data.currentPassword, account.password)) {
        throw new InputError('Текущий пароль указан неверно', 403);
      }
      if (password === data.currentPassword) throw new InputError('Выберите пароль, отличный от текущего');
      const passwordHash = hashPassword(password);
      await db.$transaction(async tx => {
        const updated = await tx.user.updateMany({
          where: { id: user.id, enabled: true, password: account.password },
          data: { password: passwordHash },
        });
        if (!updated.count) throw new InputError('Пароль уже изменился. Войдите заново.', 409);
        await tx.passwordReset.deleteMany({ where: { userId: user.id } });
        await tx.session.deleteMany({ where: { userId: user.id } });
      });
      await openSession(user.id);
      return NextResponse.json({ ok: true });
    }
    const email = field(data.email, 'электронная почта', 150).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Проверьте адрес почты');
    const password = data.password;
    if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
      throw new InputError('Пароль должен содержать от 10 до 128 символов');
    }
    if (data.action === 'register') {
      const role = field(data.role, 'роль') as Role;
      if (!Object.values(Role).includes(role)) throw new InputError('Неверная роль');
      if (role === 'ADMIN') throw new InputError('Регистрация администратора закрыта', 403);
      const name = field(data.name, 'имя');
      if (data.consent !== true) throw new InputError('Подтвердите согласие на обработку персональных данных');
      const phone = validPhone(data.phone, true);
      const user = await db.user.create({
        data: { email, name, role, phone, consentedAt: new Date(), password: hashPassword(password) },
        select: userFields,
      });
      await openSession(user.id);
      return NextResponse.json(user, { status: 201 });
    }
    if (data.action !== 'login') throw new InputError('Действие не поддерживается');
    const user = await db.user.findUnique({ where: { email } });
    const correct = verifyPassword(password, user?.password ?? dummyHash);
    if (!correct || !user?.enabled) throw new InputError('Проверьте почту и пароль', 401);
    await openSession(user.id);
    return NextResponse.json({ id: user.id, name: user.name, role: user.role, email: user.email, phone: user.phone });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return fail(new InputError('Этот адрес уже занят', 409));
    return fail(error);
  }
}


