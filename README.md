# Coral Flowers CRM

CRM для Coral Flowers и партнёрских магазинов (Lotus Boutique, Royal Roses, Fleur Dior).

- **Суперадмин** видит все магазины: оборот, чистую прибыль, свою долю, график за год, расчёты с партнёрами, статистику.
- **Партнёр** входит под своим email и видит только свой кабинет: заказы своего магазина, деление прибыли и расчёт за месяц.
- Формула: прибыль = сколько заплатил клиент (total) − кост букета − доставка. Прибыль делится по проценту партнёра.

Технологии: статический фронтенд (Vite, без фреймворка) + [Supabase](https://supabase.com) (вход, база Postgres, права доступа на уровне строк). Хостинг: [Vercel](https://vercel.com). На старте всё бесплатно.

## Запуск за 15 минут

### 1. База (Supabase)
1. Зарегистрируйтесь на supabase.com и создайте проект (регион поближе к вам).
2. Откройте **SQL Editor → New query**, вставьте весь файл `supabase/schema.sql` и нажмите **Run**.
3. **Authentication → Sign In / Providers → Email**: выключите «Allow new users to sign up», чтобы зарегистрироваться мог только тот, кого вы добавите сами.
4. **Authentication → Users → Add user → Create new user**: добавьте свой email и пароль (поставьте галочку Auto Confirm).
5. Снова в SQL Editor сделайте себя суперадмином:
   ```sql
   update public.profiles set role = 'admin' where email = 'ВАШ_EMAIL';
   ```
6. **Project Settings → API**: скопируйте `Project URL` и `anon public` ключ.

### 2. Сайт (Vercel)
1. Зарегистрируйтесь на vercel.com через GitHub, нажмите **Add New → Project** и выберите репозиторий `LONDON-FLOWERS-`.
2. В **Environment Variables** добавьте:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public ключ
3. Нажмите **Deploy**. Получите адрес вида `coral-crm.vercel.app`.

### 3. Партнёры
1. В Supabase: **Authentication → Users → Add user**: email и пароль партнёра.
2. В приложении: **Настройки → Пользователи**: выберите для него магазин.
3. Отправьте партнёру адрес сайта, email и пароль.

## Локальная разработка
```bash
cp .env.example .env   # вставьте свои ключи
npm install
npm run dev
npm test               # проверка формул прибыли
```

## Структура
- `supabase/schema.sql` — таблицы (businesses, profiles, orders, expenses, settings) и правила доступа.
- `src/calc.js` — формулы прибыли, доли и взаиморасчёта.
- `src/main.js` — интерфейс.
