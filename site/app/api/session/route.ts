import { Prisma, Role } from '@prisma/client';
import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { currentUser, openSession, closeSession, userFields } from '../../../lib/auth';
import { hashPassword, verifyPassword } from '../../../lib/credentials.mjs';
import { body, fail, field, InputError } from '../../../lib/request';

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
      const user = await db.user.create({ data: { email, name, role, password: hashPassword(password) }, select: userFields });
      await openSession(user.id);
      return NextResponse.json(user, { status: 201 });
    }
    if (data.action !== 'login') throw new InputError('Действие не поддерживается');
    const user = await db.user.findUnique({ where: { email } });
    const correct = verifyPassword(password, user?.password ?? dummyHash);
    if (!correct || !user?.enabled) throw new InputError('Проверьте почту и пароль', 401);
    await openSession(user.id);
    return NextResponse.json({ id: user.id, name: user.name, role: user.role, email: user.email });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return fail(new InputError('Этот адрес уже занят', 409));
    return fail(error);
  }
}


