import { cookies } from 'next/headers';
import { db } from './db';
import { digest, token } from './credentials.mjs';

export const sessionCookie = 'foodshare_session';
export const userFields = { id: true, email: true, name: true, phone: true, role: true, enabled: true } as const;

export async function currentUser() {
  const cookie = (await cookies()).get(sessionCookie)?.value;
  if (!cookie) return null;
  const session = await db.session.findUnique({
    where: { id: digest(cookie) },
    include: { user: { select: userFields } },
  });
  return session?.user.enabled && session.expires > new Date() ? session.user : null;
}

export async function openSession(userId: number) {
  const jar = await cookies();
  const previous = jar.get(sessionCookie)?.value;
  if (previous) await db.session.deleteMany({ where: { id: digest(previous) } });
  const value = token();
  const expires = new Date(Date.now() + 7 * 86400000);
  await db.session.create({ data: { id: digest(value), userId, expires } });
  jar.set(sessionCookie, value, { httpOnly: true, sameSite: 'lax', secure: process.env.FOODSHARE_HTTPS === '1', path: '/', expires });
}

export async function closeSession() {
  const jar = await cookies();
  const value = jar.get(sessionCookie)?.value;
  if (value) await db.session.deleteMany({ where: { id: digest(value) } });
  jar.delete(sessionCookie);
}
