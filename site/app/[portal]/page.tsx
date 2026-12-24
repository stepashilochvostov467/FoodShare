import { notFound, redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import { cabinetPath } from '../../lib/cabinet-path';
import { getYandexMapsKey } from '../../lib/map-settings';
import Portal from './portal';

const roles = { customer: 'CUSTOMER', partner: 'PARTNER', admin: 'ADMIN' } as const;

export default async function PortalPage({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  if (!Object.hasOwn(roles, portal)) notFound();
  const role = roles[portal as keyof typeof roles];
  const user = await currentUser();
  if (!user && role !== 'CUSTOMER') redirect('/login');
  if (user && user.role !== role && role !== 'CUSTOMER') redirect(cabinetPath[user.role]);
  return <Portal role={role} yandexKey={role === 'PARTNER' ? await getYandexMapsKey() : undefined}/>;
}
