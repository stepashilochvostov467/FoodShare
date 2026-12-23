import { NextResponse } from 'next/server';

export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
  return !origin || origin === 'http://' + req.headers.get('host') || origin === 'https://' + req.headers.get('host');
}

export class InputError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function fail(error: unknown) {
  if (error instanceof InputError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(error instanceof Error ? error.name : 'Request error');
  return NextResponse.json({ error: 'Ошибка сервера. Повторите попытку.' }, { status: 500 });
}

export function field(value: unknown, label: string, max = 160, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new InputError('Проверьте поле «' + label + '»');
  }
  return value.trim();
}

export function integer(value: unknown, min = 1, max = 2147483647) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new InputError('Проверьте числовые поля');
  return number;
}

export async function body(req: Request) {
  if (!sameOrigin(req)) throw new InputError('Запрос отклонён', 403);
  const raw = await req.text();
  if (raw.length > 1500000) throw new InputError('Слишком большой файл', 413);
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw new InputError('Некорректный запрос');
  }
}
