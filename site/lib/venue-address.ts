import { InputError } from './request';

type NominatimResult = {
  place_id: number;
  lat: string;
  lon: string;
  address?: { city?: string; town?: string; road?: string; pedestrian?: string; house_number?: string };
};
type AddressChoice = { id: string; label: string; lat: number; lon: number };
type SearchEntry = { expires: number; choices: AddressChoice[] };

const cache = new Map<string, SearchEntry>();
const cacheDuration = 30 * 60 * 1000;
let nextSearch = 0;

export async function searchKirovAddress(input: string) {
  const query = input.trim().replace(/\s+/g, ' ');
  const cacheKey = query.toLowerCase();
  const now = Date.now();
  const previous = cache.get(cacheKey);
  if (previous && previous.expires > now) return previous.choices;
  if (now < nextSearch) throw new InputError('Подождите секунду и повторите поиск', 429);
  nextSearch = now + 1100;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  const hasCity = /(^|[\s,])киров([\s,]|$)/i.test(query);
  url.search = new URLSearchParams({
    q: hasCity ? query : 'Киров, ' + query,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'ru',
    viewbox: '49.46,58.73,49.87,58.48',
    bounded: '1',
    limit: '10',
    'accept-language': 'ru',
  }).toString();

  let rows: NominatimResult[];
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'FoodShare-Local/1.0 (manual partner address lookup)' },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!response.ok) throw Error();
    rows = await response.json();
    if (!Array.isArray(rows)) throw Error();
  } catch {
    throw new InputError('Поиск адресов временно недоступен. Попробуйте ещё раз.', 502);
  }
  const unique = new Map<string, AddressChoice>();
  for (const row of rows) {
    const address = row.address;
    const place = address?.city ?? address?.town;
    const street = address?.road ?? address?.pedestrian;
    const lat = Number(row.lat);
    const lon = Number(row.lon);
    if (place !== 'Киров' || !street || !address?.house_number ||
      !Number.isSafeInteger(row.place_id) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const label = 'Киров, ' + street + ', ' + address.house_number;
    if (label.length <= 160 && !unique.has(label)) {
      unique.set(label, { id: String(row.place_id), label, lat, lon });
    }
  }
  const choices = [...unique.values()].slice(0, 6);
  for (const [key, entry] of cache) if (entry.expires <= now) cache.delete(key);
  if (cache.size >= 100) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(cacheKey, { expires: now + cacheDuration, choices });
  return choices;
}

export function getSearchedAddress(id: string, label: string) {
  const now = Date.now();
  for (const entry of cache.values()) {
    if (entry.expires <= now) continue;
    const match = entry.choices.find(choice => choice.id === id && choice.label === label);
    if (match) return match;
  }
  throw new InputError('Снова найдите адрес и выберите его из списка');
}
