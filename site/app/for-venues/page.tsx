import { ArrowRight, BadgeCheck, Boxes, ChartNoAxesCombined, Clock3, Handshake, Leaf, Phone } from 'lucide-react';
import { currentUser } from '../../lib/auth';
import { db } from '../../lib/db';
import { cabinetPath } from '../../lib/cabinet-path';
import { MobileNav, SiteHeader } from '../site-nav';
import PartnerSignup from './partner-signup';

export const metadata = { title: 'Для заведений — FoodShare' };

export default async function ForVenuesPage() {
  const [partnerCount, user] = await Promise.all([
    db.venue.count({ where: { approved: true } }),
    currentUser(),
  ]);
  const accountLink = user ? cabinetPath[user.role] : '/login';

  return <>
    <SiteHeader active="venues" signedIn={!!user} accountLink={accountLink} role={user?.role}/>
    <main className="wrap venues-page">
      <section className="venues-hero">
        <div className="venues-hero-copy">
          <span className="eyebrow">ПАРТНЁРАМ FOODSHARE</span>
          <h1>Пусть хорошие продукты найдут <em>своих людей</em></h1>
          <p>Помогаем кафе, пекарням и магазинам продать продукты, которые не успели разобрать за день. Вы публикуете набор, покупатель бронирует его и забирает в удобное время.</p>
          <div className="venues-hero-actions">
            {user?.role === 'PARTNER'
              ? <a className="primary" href="/partner">Открыть кабинет партнёра<ArrowRight size={17}/></a>
              : <PartnerSignup label="Стать партнёром" signedIn={!!user}/>}
            <span>Регистрация и публикация предложений бесплатны</span>
          </div>
        </div>
        <div className="venues-count-card">
          <span className="venues-count-icon"><Handshake size={24}/></span>
          <strong>{partnerCount}</strong>
          <b>{partnerCount === 1 ? 'заведение уже сотрудничает с нами' : 'заведений уже сотрудничают с нами'}</b>
          <small>Число одобренных заведений в FoodShare</small>
        </div>
      </section>

      <section className="venues-benefits">
        <div className="venues-section-heading"><span className="eyebrow">ЧТО ПОЛУЧАЕТ ПАРТНЁР</span><h2>Польза для вас и меньше еды в отходах</h2></div>
        <div className="venues-benefit-grid">
          <article><span><ChartNoAxesCombined size={21}/></span><h3>Дополнительная выручка</h3><p>Предложите набор из оставшихся продуктов и верните часть их стоимости.</p></article>
          <article><span><Boxes size={21}/></span><h3>Заказы в одном месте</h3><p>Управляйте предложениями и следите за бронями в кабинете партнёра.</p></article>
          <article><span><Leaf size={21}/></span><h3>Меньше списаний</h3><p>Хорошие продукты получают второй шанс вместо того, чтобы отправиться в отходы.</p></article>
          <article><span><Phone size={21}/></span><h3>Связь с покупателем</h3><p>В заказе видны контакты покупателя, а в карточке — телефон заведения.</p></article>
        </div>
      </section>

      <section className="venues-how">
        <div className="venues-section-heading"><span className="eyebrow">КАК НАЧАТЬ</span><h2>Три простых шага</h2></div>
        <div className="venues-step-grid">
          <article><span>01</span><div><h3>Создайте аккаунт</h3><p>Зарегистрируйтесь как партнёр и заполните профиль заведения.</p></div></article>
          <article><span>02</span><div><h3>Дождитесь проверки</h3><p>После подтверждения профиля добавляйте наборы с ценой, количеством и временем выдачи.</p></div></article>
          <article><span>03</span><div><h3>Передайте заказ</h3><p>Подготовьте набор к выдаче, проверьте код покупателя и отметьте заказ выданным.</p></div></article>
        </div>
      </section>

      <section className="venues-bottom-cta">
        <span className="venues-cta-mark"><BadgeCheck size={25}/></span>
        <div><h2>Готовы попробовать?</h2><p>Создайте профиль заведения — команда FoodShare проверит его перед публикацией.</p></div>
        {user?.role === 'PARTNER'
          ? <a className="primary" href="/partner">В кабинет<ArrowRight size={17}/></a>
          : <PartnerSignup label="Подключить заведение" signedIn={!!user}/>}
      </section>
      <div className="venues-footnote"><Clock3 size={15}/> Оплата и комиссии на сайте пока не подключены. Бронирование и выдача доступны через кабинет партнёра.</div>
    </main>
    <MobileNav active="venues" accountLink={accountLink} role={user?.role}/>
  </>;
}
