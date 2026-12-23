import { PrismaClient } from '@prisma/client';
import { writeFile, unlink } from 'node:fs/promises';
import { hashPassword, token } from '../lib/credentials.mjs';

const db = new PrismaClient();
const email = 'admin@foodshare.local';
const credentials = new URL('../Доступ администратора.local.txt', import.meta.url);

try {
  if (await db.user.findUnique({ where: { email } })) {
    console.log('Аккаунт администратора уже создан.');
  } else {
    const password = token();
    await writeFile(credentials, 'Почта: ' + email + '\nПароль: ' + password + '\n', { flag: 'wx', mode: 0o600 });
    try {
      await db.user.create({ data: { email, password: hashPassword(password), name: 'Администратор FoodShare', role: 'ADMIN' } });
    } catch (error) {
      await unlink(credentials);
      throw error;
    }
    console.log('Аккаунт администратора создан. Данные для входа сохранены локально.');
  }
} finally {
  await db.$disconnect();
}
