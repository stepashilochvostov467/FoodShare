import { ClipboardList, House, Search, UserRound } from 'lucide-react';

export function SiteHeader({ active, accountLink = '/login', signedIn = false }: {
  active?: 'home' | 'catalog' | 'orders' | 'partner'; accountLink?: string; signedIn?: boolean;
}) {
  return <header className="site-header"><div className="nav wrap">
    <a className="brand" href="/"><span className="brand-mark" aria-hidden="true"/>FoodShare</a>
    <nav aria-label="Основная навигация">
      <a href="/" aria-current={active === 'home' ? 'page' : undefined}>Главная</a>
      <a href="/catalog" aria-current={active === 'catalog' ? 'page' : undefined}>Каталог</a>
      <a href="/customer#orders" aria-current={active === 'orders' ? 'page' : undefined}>Мои заказы</a>
      <a href="/partner" aria-current={active === 'partner' ? 'page' : undefined}>Для заведений</a>
    </nav>
    <a className="account-link" href={accountLink}><span><UserRound size={17}/></span>{signedIn ? 'Аккаунт' : 'Войти'}</a>
  </div></header>;
}

export function MobileNav({ active, accountLink = '/login' }: {
  active?: 'home' | 'catalog' | 'orders' | 'profile'; accountLink?: string;
}) {
  return <nav className="mobile-nav" aria-label="Основная навигация">
    <a href="/" aria-current={active === 'home' ? 'page' : undefined}><House size={19}/>Главная</a>
    <a href="/catalog" aria-current={active === 'catalog' ? 'page' : undefined}><Search size={19}/>Каталог</a>
    <a href="/customer#orders" aria-current={active === 'orders' ? 'page' : undefined}><ClipboardList size={19}/>Заказы</a>
    <a href={accountLink} aria-current={active === 'profile' ? 'page' : undefined}><UserRound size={19}/>Профиль</a>
  </nav>;
}


