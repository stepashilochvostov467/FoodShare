import { PrismaClient } from '@prisma/client';
import { hashPassword, token } from '../lib/credentials.mjs';

const db = new PrismaClient();
const places = [
  { key: 'center', name: 'Пекарня у Театральной · демо', address: 'Киров, район Театральной площади · учебная точка', lat: 58.6037, lon: 49.6674 },
  { key: 'park', name: 'Кухня у парка · демо', address: 'Киров, район парка имени Кирова · учебная точка', lat: 58.5897, lon: 49.6508 },
  { key: 'market', name: 'Овощная лавка · демо', address: 'Киров, район Центрального рынка · учебная точка', lat: 58.5881, lon: 49.6702 },
  { key: 'river', name: 'Кафе у набережной · демо', address: 'Киров, район набережной Грина · учебная точка', lat: 58.6073, lon: 49.6881 },
  { key: 'south', name: 'Городская кулинария · демо', address: 'Киров, район железнодорожного вокзала · учебная точка', lat: 58.5779, lon: 49.6498 },
];
const boxes = [
  { place: 0, title: 'Вечерний бокс с выпечкой', category: 'Выпечка', description: 'Три изделия к чаю: круассан, слойка с вишней и булочка с корицей. Примерно 310 г.', ingredients: 'Пшеничная мука, сливочное масло, молоко, яйцо, вишня, сахар, корица.', allergens: 'Пшеница (глютен), молоко, яйца.', storage: 'В закрытой упаковке при +18…+22 °C.', price: 249, oldPrice: 540, quantity: 5, from: '18:00', to: '20:00', until: '22:30' },
  { place: 1, title: 'Домашний обед с индейкой', category: 'Готовая еда', description: 'Тефтели из индейки, картофельное пюре и морковь в сливочном соусе. Одна порция, 420 г.', ingredients: 'Индейка, картофель, морковь, молоко, сливки, лук, пшеничная мука, соль.', allergens: 'Молоко, пшеница (глютен).', storage: 'При +2…+6 °C, разогреть перед подачей.', price: 329, oldPrice: 620, quantity: 4, from: '17:00', to: '19:30', until: '22:00' },
  { place: 2, title: 'Овощной набор для рагу', category: 'Продукты', description: 'Овощи для рагу на 2–3 порции. Плоды могут различаться по форме. Общий вес около 1,3 кг.', ingredients: 'Кабачок, картофель, морковь, репчатый лук, сладкий перец.', allergens: 'В составе нет заявленных аллергенов.', storage: 'В овощном отделении холодильника. Вымыть перед приготовлением.', price: 189, oldPrice: 360, quantity: 6, from: '16:00', to: '19:00', until: '23:30' },
  { place: 3, title: 'Гречка с грибами и овощами', category: 'Готовая еда', description: 'Гречка с запечёнными шампиньонами, овощами и зеленью. Одна порция, 370 г.', ingredients: 'Гречка, шампиньоны, морковь, лук, растительное масло, укроп, соль.', allergens: 'Может содержать следы пшеницы и молока.', storage: 'При +2…+6 °C, разогреть перед подачей.', price: 269, oldPrice: 490, quantity: 3, from: '18:00', to: '20:30', until: '22:30' },
  { place: 0, title: 'Хлеб и фокачча', category: 'Выпечка', description: 'Половина пшенично-ржаной буханки и два куска фокаччи с розмарином. Примерно 520 г.', ingredients: 'Пшеничная и ржаная мука, закваска, оливковое масло, розмарин, соль.', allergens: 'Пшеница и рожь (глютен). Возможны следы кунжута.', storage: 'В бумажном пакете при +18…+22 °C.', price: 199, oldPrice: 410, quantity: 5, from: '18:30', to: '20:30', until: '23:00' },
  { place: 4, title: 'Сырники с яблочным пюре', category: 'Готовая еда', description: 'Четыре запечённых сырника и порция яблочного пюре. Общий вес 290 г.', ingredients: 'Творог, яйцо, пшеничная мука, сахар, яблоки, лимонный сок.', allergens: 'Молоко, яйца, пшеница (глютен).', storage: 'При +2…+6 °C.', price: 229, oldPrice: 450, quantity: 4, from: '16:30', to: '19:30', until: '22:30' },
  { place: 2, title: 'Фруктовый набор для перекуса', category: 'Продукты', description: 'Яблоки, груши и мандарины. Примерно 1 кг, без нарезки.', ingredients: 'Яблоки, груши, мандарины.', allergens: 'В составе нет заявленных аллергенов.', storage: 'В прохладном месте. Вымыть перед употреблением.', price: 219, oldPrice: 420, quantity: 5, from: '17:30', to: '20:00', until: '23:30' },
  { place: 3, title: 'Два сэндвича с курицей', category: 'Готовая еда', description: 'Два сэндвича с запечённой курицей, огурцом, салатом и йогуртовым соусом. Примерно 340 г.', ingredients: 'Пшеничный хлеб, курица, огурец, листовой салат, йогурт, горчица, лимон.', allergens: 'Пшеница (глютен), молоко, горчица.', storage: 'При +2…+6 °C, держать в упаковке до употребления.', price: 299, oldPrice: 560, quantity: 4, from: '18:00', to: '21:00', until: '22:30' },
];

const moscow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' });
const formatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short' });
const now = new Date();
function schedule(box, index) {
  const offset = Math.floor(index / 3);
  const localClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const day = moscow.format(new Date(+now + (offset + Number(localClock >= '16:00')) * 86400000));
  const time = hour => new Date(day + 'T' + hour + ':00+03:00');
  const pickupStart = time(box.from);
  const pickupEnd = time(box.to);
  return { pickupStart, pickupEnd, expiresAt: time(box.until), pickup: formatter.formatRange(pickupStart, pickupEnd) };
}

try {
  const result = await db.$transaction(async tx => {
    const venues = [];
    for (const { key, ...place } of places) {
      const email = 'showcase-' + key + '@foodshare.local';
      const owner = await tx.user.upsert({
        where: { email }, update: {},
        create: { email, name: place.name, role: 'PARTNER', password: hashPassword(token()) },
      });
      const venue = await tx.venue.upsert({
        where: { ownerId: owner.id }, update: {},
        create: { ...place, ownerId: owner.id, approved: true, description: 'Вымышленное заведение для демонстрации FoodShare. Реального самовывоза нет.' },
      });
      venues.push(venue);
    }
    const ids = [];
    for (const [index, box] of boxes.entries()) {
      const venue = venues[box.place];
      const existing = await tx.offer.findFirst({ where: { venueId: venue.id, title: box.title } });
      if (existing) { ids.push(existing.id); continue; }
      const { place, from, to, until, price, oldPrice, ...details } = box;
      const offer = await tx.offer.create({ data: {
        ...details, ...schedule(box, index), price: price * 100, oldPrice: oldPrice * 100,
        venue: venue.name, venueId: venue.id, address: venue.address, status: 'ACTIVE',
      } });
      ids.push(offer.id);
    }
    await tx.offer.updateMany({ where: {
      venueId: null, status: 'ACTIVE', address: 'Киров, пример адреса',
      title: { in: ['Бокс с выпечкой · пример', 'Обеденный бокс · пример', 'Овощной бокс · пример'] },
    }, data: { status: 'PAUSED' } });
    return { offers: ids, venues: venues.map(({ name, lat, lon }) => ({ name, lat, lon })) };
  }, { timeout: 15000 });
  console.log(JSON.stringify(result));
} finally {
  await db.$disconnect();
}
