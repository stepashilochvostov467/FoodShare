import { redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import { cabinetPath } from '../../lib/cabinet-path';
import LoginForm from './login-form';

export const metadata = { title: 'Вход — FoodShare' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ register?: string; next?: string; role?: string }> }) {
  const user = await currentUser();
  if (user) redirect(cabinetPath[user.role]);
  const params = await searchParams;
  return <LoginForm initialRegister={params.register === '1'} initialRole={params.role === 'PARTNER' ? 'PARTNER' : 'CUSTOMER'} nextPath={params.next === '/cart' ? '/cart' : undefined}/>;
}
