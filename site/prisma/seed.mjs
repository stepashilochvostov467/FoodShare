import {PrismaClient} from '@prisma/client';
const db = new PrismaClient();
if (await db.offer.count() === 0) {
  await db.offer.createMany({data:[
    {title:'Бокс со свежей выпечкой',venue:'Пекарня у Театральной',category:'Выпечка',description:'Круассаны и свежая выпечка к чаю.',address:'Киров, район Театральной площади',pickup:'Сегодня, 18:00–20:00',price:24900,oldPrice:55000,quantity:4},
    {title:'Обеденный бокс',venue:'Кухня у парка',category:'Готовая еда',description:'Готовое блюдо для обеда.',address:'Киров, район парка имени Кирова',pickup:'Сегодня, 19:00–21:00',price:29000,oldPrice:65000,quantity:3},
    {title:'Овощной набор',venue:'Овощная лавка',category:'Продукты',description:'Набор овощей для домашнего блюда.',address:'Киров, район Центрального рынка',pickup:'Сегодня, 17:00–20:00',price:19900,oldPrice:45000,quantity:5}
  ]});
}
await db.$disconnect();
