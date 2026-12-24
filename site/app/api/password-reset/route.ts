import nodemailer from 'nodemailer';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cookies } from 'next/headers';
import { after, NextResponse } from 'next/server';
import { sessionCookie } from '../../../lib/auth';
import { digest, hashPassword, token } from '../../../lib/credentials.mjs';
import { db } from '../../../lib/db';
import { newPassword } from '../../../lib/password';
import { body, fail, field, InputError } from '../../../lib/request';

async function requestReset(email: string) {
  const { FOODSHARE_URL, SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  const localOutbox = process.env.FOODSHARE_RESET_MODE === 'local';
  const port = Number(process.env.SMTP_PORT || '587');
  if (!FOODSHARE_URL || (!localOutbox && (!SMTP_HOST || !SMTP_FROM || !!SMTP_USER !== !!SMTP_PASSWORD))) {
    throw new InputError('Отправка писем пока не настроена', 503);
  }
  const link = new URL('/reset-password', FOODSHARE_URL);
  const user = await db.user.findFirst({
    where: { email, enabled: true, role: { in: ['CUSTOMER', 'PARTNER'] } },
    select: { id: true },
  });
  if (!user) return;

  const value = token();
  const now = new Date();
  const reset = {
    id: digest(value), userId: user.id, email,
    expiresAt: new Date(now.getTime() + 15 * 60_000),
    requestedAt: now,
  };
  const created = await db.passwordReset.createMany({ data: reset, skipDuplicates: true });
  if (!created.count) {
    const updated = await db.passwordReset.updateMany({
      where: { userId: user.id, requestedAt: { lte: new Date(now.getTime() - 60_000) } },
      data: { id: reset.id, email, expiresAt: reset.expiresAt, requestedAt: now },
    });
    if (!updated.count) return;
  }

  link.hash = value;
  const text = 'Откройте ссылку, чтобы задать новый пароль FoodShare. Ссылка действует 15 минут и сработает один раз.\n\n' +
    link.toString() + '\n\nЕсли вы не запрашивали восстановление, просто проигнорируйте это письмо.';
  if (localOutbox) {
    await writeFile(join(process.cwd(), 'password-reset-mail.local.txt'), `Кому: ${email}\n\n${text}\n`, { encoding: 'utf8', mode: 0o600 });
    return;
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    ...(SMTP_USER && SMTP_PASSWORD ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } } : {}),
    connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 10_000,
  });
  after(async () => {
    try {
      await transport.sendMail({
        from: SMTP_FROM, to: email, subject: 'Восстановление пароля FoodShare',
        text,
      });
    } catch {
      console.error('FoodShare: ошибка отправки письма для восстановления пароля');
    }
  });
}

async function completeReset(value: unknown, password: string) {
  const invalid = () => new InputError('Ссылка недействительна или устарела. Запросите новую.', 400);
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(value)) throw invalid();
  const id = digest(value);
  const reset = await db.passwordReset.findUnique({ where: { id }, include: { user: true } });
  if (!reset || reset.expiresAt <= new Date() || !reset.user.enabled || reset.user.email !== reset.email) throw invalid();
  const passwordHash = hashPassword(password);
  await db.$transaction(async tx => {
    const changed = await tx.user.updateMany({
      where: { id: reset.userId, email: reset.email, password: reset.user.password, enabled: true },
      data: { password: passwordHash },
    });
    if (!changed.count) throw invalid();
    const used = await tx.passwordReset.deleteMany({ where: { id, expiresAt: { gt: new Date() } } });
    if (!used.count) throw invalid();
    await tx.session.deleteMany({ where: { userId: reset.userId } });
  });
  (await cookies()).delete(sessionCookie);
}

export async function POST(req: Request) {
  try {
    const data = await body(req);
    if (data.action === 'request') {
      const email = field(data.email, 'электронная почта', 150).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Проверьте адрес почты');
      await requestReset(email);
    } else if (data.action === 'reset') {
      await completeReset(data.token, newPassword(data.password, data.confirmation));
    } else {
      throw new InputError('Действие не поддерживается');
    }
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return fail(error);
  }
}
