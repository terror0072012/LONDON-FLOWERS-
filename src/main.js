import './style.css';
import { createClient } from '@supabase/supabase-js';
import { num, calcOrder, sumMonth } from './calc.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb = URL_ && KEY ? createClient(URL_, KEY) : null;

const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MSHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const PALETTE = ['var(--s1)','var(--s2)','var(--s3)','var(--s4)'];
const COSTCATS = ['Аренда','Зарплата флориста','Зарплата администратора','Упаковка и расходники','Реклама','Другое'];

let me = null, profile = null, businesses = [], orders = [], expenses = [], profiles = [], currency = 'AED';
let demo = false, DEMO = null, editId = null, q = '', msg = '';
const now = new Date(); let ym = now.getFullYear() * 12 + now.getMonth();

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const mk = v => Math.floor(v / 12) + '-' + pad(v % 12 + 1);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const money = v => nf.format(Math.round(v)) + ' ' + esc(currency);
const isAdmin = () => profile?.role === 'admin';
const D = () => demo ? DEMO : { orders, expenses };
const BIZ = id => businesses.find(b => b.id === id);
const colorOf = id => { const i = businesses.findIndex(b => b.id === id); return PALETTE[i % PALETTE.length] };
const sm = (b, m) => sumMonth(D().orders, b, m, D().expenses);

/* ---------------- data ---------------- */
async function fetchAll(table, order = 'created_at') {
  const out = []; let from = 0;
  for (;;) {
    const { data, error } = await sb.from(table).select('*').order(order).range(from, from + 999);
    if (error) throw error; out.push(...data); if (data.length < 1000) break; from += 1000;
  }
  return out;
}
async function loadAll() {
  const [b, o, s] = await Promise.all([
    sb.from('businesses').select('*').order('sort'),
    fetchAll('orders'),
    sb.from('settings').select('*').maybeSingle()]);
  if (b.error) throw b.error;
  businesses = b.data; orders = o; currency = s.data?.currency || 'AED';
  if (isAdmin()) {
    expenses = await fetchAll('expenses');
    const p = await sb.from('profiles').select('*').order('created_at'); profiles = p.data || [];
  }
}
let reloadT = null, subscribed = false;
function subscribe() {
  if (subscribed) return; subscribed = true;
  sb.channel('crm').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, soon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, soon).subscribe();
}
function soon() { clearTimeout(reloadT); reloadT = setTimeout(async () => { await loadAll(); rerender() }, 400) }
const rerender = () => { const a = document.activeElement; if (a?.closest?.('form')) return; render() };

/* ---------------- demo ---------------- */
function buildDemo() {
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const names = ['Анна','Мария','Ольга','Sara','Fatima','Елена','Lina','Нора','Дарья','Aisha'];
  const o = [], e = [];
  for (let i = 11; i >= 0; i--) {
    const m = mk(ym - i), grow = 1 + (11 - i) * .05;
    for (const b of businesses) {
      const n = Math.round((b.is_own ? 26 + r() * 10 : 5 + r() * 8) * grow);
      for (let j = 0; j < n; j++) {
        const total = Math.round(250 + r() * 900), cost = Math.round(total * (.32 + r() * .12)), del = r() < .6 ? Math.round(30 + r() * 40) : 0;
        o.push({ id: 'd' + o.length, business_id: b.id, date: m + '-' + pad(1 + Math.floor(r() * 27)), client: names[Math.floor(r() * names.length)], total, cost, delivery: del, delivered_by: b.delivered_by_default, paid_to: b.paid_to_default, status: 'done', note: '' });
      }
    }
    for (const [cat, amount] of [['Аренда', 6000], ['Зарплата флориста', 4500], ['Зарплата администратора', 3500]]) e.push({ id: 'e' + e.length, business_id: 'coral', month: m, category: cat, amount, note: '' });
  }
  DEMO = { orders: o, expenses: e };
}

/* ---------------- views ---------------- */
function views() {
  if (!isAdmin()) return businesses.filter(b => b.id === profile?.business_id).map(b => [b.id, b.name]);
  return [['dashboard', 'Дашборд'], ...businesses.map(b => [b.id, b.name]), ['settings', 'Настройки']];
}
const view = () => { const h = location.hash.slice(1), v = views(); return v.some(x => x[0] === h) ? h : v[0]?.[0] };

function render() {
  const app = $('app');
  $('who').innerHTML = me ? `<span>${esc(me.email)}${isAdmin() ? ' · суперадмин' : ''}</span><button id="logout">Выйти</button>` : '';
  if (!sb) { app.innerHTML = `<div class="banner">Не заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY. Смотрите README.</div>`; return }
  if (!me) { $('nav').innerHTML = ''; $('monthBox').hidden = true; app.innerHTML = loginView(); return }
  const v = view();
  if (!v) { $('nav').innerHTML = ''; $('monthBox').hidden = true; app.innerHTML = `<div class="login"><h1>Почти готово</h1><p class="sub">Ваш аккаунт ещё не привязан к магазину. Попросите администратора привязать его в настройках.</p></div>`; return }
  $('monthBox').hidden = false;
  $('nav').innerHTML = views().map(([k, t]) => `<a href="#${esc(k)}" class="${k === v ? 'on' : ''}">${esc(t)}</a>`).join('');
  const d = new Date(Math.floor(ym / 12), ym % 12, 1); $('mLabel').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  const b = BIZ(v);
  app.innerHTML = banner() + (v === 'dashboard' ? dash() : v === 'settings' ? settingsView() : b?.is_own ? ownView(b) : partnerView(b));
  if (v === 'dashboard') drawChart();
  const f = $('oform'); if (f) { preview(f); f.addEventListener('input', () => preview(f)) }
  const qi = $('q'); if (qi) qi.addEventListener('input', () => { q = qi.value; const p = qi.selectionStart; render(); const n = $('q'); n.focus(); try { n.setSelectionRange(p, p) } catch (e) {} });
}
function loginView() {
  return `<form class="card login" id="lform"><h1>Вход</h1>
  <label>Email<input type="email" name="email" autocomplete="username" required></label>
  <label>Пароль<input type="password" name="password" autocomplete="current-password" required></label>
  <button class="b acc" type="submit">Войти</button><p class="note" id="lerr">${esc(msg)}</p></form>`;
}
function banner() {
  if (demo) return `<div class="banner"><span><b>Режим примера.</b> Цифры выдуманы и нигде не сохраняются.</span><button class="b ghost" data-act="demo-off">Выйти из примера</button></div>`;
  if (isAdmin() && !orders.length) return `<div class="banner"><span>Пока нет ни одного заказа. Добавьте первый или посмотрите пример.</span><button class="b acc" data-act="demo-on">Показать пример</button></div>`;
  return '';
}
const delta = (a, b) => { if (!b) return ''; const p = (a - b) / Math.abs(b) * 100; return `<small class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% к прошлому месяцу</small>` };
function settleText(v, b) { if (Math.abs(v) < .5) return '0'; return v > 0 ? `<span class="up">${esc(b.name)} → Coral ${money(v)}</span>` : `<span class="down">Coral → ${esc(b.name)} ${money(-v)}</span>` }

/* dashboard (суперадмин) */
function dash() {
  const m = mk(ym), rows = businesses.map(b => [b, sm(b, m)]), prev = businesses.map(b => sm(b, mk(ym - 1)));
  const T = f => rows.reduce((a, [, s]) => a + s[f], 0), P = f => prev.reduce((a, s) => a + s[f], 0);
  const mine = T('mine'), rev = T('total'), n = T('n'), exp = T('exp'), net = T('profit') - exp;
  const d = new Date(Math.floor(ym / 12), ym % 12, 1);
  return `<h1>${MONTHS[d.getMonth()]}: ваша прибыль ${money(mine)}</h1>
  <p class="sub">Свой магазин после расходов плюс ваша доля от партнёров.</p>
  <div class="kpis">
    <div class="kpi hi"><span>Ваша прибыль</span><b>${money(mine)}</b>${delta(mine, P('mine'))}</div>
    <div class="kpi"><span>Оборот всех магазинов</span><b>${money(rev)}</b>${delta(rev, P('total'))}</div>
    <div class="kpi"><span>Чистая прибыль всех магазинов</span><b>${money(net)}</b><small>до деления с партнёрами</small></div>
    <div class="kpi"><span>Заказов</span><b>${nf.format(n)}</b>${delta(n, P('n'))}</div>
    <div class="kpi"><span>Средний чек</span><b>${money(n ? rev / n : 0)}</b></div>
    <div class="kpi"><span>Маржа</span><b>${rev ? Math.round(T('profit') / rev * 100) : 0}%</b><small>прибыль от оборота</small></div>
  </div>
  <div class="chart"><div class="legend">${businesses.map(b => `<span><i style="background:${colorOf(b.id)}"></i>${esc(b.name)}</span>`).join('')}</div>
  <svg id="chart" role="img" aria-label="Ваша прибыль по месяцам за год, по магазинам"></svg></div>
  <details><summary>Показать данные графика таблицей</summary><div class="scroll">${chartTable()}</div></details>
  <h2>Сводка по магазинам за месяц</h2>
  <div class="scroll"><table><thead><tr><th>Магазин</th><th class="n">Заказов</th><th class="n">Оборот</th><th class="n">Кост</th><th class="n">Доставка</th><th class="n">Прибыль</th><th class="n">Ваша доля</th><th class="n">Расчёт</th></tr></thead><tbody>
  ${rows.map(([b, s]) => `<tr><td><span class="dot" style="background:${colorOf(b.id)}"></span>${esc(b.name)}</td><td class="n">${s.n}</td><td class="n">${money(s.total)}</td><td class="n">${money(s.cost)}</td><td class="n">${money(s.del)}</td><td class="n">${money(s.profit)}</td><td class="n">${money(s.mine)}${b.is_own && s.exp ? `<br><span class="note">после расходов ${money(s.exp)}</span>` : ''}</td><td class="n">${b.is_own ? '—' : settleText(s.settle, b)}</td></tr>`).join('')}
  <tr class="tot"><td>Итого</td><td class="n">${n}</td><td class="n">${money(rev)}</td><td class="n">${money(T('cost'))}</td><td class="n">${money(T('del'))}</td><td class="n">${money(T('profit'))}</td><td class="n">${money(mine)}</td><td></td></tr>
  </tbody></table></div>${stats(rows, rev)}`;
}
function stats(rows, rev) {
  const m = mk(ym), os = D().orders.filter(o => String(o.date || '').slice(0, 7) === m);
  const cl = {}; for (const o of os) { const k = String(o.client || '').trim(); if (!k) continue; cl[k] = cl[k] || { n: 0, t: 0 }; cl[k].n++; cl[k].t += num(o.total) }
  const top = Object.entries(cl).sort((a, b) => b[1].t - a[1].t).slice(0, 5);
  const bar = (b, v, max, txt) => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:14px"><span><span class="dot" style="background:${colorOf(b.id)}"></span>${esc(b.name)}</span><b>${txt}</b></div><div style="height:10px;background:var(--line);border-radius:99px"><div style="height:10px;border-radius:99px;background:${colorOf(b.id)};width:${max ? Math.max(0, v / max * 100) : 0}%"></div></div></div>`;
  const avg = s => s.n ? s.total / s.n : 0, maxAvg = Math.max(...rows.map(([, s]) => avg(s)));
  return `<h2>Полезная статистика за месяц</h2><div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">
  <div class="kpi"><span>Доля в обороте</span>${rows.map(([b, s]) => bar(b, s.total, rev, (rev ? Math.round(s.total / rev * 100) : 0) + '%')).join('')}</div>
  <div class="kpi"><span>Средний чек по магазинам</span>${rows.map(([b, s]) => bar(b, avg(s), maxAvg, money(avg(s)))).join('')}</div>
  <div class="kpi"><span>Кост цветов, % от оборота</span>${rows.map(([b, s]) => bar(b, s.total ? s.cost / s.total * 100 : 0, 100, (s.total ? Math.round(s.cost / s.total * 100) : 0) + '%')).join('')}</div>
  <div class="kpi"><span>Топ клиентов по сумме</span>${top.length ? top.map(([c, v], i) => `<div style="display:flex;justify-content:space-between;margin:8px 0;font-size:14px"><span>${i + 1}. ${esc(c)} <span class="note">· ${v.n} зак.</span></span><b>${money(v.t)}</b></div>`).join('') : '<p class="note">Нет имён клиентов в заказах.</p>'}</div></div>`;
}
function series() { const out = []; for (let i = 11; i >= 0; i--) { const v = ym - i, m = mk(v); out.push({ v, vals: businesses.map(b => Math.max(0, sm(b, m).mine)) }) } return out }
function chartTable() { const s = series(); return `<table><thead><tr><th>Месяц</th>${businesses.map(b => `<th class="n">${esc(b.name)}</th>`).join('')}<th class="n">Итого</th></tr></thead><tbody>${s.map(r => `<tr><td>${MSHORT[r.v % 12]} ${Math.floor(r.v / 12)}</td>${r.vals.map(x => `<td class="n">${money(x)}</td>`).join('')}<td class="n">${money(r.vals.reduce((a, b) => a + b, 0))}</td></tr>`).join('')}</tbody></table>` }
let chartRO = null;
function drawChart() {
  const svg = $('chart'); if (!svg) return;
  const draw = () => {
    const W = svg.clientWidth || 600, H = 300, L = 56, R = 8, T = 12, Bm = 28, s = series();
    const max = Math.max(1, ...s.map(r => r.vals.reduce((a, b) => a + b, 0)));
    const step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step;
    const y = v => T + (H - T - Bm) * (1 - v / top), bw = (W - L - R) / s.length, w = Math.min(44, bw * .62);
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = top * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${nf.format(v)}</text>` }
    s.forEach((r, i) => {
      const x = L + bw * i + (bw - w) / 2; let acc = 0;
      r.vals.forEach((v, j) => { if (v <= 0) return; const y1 = y(acc), y2 = y(acc + v), h = Math.max(0, y1 - y2 - (acc > 0 ? 2 : 0)); acc += v; const last = r.vals.slice(j + 1).every(z => z <= 0); g += `<rect x="${x}" y="${y2}" width="${w}" height="${h}" rx="${last ? 4 : 1}" fill="${colorOf(businesses[j].id)}"/>` });
      g += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="${r.v === ym ? 'var(--ink)' : 'var(--mute)'}" font-weight="${r.v === ym ? 700 : 400}">${MSHORT[r.v % 12]}</text><rect class="hit" data-i="${i}" x="${L + bw * i}" y="${T}" width="${bw}" height="${H - T - Bm}" fill="transparent"/>`;
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
    const tip = $('tip');
    svg.querySelectorAll('.hit').forEach(h => {
      h.addEventListener('mousemove', e => { const r = s[+h.dataset.i];
        tip.innerHTML = `<b>${MONTHS[r.v % 12]} ${Math.floor(r.v / 12)}</b><br>` + businesses.map((b, j) => `<i style="background:${colorOf(b.id)}"></i>${esc(b.name)}: ${money(r.vals[j])}`).join('<br>') + `<br><b>Итого: ${money(r.vals.reduce((a, b) => a + b, 0))}</b>`;
        tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, innerWidth - 200) + scrollX + 'px'; tip.style.top = e.clientY + scrollY + 14 + 'px' });
      h.addEventListener('mouseleave', () => tip.style.display = 'none');
      h.addEventListener('click', () => { ym = s[+h.dataset.i].v; render() });
    });
  };
  if (chartRO) chartRO.disconnect(); chartRO = new ResizeObserver(draw); chartRO.observe(svg);
}

/* orders */
function orderForm(b) {
  const o = editId ? D().orders.find(x => x.id === editId) : null;
  const val = (f, d = '') => esc(o?.[f] ?? d);
  const opt = (f, list, d) => list.map(([v, t]) => `<option value="${v}" ${(o?.[f] ?? d) === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  return `<form class="card" id="oform" data-biz="${esc(b.id)}"><h3>${o ? 'Редактировать заказ' : 'Новый заказ'}</h3>
  <div class="two"><label>Дата<input type="date" name="date" value="${val('date', today())}" required></label><label>Клиент<input name="client" value="${val('client')}"></label></div>
  ${b.is_own ? `<label>Телефон<input name="phone" value="${val('phone')}" inputmode="tel"></label>` : ''}
  <label>Клиент заплатил (total, с доставкой)<input name="total" inputmode="decimal" value="${val('total')}" required></label>
  <div class="two"><label>Кост букета<input name="cost" inputmode="decimal" value="${val('cost')}"></label><label>Доставка<input name="delivery" inputmode="decimal" value="${val('delivery')}"></label></div>
  ${b.is_own ? `<label>Статус<select name="status">${opt('status', [['new', 'Новый'], ['work', 'В работе'], ['done', 'Выполнен']], 'done')}</select></label>`
    : `<div class="two"><label>Доставку делал<select name="delivered_by">${opt('delivered_by', [['coral', 'Coral'], ['partner', b.name], ['none', 'Без доставки']], b.delivered_by_default)}</select></label>
  <label>Деньги получил<select name="paid_to">${opt('paid_to', [['partner', b.name], ['coral', 'Coral']], b.paid_to_default)}</select></label></div>`}
  <label>Заметка<input name="note" value="${val('note')}"></label><div class="preview" id="pv"></div>
  <div class="row-btns"><button class="b acc" type="submit">${o ? 'Сохранить' : 'Добавить заказ'}</button>
  ${o ? `<button class="b ghost" type="button" data-act="cancel">Отмена</button><button class="b ghost" type="button" data-act="del" data-id="${esc(o.id)}">Удалить</button>` : ''}</div><p class="note" id="ferr"></p></form>`;
}
function orderTable(b) {
  const m = mk(ym), qq = q.trim().toLowerCase();
  const os = D().orders.filter(o => o.business_id === b.id && String(o.date || '').slice(0, 7) === m && (!qq || [o.client, o.note, o.phone].join(' ').toLowerCase().includes(qq))).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const st = { new: 'Новый', work: 'В работе', done: 'Выполнен' };
  return `<input class="search" id="q" type="search" placeholder="Поиск по клиенту или заметке" value="${esc(q)}">
  ${os.length ? `<table class="stack"><thead><tr><th>Дата</th><th>Клиент</th><th class="n">Total</th><th class="n">Кост</th><th class="n">Доставка</th><th class="n">Прибыль</th><th class="n">${b.is_own ? 'Статус' : 'Доля Coral'}</th></tr></thead><tbody>
  ${os.map(o => { const c = calcOrder(o, b); return `<tr class="row" data-id="${esc(o.id)}" tabindex="0"><td>${esc(String(o.date).slice(8, 10) + '.' + String(o.date).slice(5, 7))}</td><td>${esc(o.client) || '—'}${o.note ? `<br><span class="note">${esc(o.note)}</span>` : ''}</td><td class="n">${money(c.total)}</td><td class="n">${money(c.cost)}</td><td class="n">${money(c.del)}</td><td class="n">${money(c.profit)}</td><td class="n">${b.is_own ? `<span class="pill">${st[o.status] || '—'}</span>` : money(c.mine)}</td></tr>` }).join('')}
  </tbody></table><p class="note">Нажмите на заказ, чтобы изменить его.</p>` : `<p class="empty">${qq ? 'Ничего не найдено.' : 'В этом месяце заказов нет.'}</p>`}`;
}
function ownView(b) {
  const m = mk(ym), s = sm(b, m), p = sm(b, mk(ym - 1)), es = D().expenses.filter(e => e.business_id === b.id && e.month === m);
  return `<h1>${esc(b.name)}</h1><p class="sub">Свой магазин. Прибыль = total − кост цветов − доставка, затем минус расходы месяца.</p>
  <div class="kpis"><div class="kpi"><span>Оборот</span><b>${money(s.total)}</b>${delta(s.total, p.total)}</div>
  <div class="kpi"><span>Кост цветов</span><b>${money(s.cost)}</b><small>${s.total ? Math.round(s.cost / s.total * 100) + '% от оборота' : ''}</small></div>
  <div class="kpi"><span>Валовая прибыль</span><b>${money(s.profit)}</b><small>${s.n} заказов</small></div>
  <div class="kpi"><span>Расходы месяца</span><b>${money(s.exp)}</b></div>
  <div class="kpi hi"><span>Чистая прибыль</span><b>${money(s.mine)}</b>${delta(s.mine, p.mine)}</div></div>
  <div class="grid2"><div>${orderForm(b)}</div><div>${orderTable(b)}</div></div>
  <h2>Расходы за месяц</h2><div class="grid2"><form class="card" id="eform" data-biz="${esc(b.id)}"><h3>Добавить расход</h3>
  <label>Статья<select name="category">${COSTCATS.map(c => `<option>${c}</option>`).join('')}</select></label>
  <div class="two"><label>Сумма<input name="amount" inputmode="decimal" required></label><label>Заметка<input name="note"></label></div>
  <button class="b" type="submit">Добавить</button><p class="note" id="eerr"></p></form>
  <div>${es.length ? `<table><thead><tr><th>Статья</th><th>Заметка</th><th class="n">Сумма</th><th></th></tr></thead><tbody>${es.map(e => `<tr><td>${esc(e.category)}</td><td>${esc(e.note)}</td><td class="n">${money(num(e.amount))}</td><td class="n"><button class="b ghost" data-act="edel" data-id="${esc(e.id)}" aria-label="Удалить расход">✕</button></td></tr>`).join('')}<tr class="tot"><td>Итого</td><td></td><td class="n">${money(s.exp)}</td><td></td></tr></tbody></table>` : `<p class="empty">Расходов за этот месяц нет.</p>`}</div></div>`;
}
function partnerView(b) {
  const m = mk(ym), s = sm(b, m), p = sm(b, mk(ym - 1)), pp = num(b.partner_pct);
  return `<h1>${esc(b.name)} × Coral Flowers</h1><p class="sub">Прибыль = total − кост букета − доставка. Делим ${pp}% ${esc(b.name)} / ${100 - pp}% Coral.</p>
  <div class="kpis"><div class="kpi"><span>Заказов</span><b>${s.n}</b>${delta(s.n, p.n)}</div>
  <div class="kpi"><span>Оборот</span><b>${money(s.total)}</b></div><div class="kpi"><span>Чистая прибыль</span><b>${money(s.profit)}</b></div>
  <div class="kpi ${isAdmin() ? '' : 'hi'}"><span>Доля ${esc(b.name)} (${pp}%)</span><b>${money(s.theirs)}</b></div>
  <div class="kpi ${isAdmin() ? 'hi' : ''}"><span>Доля Coral (${100 - pp}%)</span><b>${money(s.mine)}</b></div></div>
  <div class="banner"><span>Расчёт за месяц: <b style="font-size:20px">${settleText(s.settle, b)}</b><br><span class="note">Учтены кост букетов, доставка (кто её делал), доля Coral и то, кто получил деньги от клиента.</span></span>
  <button class="b ghost" data-act="copy" data-biz="${esc(b.id)}">Скопировать отчёт</button></div>
  <div class="grid2"><div>${orderForm(b)}</div><div>${orderTable(b)}</div></div>`;
}
function reportText(b) {
  const s = sm(b, mk(ym)), d = new Date(Math.floor(ym / 12), ym % 12, 1), f = v => nf.format(Math.round(v)) + ' ' + currency, pp = num(b.partner_pct);
  return `${b.name} × Coral Flowers, ${MONTHS[d.getMonth()].toLowerCase()} ${d.getFullYear()}\nЗаказов: ${s.n}\nКлиенты заплатили: ${f(s.total)}\nКост букетов: ${f(s.cost)}\nДоставка: ${f(s.del)}\nЧистая прибыль: ${f(s.profit)}\nДоля ${b.name} (${pp}%): ${f(s.theirs)}\nДоля Coral (${100 - pp}%): ${f(s.mine)}\nК расчёту: ${Math.abs(s.settle) < .5 ? '0' : s.settle > 0 ? b.name + ' платит Coral ' + f(s.settle) : 'Coral платит ' + b.name + ' ' + f(-s.settle)}`;
}
function settingsView() {
  const partners = businesses.filter(b => !b.is_own);
  return `<h1>Настройки</h1><p class="sub">Проценты партнёров, валюта и доступы.</p>
  <form class="card" id="sform" style="max-width:680px"><label>Валюта<input name="currency" value="${esc(currency)}" maxlength="6"></label>
  ${partners.map(b => `<h3 style="margin-top:12px"><span class="dot" style="background:${colorOf(b.id)}"></span>${esc(b.name)}</h3>
  <div class="two"><label>Название<input name="${b.id}.name" value="${esc(b.name)}"></label><label>Процент партнёра от прибыли<input name="${b.id}.partner_pct" inputmode="decimal" value="${esc(b.partner_pct)}"></label></div>
  <div class="two"><label>Доставку обычно делает<select name="${b.id}.delivered_by_default"><option value="coral" ${b.delivered_by_default === 'coral' ? 'selected' : ''}>Coral</option><option value="partner" ${b.delivered_by_default === 'partner' ? 'selected' : ''}>Партнёр</option></select></label>
  <label>Деньги от клиента обычно получает<select name="${b.id}.paid_to_default"><option value="partner" ${b.paid_to_default === 'partner' ? 'selected' : ''}>Партнёр</option><option value="coral" ${b.paid_to_default === 'coral' ? 'selected' : ''}>Coral</option></select></label></div>`).join('')}
  <div class="row-btns"><button class="b acc" type="submit">Сохранить</button></div><p class="note" id="serr"></p></form>
  <h2>Пользователи</h2><p class="sub">Добавьте человека в Supabase (Authentication → Users → Add user), затем выберите здесь его роль и магазин.</p>
  <div class="scroll"><table><thead><tr><th>Email</th><th>Роль</th><th>Магазин партнёра</th></tr></thead><tbody>
  ${profiles.map(p => `<tr><td>${esc(p.email)}</td><td><select data-prof="${esc(p.id)}" data-f="role" ${p.id === me.id ? 'disabled' : ''}><option value="partner" ${p.role === 'partner' ? 'selected' : ''}>Партнёр</option><option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Суперадмин</option></select></td>
  <td><select data-prof="${esc(p.id)}" data-f="business_id"><option value="">—</option>${partners.map(b => `<option value="${esc(b.id)}" ${p.business_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></td></tr>`).join('')}
  </tbody></table></div>`;
}
function preview(f) {
  const pv = $('pv'); if (!pv) return; const b = BIZ(f.dataset.biz), o = Object.fromEntries(new FormData(f)), c = calcOrder(o, b);
  pv.innerHTML = `Прибыль: <b>${money(c.profit)}</b>` + (b.is_own ? '' : ` · Coral: <b>${money(c.mine)}</b> · ${esc(b.name)}: <b>${money(c.theirs)}</b>`);
}

/* ---------------- events ---------------- */
const fail = (el, e) => { if ($(el)) $(el).textContent = 'Не удалось сохранить: ' + (e?.message || 'ошибка') };
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, fd = Object.fromEntries(new FormData(f));
  if (f.id === 'lform') {
    const { error } = await sb.auth.signInWithPassword({ email: fd.email, password: fd.password });
    msg = error ? 'Неверный email или пароль.' : ''; if (error) render(); return;
  }
  if (demo) return;
  if (f.id === 'oform') {
    const b = BIZ(f.dataset.biz);
    const body = { business_id: b.id, date: fd.date, client: fd.client || '', total: num(fd.total), cost: num(fd.cost), delivery: num(fd.delivery), note: fd.note || '', updated_at: new Date().toISOString() };
    if (b.is_own) { body.phone = fd.phone || ''; body.status = fd.status || 'done' } else { body.delivered_by = fd.delivered_by; body.paid_to = fd.paid_to }
    const r = editId ? await sb.from('orders').update(body).eq('id', editId) : await sb.from('orders').insert(body);
    if (r.error) return fail('ferr', r.error);
    editId = null; if (fd.date) { const [y, mo] = fd.date.split('-').map(Number); ym = y * 12 + mo - 1 }
    await loadAll(); render();
  } else if (f.id === 'eform') {
    const r = await sb.from('expenses').insert({ business_id: f.dataset.biz, month: mk(ym), category: fd.category, amount: num(fd.amount), note: fd.note || '' });
    if (r.error) return fail('eerr', r.error); await loadAll(); render();
  } else if (f.id === 'sform') {
    const c = await sb.from('settings').update({ currency: (fd.currency || '').trim() || 'AED' }).eq('id', 1);
    if (c.error) return fail('serr', c.error);
    for (const b of businesses.filter(x => !x.is_own)) {
      const r = await sb.from('businesses').update({ name: fd[b.id + '.name'] || b.name, partner_pct: Math.min(100, Math.max(0, num(fd[b.id + '.partner_pct']))), delivered_by_default: fd[b.id + '.delivered_by_default'], paid_to_default: fd[b.id + '.paid_to_default'] }).eq('id', b.id);
      if (r.error) return fail('serr', r.error);
    }
    await loadAll(); render(); if ($('serr')) $('serr').textContent = 'Сохранено.';
  }
});
document.addEventListener('change', async e => {
  const s = e.target.closest('select[data-prof]'); if (!s) return;
  const r = await sb.from('profiles').update({ [s.dataset.f]: s.value || null }).eq('id', s.dataset.prof);
  if (r.error) alert('Не удалось сохранить: ' + r.error.message); await loadAll(); render();
});
document.addEventListener('click', async e => {
  if (e.target.id === 'logout') { await sb.auth.signOut(); return }
  const row = e.target.closest('tr.row'); if (row) { editId = row.dataset.id; render(); $('oform')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
  const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act;
  if (act === 'demo-on') { buildDemo(); demo = true; render() }
  else if (act === 'demo-off') { demo = false; editId = null; render() }
  else if (act === 'cancel') { editId = null; render() }
  else if (act === 'del' || act === 'edel') {
    if (demo) return; if (a.dataset.confirm !== '1') { a.dataset.confirm = '1'; a.textContent = 'Точно удалить?'; return }
    const r = await sb.from(act === 'del' ? 'orders' : 'expenses').delete().eq('id', a.dataset.id);
    if (!r.error) { editId = null; await loadAll(); render() }
  } else if (act === 'copy') { try { await navigator.clipboard.writeText(reportText(BIZ(a.dataset.biz))); a.textContent = 'Скопировано' } catch (err) { a.textContent = 'Не удалось скопировать' } }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr.row')) e.target.click() });
$('mPrev').addEventListener('click', () => { ym--; editId = null; render() });
$('mNext').addEventListener('click', () => { ym++; editId = null; render() });
addEventListener('hashchange', () => { editId = null; q = ''; render() });

/* ---------------- start ---------------- */
async function onSession(session) {
  me = session?.user || null; profile = null;
  if (me) {
    const p = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle(); profile = p.data;
    try { await loadAll() } catch (err) { $('app').innerHTML = `<div class="banner">Не удалось загрузить данные: ${esc(err.message)}</div>`; return }
    subscribe();
  }
  render();
}
if (sb) {
  const { data } = await sb.auth.getSession(); await onSession(data.session);
  sb.auth.onAuthStateChange((ev, session) => { if ((ev === 'SIGNED_IN' && session?.user?.id !== me?.id) || ev === 'SIGNED_OUT') setTimeout(() => onSession(session), 0) });
} else render();
