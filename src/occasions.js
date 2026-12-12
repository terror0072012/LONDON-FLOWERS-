// Поводы, категории, праздники
import { ds, pd, addDays, daysBetween } from './calc.js';

export const OCCASIONS = [['birthday', 'День рождения'], ['valentines', '14 февраля'], ['womens_day', '8 марта'], ['mothers_day', 'День матери (UK)'], ['anniversary', 'Годовщина'], ['wedding', 'Свадьба'], ['sympathy', 'Соболезнование'], ['corporate', 'Корпоратив'], ['thanks', 'Благодарность / просто так'], ['other', 'Другое']];
export const CATEGORIES = [['mono', 'Моно-букет'], ['author', 'Авторский букет'], ['box', 'Цветы в коробке'], ['basket', 'Корзина'], ['wedding', 'Свадебный'], ['wreath', 'Траурный / венок'], ['plant', 'Растение'], ['other', 'Другое']];
export const occName = k => (OCCASIONS.find(x => x[0] === k) || [, 'Без повода'])[1];
export const catName = k => (CATEGORIES.find(x => x[0] === k) || [, 'Без категории'])[1];
// Повторяющиеся каждый год личные даты: по ним напоминаем
export const YEARLY = ['birthday', 'anniversary'];

// Пасха (григорианская), алгоритм Мееуса
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ds(new Date(y, month - 1, day));
}
// Mothering Sunday в Великобритании: за 3 недели до Пасхи
export const mothersDayUK = y => addDays(easter(y), -21);

// Праздники года и окно дней перед ними, когда идут заказы
export function holidays(y) {
  return [
    { key: 'valentines', name: '14 февраля', date: y + '-02-14', before: 4 },
    { key: 'womens_day', name: '8 марта', date: y + '-03-08', before: 3 },
    { key: 'mothers_day', name: 'День матери (UK)', date: mothersDayUK(y), before: 3 },
  ];
}
// Повод по дате заказа, если повод не указан вручную
export function guessOccasion(dateStr) {
  const d = String(dateStr || '').slice(0, 10); if (!d) return '';
  const y = +d.slice(0, 4);
  for (const h of holidays(y)) if (d >= addDays(h.date, -h.before) && d <= h.date) return h.key;
  return '';
}
export const occOf = o => o.occasion || guessOccasion(o.date);
export const isGuessed = o => !o.occasion && !!guessOccasion(o.date);

// Ближайшая годовщина даты (месяц-день) начиная с today; возвращает {date, days}
export function nextAnniversary(dateStr, today) {
  const md = String(dateStr).slice(5, 10), y = +today.slice(0, 4);
  let d = y + '-' + md; if (md === '02-29') d = y + '-02-28';
  if (d < today) d = (y + 1) + '-' + (md === '02-29' ? '02-28' : md);
  return { date: d, days: daysBetween(today, d) - 1 };
}
export function upcomingHolidays(today, n = 3) {
  const y = +today.slice(0, 4);
  return [...holidays(y), ...holidays(y + 1)].filter(h => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, n)
    .map(h => ({ ...h, days: daysBetween(today, h.date) - 1 }));
}
export { pd };
