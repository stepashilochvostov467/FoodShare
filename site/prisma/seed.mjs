import {PrismaClient} from '@prisma/client';
const db = new PrismaClient();
if (await db.offer.count() === 0) {
  await db.offer.createMany({data:[
    {title:'Бокс с выпечкой · пример',venue:'Демо-пекарня',category:'Выпечка',description:'Учебный пример: круассаны и свежая выпечка.',address:'Киров, пример адреса',pickup:'Сегодня, 18:00–20:00',price:24900,oldPrice:55000,quantity:4},
    {title:'Обеденный бокс · пример',venue:'Демо-кафе',category:'Готовая еда',description:'Учебный пример готового блюда.',address:'Киров, пример адреса',pickup:'Сегодня, 19:00–21:00',price:29000,oldPrice:65000,quantity:3},
    {title:'Овощной бокс · пример',venue:'Демо-магазин',category:'Продукты',description:'Учебный пример набора овощей.',address:'Киров, пример адреса',pickup:'Сегодня, 17:00–20:00',price:19900,oldPrice:45000,quantity:5}
  ]});
}
await db.$disconnect();
