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
