import Storefront from '../storefront';
import { getYandexMapsKey } from '../../lib/map-settings';

export const metadata = { title: 'Каталог — FoodShare' };
export const dynamic = 'force-dynamic';

export default async function CatalogPage() {
  return <Storefront catalogPage yandexKey={await getYandexMapsKey()}/>;
}
