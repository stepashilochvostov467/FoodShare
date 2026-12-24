import { redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import { cabinetPath } from '../../lib/cabinet-path';
import LoginForm from './login-form';

export const metadata = { title: 'Вход — FoodShare' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ register?: string; next?: string; role?: string }> }) {
  const user = await currentUser();
  const params = await searchParams;
  const nextPath = params.next === '/cart' || params.next === '/orders' ? params.next : undefined;
  if (user) redirect(user.role === 'CUSTOMER' && nextPath ? nextPath : cabinetPath[user.role]);
  return <LoginForm initialRegister={params.register === '1'} initialRole={params.role === 'PARTNER' ? 'PARTNER' : 'CUSTOMER'} nextPath={nextPath}/>;
}
