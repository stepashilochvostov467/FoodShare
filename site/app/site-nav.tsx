import { ClipboardList, House, Search, UserRound } from 'lucide-react';

type Role = 'CUSTOMER' | 'PARTNER' | 'ADMIN';
type Active = 'home' | 'catalog' | 'orders' | 'venues' | 'profile';

export function SiteHeader({ active, accountLink = '/login', signedIn = false, role = 'CUSTOMER' }: {
  active?: Active; accountLink?: string; signedIn?: boolean; role?: Role;
}) {
  const ordersHref = role === 'PARTNER' ? '/partner#orders' : role === 'ADMIN' ? '/admin#orders' : '/customer#orders';
  const ordersLabel = role === 'PARTNER' ? 'Заказы партнёра' : role === 'ADMIN' ? 'Заказы' : 'Мои заказы';
  return <header className="site-header"><div className="nav wrap">
    <a className="brand" href="/"><span className="brand-mark" aria-hidden="true"/>FoodShare</a>
    <nav aria-label="Основная навигация">
      <a href="/" aria-current={active === 'home' ? 'page' : undefined}>Главная</a>
      <a href="/catalog" aria-current={active === 'catalog' ? 'page' : undefined}>Каталог</a>
      <a href={ordersHref} aria-current={active === 'orders' ? 'page' : undefined}>{ordersLabel}</a>
      <a href="/for-venues" aria-current={active === 'venues' ? 'page' : undefined}>Для заведений</a>
    </nav>
    <a className="account-link" href={accountLink} aria-current={active === 'profile' ? 'page' : undefined}><UserRound size={17}/><span>{signedIn ? 'Аккаунт' : 'Войти'}</span></a>
  </div></header>;
}

export function MobileNav({ active, accountLink = '/login', role = 'CUSTOMER' }: {
  active?: Active; accountLink?: string; role?: Role;
}) {
  const ordersHref = role === 'PARTNER' ? '/partner#orders' : role === 'ADMIN' ? '/admin#orders' : '/customer#orders';
  return <nav className="mobile-nav" aria-label="Основная навигация">
    <a href="/" aria-current={active === 'home' ? 'page' : undefined}><House size={19}/>Главная</a>
    <a href="/catalog" aria-current={active === 'catalog' ? 'page' : undefined}><Search size={19}/>Каталог</a>
    <a href={ordersHref} aria-current={active === 'orders' ? 'page' : undefined}><ClipboardList size={19}/>{role === 'PARTNER' ? 'Заказы' : role === 'ADMIN' ? 'Панель' : 'Заказы'}</a>
    <a href={accountLink} aria-current={active === 'profile' ? 'page' : undefined}><UserRound size={19}/>{role === 'PARTNER' ? 'Партнёр' : role === 'ADMIN' ? 'Админ' : 'Профиль'}</a>
  </nav>;
}
