import { redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import Portal from '../[portal]/portal';

export const metadata = { title: 'Мои заказы — FoodShare' };

export default async function OrdersPage() {
  const user = await currentUser();
  if (!user) redirect('/login?next=%2Forders');
  if (user.role === 'PARTNER') redirect('/partner#orders');
  if (user.role === 'ADMIN') redirect('/admin#orders');
  return <Portal role="CUSTOMER" customerPage="orders"/>;
}
