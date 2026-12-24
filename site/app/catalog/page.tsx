import Storefront from '../storefront';
import { getYandexMapsKey } from '../../lib/map-settings';
import { db } from '../../lib/db';

export const metadata = { title: 'Каталог — FoodShare' };
export const dynamic = 'force-dynamic';

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ map?: string }> }) {
  const [yandexKey, venues, params] = await Promise.all([
    getYandexMapsKey(),
    db.venue.findMany({
      where: { approved: true, owner: { enabled: true }, lat: { not: null }, lon: { not: null } },
      select: { id: true, name: true, address: true, description: true, lat: true, lon: true },
      orderBy: { name: 'asc' },
    }),
    searchParams,
  ]);
  const mapVenues = venues.flatMap(({ lat, lon, ...venue }) =>
    lat != null && lon != null ? [{ ...venue, lat, lon }] : []
  );
  return <Storefront catalogPage yandexKey={yandexKey} mapVenues={mapVenues} showMapInitially={params.map === '1'}/>;
}
