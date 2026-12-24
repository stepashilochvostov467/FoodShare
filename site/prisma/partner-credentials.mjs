import { PrismaClient } from '@prisma/client';
import { unlink, writeFile } from 'node:fs/promises';
import { hashPassword, token } from '../lib/credentials.mjs';

const db = new PrismaClient();
const credentialsFile = new URL('../Доступ партнёров.local.txt', import.meta.url);

try {
  const users = await db.user.findMany({
    where: { role: 'PARTNER', email: { startsWith: 'partner-' } },
    orderBy: { email: 'asc' },
    select: { id: true, email: true, name: true },
  });
  if (users.length !== 5) {
    throw new Error(`Expected five showcase partners, found ${users.length}.`);
  }

  const credentials = users.map(user => ({ ...user, password: token() }));
  const contents = credentials.map(({ name, email, password }) =>
    `${name}\nПочта: ${email}\nПароль: ${password}\n`,
  ).join('\n');

  await writeFile(credentialsFile, contents, { flag: 'wx', mode: 0o600 });
  try {
    await db.$transaction(credentials.map(({ id, password }) =>
      db.user.update({ where: { id }, data: { password: hashPassword(password) } }),
    ));
  } catch (error) {
    await unlink(credentialsFile);
    throw error;
  }

  console.log(`Reset passwords for ${credentials.length} showcase partners.`);
} finally {
  await db.$disconnect();
}
