import ResetPasswordForm from './reset-password-form';

export const metadata = { title: 'Восстановление пароля — FoodShare' };
export const dynamic = 'force-dynamic';

export default function ResetPasswordPage() {
  return <ResetPasswordForm localOutbox={process.env.FOODSHARE_RESET_MODE === 'local'}/>;
}
