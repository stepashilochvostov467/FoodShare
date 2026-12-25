# FoodShare

FoodShare помогает жителям Кирова бронировать со скидкой боксы с продуктами и готовой едой из кафе, пекарен и магазинов. Заказы забирают самостоятельно в заведении.

- **Покупатель** выбирает боксы в каталоге, оформляет заказ после входа и видит его статус в кабинете. Код получения появляется после подтверждения заказа заведением.
- **Партнёр** публикует предложения, управляет остатками, подтверждает заказы и проверяет код при выдаче. Цены можно указывать с копейками.
- **Администратор** проверяет заявки заведений и модерирует предложения.

Оплата работает в учебном режиме без списания денег. [Политика обработки персональных данных в Word](site/public/personal-data-policy.docx)

## Запуск на Windows

Понадобятся Node.js 22 или новее, npm и PostgreSQL 15. Скрипт ожидает PostgreSQL в `C:\Program Files\PostgreSQL\15`.

Из корня репозитория запустите настройку базы:

```powershell
.\setup-local.ps1
```

Скрипт подготовит `site/.env`, запустит локальный экземпляр PostgreSQL на `127.0.0.1:5433`, применит миграции и создаст администратора и стартовые записи. Данные для входа сохраняются в локальных файлах `*.local.txt`, которые исключены из Git.

Затем запустите сайт:

```powershell
Set-Location site
npm run dev
```

На компьютере откройте [localhost:3000](http://localhost:3000). С телефона в той же сети откройте `http://<IPv4-адрес-компьютера>:3000`. IPv4-адрес можно посмотреть командой `ipconfig`.

## Ручная настройка

Создайте базу PostgreSQL и роль с доступом к ней. Скопируйте `site/.env.example` в `site/.env` и укажите строку подключения в `DATABASE_URL`.

```sh
cd site
npm ci
npx prisma generate
npx prisma migrate deploy
node --env-file=.env prisma/admin.mjs
node --env-file=.env prisma/showcase.mjs
npm run dev
```

Для встроенной карты можно указать ключ JavaScript API Яндекс Карт в кабинете администратора. Для отправки писем при восстановлении пароля настройте `FOODSHARE_URL` и параметры SMTP. Для локальной проверки укажите `FOODSHARE_RESET_MODE=local`. Ссылка будет сохраняться в `site/password-reset-mail.local.txt`.

## Сборка и запуск

```sh
cd site
npm run build
npm run start
```

## Структура репозитория

- [Сайт FoodShare](site/) использует Next.js, React и TypeScript.
- [Схема Prisma](site/prisma/schema.prisma) и [миграции](site/prisma/migrations/) описывают базу PostgreSQL.
- [Материалы лабораторных работ](labs/README.md) и [регламент Git Flow](docs/git-flow.md) находятся в папках `labs` и `docs`.

Для запуска проверок Python из корня репозитория используйте Python 3.12 и команду `python -m unittest discover -s tests -v`. GitHub Actions запускает эти проверки при отправке изменений и создании pull request.

