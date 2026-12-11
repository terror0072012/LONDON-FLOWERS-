// Расчёты прибыли. Формула: прибыль = total − кост букета − доставка.
export const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0 };

// biz: строка из таблицы businesses; o: заказ
export function calcOrder(o, biz) {
  const total = num(o.total), cost = num(o.cost), del = num(o.delivery), profit = total - cost - del;
  if (!biz || biz.is_own) return { total, cost, del, profit, mine: profit, theirs: 0, settle: 0 };
  const pp = num(biz.partner_pct) / 100, theirs = profit * pp, mine = profit - theirs;
  // Сколько всего причитается Coral по заказу: кост букета + доставка, если её делал Coral, + доля прибыли
  const coralGets = cost + (o.delivered_by === 'coral' ? del : 0) + mine;
  // settle > 0: партнёр должен Coral; settle < 0: Coral должен партнёру
  const settle = (o.paid_to || biz.paid_to_default) === 'coral' ? -(total - coralGets) : coralGets;
  return { total, cost, del, profit, mine, theirs, settle };
}

export function sumMonth(orders, biz, month, expenses = []) {
  const os = orders.filter(o => o.business_id === biz.id && String(o.date || '').slice(0, 7) === month);
  const s = { n: os.length, total: 0, cost: 0, del: 0, profit: 0, mine: 0, theirs: 0, settle: 0, exp: 0 };
  for (const o of os) { const c = calcOrder(o, biz); for (const f of ['total', 'cost', 'del', 'profit', 'mine', 'theirs', 'settle']) s[f] += c[f] }
  if (biz.is_own) { s.exp = expenses.filter(e => e.business_id === biz.id && e.month === month).reduce((a, e) => a + num(e.amount), 0); s.mine -= s.exp }
  return s;
}

// ---- Периоды. Даты — строки 'YYYY-MM-DD', границы включительно. ----
const pad = n => String(n).padStart(2, '0');
export const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) };
export const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d) };
export const daysBetween = (a, b) => Math.round((pd(b) - pd(a)) / 864e5) + 1;

// Расходы хранятся помесячно; на период берём долю месяца по числу дней
export function expensesIn(expenses, bizId, from, to) {
  let sum = 0;
  for (const e of expenses) {
    if (e.business_id !== bizId || !e.month) continue;
    const [y, m] = e.month.split('-').map(Number), mFrom = ds(new Date(y, m - 1, 1)), mTo = ds(new Date(y, m, 0));
    const a = from > mFrom ? from : mFrom, b = to < mTo ? to : mTo;
    if (a > b) continue;
    sum += num(e.amount) * daysBetween(a, b) / daysBetween(mFrom, mTo);
  }
  return sum;
}

export function sumPeriod(orders, biz, from, to, expenses = []) {
  const s = { n: 0, total: 0, cost: 0, del: 0, profit: 0, mine: 0, theirs: 0, settle: 0, exp: 0, deliveries: 0 };
  for (const o of orders) {
    if (o.business_id !== biz.id) continue;
    const d = String(o.date || '').slice(0, 10); if (d < from || d > to) continue;
    const c = calcOrder(o, biz); s.n++; if (c.del > 0) s.deliveries++;
    for (const f of ['total', 'cost', 'del', 'profit', 'mine', 'theirs', 'settle']) s[f] += c[f];
  }
  if (biz.is_own) { s.exp = expensesIn(expenses, biz.id, from, to); s.mine -= s.exp }
  return s;
}
