import { redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import { cabinetPath } from '../../lib/cabinet-path';
import LoginForm from './login-form';

export const metadata = { title: 'Вход — FoodShare' };

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect(cabinetPath[user.role]);
  return <LoginForm/>;
}
