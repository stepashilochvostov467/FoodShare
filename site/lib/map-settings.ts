import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const keyFile = join(process.cwd(), 'yandex-map-key.local.txt');

export async function getYandexMapsKey() {
  try {
    const key = (await readFile(keyFile, 'utf8')).trim();
    if (key) return key;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return process.env.YANDEX_MAPS_KEY?.trim() || process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY?.trim();
}

export async function saveYandexMapsKey(key: string) {
  const tempFile = keyFile + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tempFile, key + '\n', { flag: 'wx', mode: 0o600 });
    await rename(tempFile, keyFile);
  } finally {
    await rm(tempFile, { force: true });
  }
}
