import './style.css';
import { createClient } from '@supabase/supabase-js';
import { num, calcOrder, sumPeriod, ds, pd, addDays, daysBetween } from './calc.js';
import { OCCASIONS, CATEGORIES, occName, catName, YEARLY, occOf, isGuessed, nextAnniversary, upcomingHolidays, holidays } from './occasions.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb = URL_ && KEY ? createClient(URL_, KEY) : null;

const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MGEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MSHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const WD = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const PALETTE = ['var(--s1)','var(--s2)','var(--s3)','var(--s4)'];
const COSTCATS = ['Аренда','Зарплата флориста','Зарплата администратора','Упаковка и расходники','Реклама','Другое'];
const KINDS = [['day','День'],['week','Неделя'],['month','Месяц'],['quarter','Квартал'],['year','Год'],['all','Всё время'],['custom','Период']];
const METRICS = [['mine','Ваша прибыль'],['total','Оборот'],['profit','Чистая прибыль'],['n','Заказы']];
const ST = { new: 'Новый', work: 'В работе', done: 'Выполнен' };

let me = null, profile = null, businesses = [], orders = [], expenses = [], profiles = [], payments = [], goals = [], purchases = [], currency = '£';
let demo = false, DEMO = null, editId = null, msg = '';
const store = { get(k, d) { try { const v = localStorage.getItem('crm.' + k); return v ? JSON.parse(v) : d } catch (e) { return d } }, set(k, v) { try { localStorage.setItem('crm.' + k, JSON.stringify(v)) } catch (e) {} } };
let P = store.get('period', null) || { kind: 'month', anchor: ds(new Date()) };
let metric = store.get('metric', 'mine');
let cmp = store.get('cmp', 'prev'), costAlert = 50, remDays = store.get('remDays', 14);
let F = { q: '', status: '', deliv: '', paid: '', occ: '', cat: '', hi: false, flag: false, sort: 'date', dir: -1, limit: 50 };
let C = { q: '', biz: '', st: '', sort: 't', dir: -1, limit: 50 };

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const PREFIX = ['£', '$', '€'];
const fmt = (v, cur) => PREFIX.includes(cur) ? (v < 0 ? '−' : '') + cur + nf.format(Math.abs(Math.round(v))) : nf.format(Math.round(v)) + ' ' + cur;
const money = v => esc(fmt(v, currency));
const isAdmin = () => profile?.role === 'admin';
const role = () => profile?.role || '';
const seeMoney = () => isAdmin() || role() === 'partner';
const SOURCES = [['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['site', 'Сайт'], ['kommo', 'Kommo'], ['phone', 'Телефон'], ['walkin', 'С улицы'], ['partner', 'Через партнёра'], ['other', 'Другое']];
const srcName = k => (SOURCES.find(x => x[0] === k) || [, 'Не указан'])[1];
const outward = pc => String(pc || '').toUpperCase().replace(/\s+/g, ' ').trim().split(' ')[0].replace(/[^A-Z0-9]/g, '');
const D = () => demo ? DEMO : { orders, expenses };
const BIZ = id => businesses.find(b => b.id === id);
const colorOf = id => { const i = businesses.findIndex(b => b.id === id); return PALETTE[i % PALETTE.length] };
const today = () => ds(new Date());
const dOf = o => String(o.date || '').slice(0, 10);
const visibleBiz = () => isAdmin() ? businesses : businesses.filter(b => b.id === profile?.business_id);

/* ---------------- periods ---------------- */
function range(p = P) {
  const a = pd(p.anchor || today());
  if (p.kind === 'day') return [ds(a), ds(a)];
  if (p.kind === 'week') { const s = new Date(a); s.setDate(a.getDate() - (a.getDay() + 6) % 7); const f = ds(s); return [f, addDays(f, 6)] }
  if (p.kind === 'month') return [ds(new Date(a.getFullYear(), a.getMonth(), 1)), ds(new Date(a.getFullYear(), a.getMonth() + 1, 0))];
  if (p.kind === 'quarter') { const q = Math.floor(a.getMonth() / 3) * 3; return [ds(new Date(a.getFullYear(), q, 1)), ds(new Date(a.getFullYear(), q + 3, 0))] }
  if (p.kind === 'year') return [a.getFullYear() + '-01-01', a.getFullYear() + '-12-31'];
  if (p.kind === 'custom') return [p.from || today(), p.to || today()];
  const ds_ = D().orders.map(dOf).filter(Boolean).sort();
  return [ds_[0] || today(), ds_[ds_.length - 1] > today() ? ds_[ds_.length - 1] : today()];
}
function shifted(p, dir) {
  const a = pd(p.anchor || today());
  if (p.kind === 'day') a.setDate(a.getDate() + dir);
  else if (p.kind === 'week') a.setDate(a.getDate() + 7 * dir);
  else if (p.kind === 'month') { a.setDate(1); a.setMonth(a.getMonth() + dir) }
  else if (p.kind === 'quarter') { a.setDate(1); a.setMonth(a.getMonth() + 3 * dir) }
  else if (p.kind === 'year') { a.setDate(1); a.setFullYear(a.getFullYear() + dir) }
  else if (p.kind === 'custom') { const [f, t] = range(p), n = daysBetween(f, t) * dir; return { ...p, from: addDays(f, n), to: addDays(t, n) } }
  return { ...p, anchor: ds(a) };
}
const yearAgo = s => { const d = pd(s); d.setFullYear(d.getFullYear() - 1); return ds(d) };
const prevRange = () => { if (P.kind === 'all') return null; if (cmp === 'year') { const [f, t] = range(); return [yearAgo(f), yearAgo(t)] } return range(shifted(P, -1)) };
const cmpText = () => cmp === 'year' ? 'к прошлому году' : 'к прошлому периоду';
const hiCost = o => num(o.total) > 0 && num(o.cost) / num(o.total) * 100 > costAlert;
function label(p = P) {
  const [f, t] = range(p), a = pd(f), b = pd(t);
  if (p.kind === 'day') return a.getDate() + ' ' + MGEN[a.getMonth()] + ' ' + a.getFullYear();
  if (p.kind === 'month') return MONTHS[a.getMonth()] + ' ' + a.getFullYear();
  if (p.kind === 'quarter') return (Math.floor(a.getMonth() / 3) + 1) + ' квартал ' + a.getFullYear();
  if (p.kind === 'year') return String(a.getFullYear());
  const s = x => x.getDate() + ' ' + MGEN[x.getMonth()] + (x.getFullYear() !== b.getFullYear() ? ' ' + x.getFullYear() : '');
  return (p.kind === 'all' ? 'Всё время: ' : '') + s(a) + ' — ' + s(b) + ' ' + b.getFullYear();
}
const setP = np => { P = np; store.set('period', P); editId = null; F.limit = 50; C.limit = 50; render() };
const inR = (o, [f, t]) => { const d = dOf(o); return d >= f && d <= t };
const sumR = (b, r) => r ? sumPeriod(D().orders, b, r[0], r[1], D().expenses) : null;

function periodBar() {
  const [f, t] = range();
  return `<div class="pbar"><div class="seg" role="group" aria-label="Период">${KINDS.map(([k, n]) => `<button data-kind="${k}" class="${P.kind === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="pnav">${P.kind === 'all' ? '' : `<button data-act="prev" aria-label="Назад">‹</button>`}<b>${esc(label())}</b>${P.kind === 'all' ? '' : `<button data-act="next" aria-label="Вперёд">›</button>`}
  ${P.kind !== 'all' ? `<button class="b ghost sm" data-act="now">Сейчас</button>` : ''}</div>
  ${P.kind !== 'all' ? `<label class="chk">Сравнить с <select id="cmpSel" class="fsel"><option value="prev" ${cmp === 'prev' ? 'selected' : ''}>прошлым периодом</option><option value="year" ${cmp === 'year' ? 'selected' : ''}>тем же периодом год назад</option></select></label>` : ''}
  ${P.kind === 'custom' ? `<div class="pcustom"><label>С<input type="date" id="pFrom" value="${f}"></label><label>По<input type="date" id="pTo" value="${t}"></label></div>` : ''}</div>`;
}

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
  const [b, o, s] = await Promise.all([sb.from('businesses').select('*').order('sort'), fetchAll('orders'), sb.from('settings').select('*').maybeSingle()]);
  if (b.error) throw b.error;
  businesses = b.data; orders = o; currency = s.data?.currency || '£'; costAlert = num(s.data?.cost_alert_pct) || 50;
  const safe = async (t, o) => { try { return await fetchAll(t, o) } catch (e) { return [] } };
  if (isAdmin()) { expenses = await fetchAll('expenses'); const p = await sb.from('profiles').select('*').order('created_at'); profiles = p.data || []; goals = await safe('goals', 'month') }
  if (isAdmin() || role() === 'partner') payments = await safe('payments');
  if (isAdmin() || role() === 'staff') purchases = await safe('purchases');
}
let reloadT = null, subscribed = false;
function subscribe() {
  if (subscribed) return; subscribed = true;
  sb.channel('crm').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, soon).on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, soon).on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, soon).on('postgres_changes', { event: '*', schema: 'public', table: 'purchases' }, soon).subscribe();
}
function soon() { clearTimeout(reloadT); reloadT = setTimeout(async () => { await loadAll(); rerender() }, 400) }
const rerender = () => { const a = document.activeElement; if (a?.closest?.('form') || a?.matches?.('input,select')) return; render() };

/* ---------------- demo ---------------- */
function buildDemo() {
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const names = ['Анна','Мария','Ольга','Sara','Fatima','Елена','Lina','Нора','Дарья','Aisha'];
  const o = [], e = [], now = new Date();
  for (let i = 11; i >= 0; i--) {
    const y = now.getFullYear(), m0 = now.getMonth() - i, first = new Date(y, m0, 1), grow = 1 + (11 - i) * .05, mm = ds(first).slice(0, 7);
    for (const b of businesses) {
      const n = Math.round((b.is_own ? 26 + r() * 10 : 5 + r() * 8) * grow);
      for (let j = 0; j < n; j++) {
        const total = Math.round(40 + r() * 160), cost = Math.round(total * (.32 + r() * .12)), del = r() < .6 ? Math.round(8 + r() * 10) : 0;
        o.push({ id: 'd' + o.length, business_id: b.id, date: ds(new Date(y, m0, 1 + Math.floor(r() * 27))), client: names[Math.floor(r() * names.length)], total, cost, delivery: del, delivered_by: b.delivered_by_default, paid_to: b.paid_to_default, status: 'done', note: '' });
      }
    }
    for (const [cat, amount] of [['Аренда', 2500], ['Зарплата флориста', 2200], ['Зарплата администратора', 1800]]) e.push({ id: 'e' + e.length, business_id: 'coral', month: mm, category: cat, amount, note: '' });
  }
  DEMO = { orders: o, expenses: e };
}

/* ---------------- views ---------------- */
function views() {
  if (role() === 'florist') return [['today', 'Заказы на сегодня']];
  if (role() === 'staff') return [['today', 'Сегодня'], ...visibleBiz().map(b => [b.id, b.name]), ['reminders', 'Напоминания']];
  if (!isAdmin()) return [...visibleBiz().map(b => [b.id, b.name]), ['reminders', 'Напоминания']];
  return [['dashboard', 'Дашборд'], ...businesses.map(b => [b.id, b.name]), ['clients', 'Клиенты'], ['reminders', 'Напоминания'], ['settings', 'Настройки']];
}
const view = () => { const h = location.hash.slice(1), v = views(); return v.some(x => x[0] === h) ? h : v[0]?.[0] };

function render() {
  const app = $('app');
  $('who').innerHTML = me ? `<span>${esc(me.email)}${({ admin: ' · суперадмин', staff: ' · администратор', florist: ' · флорист' })[role()] || ''}</span><button id="logout">Выйти</button>` : '';
  if (!sb) { app.innerHTML = `<div class="banner">Не заданы VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY. Смотрите README.</div>`; return }
  if (!me) { $('nav').innerHTML = ''; app.innerHTML = loginView(); return }
  const v = view();
  if (!v) { $('nav').innerHTML = ''; app.innerHTML = `<div class="login"><h1>Почти готово</h1><p class="sub">Ваш аккаунт ещё не привязан к магазину. Попросите администратора привязать его в настройках.</p></div>`; return }
  $('nav').innerHTML = views().map(([k, t]) => `<a href="#${esc(k)}" class="${k === v ? 'on' : ''}">${esc(t)}</a>`).join('');
  const b = BIZ(v), sy = scrollY;
  app.innerHTML = banner() + (v === 'settings' || v === 'reminders' || v === 'today' ? '' : periodBar()) + (v === 'dashboard' ? dash() : v === 'settings' ? settingsView() : v === 'clients' ? clientsView() : v === 'reminders' ? remindersView() : v === 'today' ? todayView() : b?.is_own ? ownView(b) : partnerView(b));
  drawCharts();
  const f = $('oform'); if (f) { preview(f); f.addEventListener('input', () => preview(f)) }
  scrollTo(0, sy);
}
function loginView() {
  return `<form class="card login" id="lform"><h1>Вход</h1><label>Email<input type="email" name="email" autocomplete="username" required></label>
  <label>Пароль<input type="password" name="password" autocomplete="current-password" required></label><button class="b acc" type="submit">Войти</button><p class="note" id="lerr">${esc(msg)}</p></form>`;
}
function banner() {
  if (demo) return `<div class="banner"><span><b>Режим примера.</b> Цифры выдуманы и нигде не сохраняются.</span><button class="b ghost" data-act="demo-off">Выйти из примера</button></div>`;
  if (isAdmin() && !orders.length) return `<div class="banner"><span>Пока нет ни одного заказа. Добавьте первый или посмотрите пример.</span><button class="b acc" data-act="demo-on">Показать пример</button></div>`;
  return '';
}
const delta = (a, b, inv) => { if (b == null || !b) return P.kind === 'all' ? '' : `<small>нет данных ${cmp === 'year' ? 'за прошлый год' : 'за прошлый период'}</small>`; const p = (a - b) / Math.abs(b) * 100, good = inv ? p <= 0 : p >= 0; return `<small class="${good ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% ${cmpText()}</small>` };
const kpi = (title, val, prev, extra = '', hi = false) => `<div class="kpi ${hi ? 'hi' : ''}"><span>${title}</span><b>${val}</b>${prev ?? ''}${extra}</div>`;
function settleText(v, b) { if (Math.abs(v) < .5) return '0'; return v > 0 ? `<span class="up">${esc(b.name)} → Coral ${money(v)}</span>` : `<span class="down">Coral → ${esc(b.name)} ${money(-v)}</span>` }
const tot = (rows, f) => rows.reduce((a, [, s]) => a + (s ? s[f] : 0), 0);

/* ---------- time buckets for charts ---------- */
function buckets([f, t]) {
  const n = daysBetween(f, t), out = [];
  if (n <= 45) { for (let d = f; d <= t; d = addDays(d, 1)) { const x = pd(d); out.push({ f: d, t: d, l: String(x.getDate()), tip: x.getDate() + ' ' + MGEN[x.getMonth()] }) } return { g: 'день', list: out } }
  if (n <= 200) { let d = f; while (d <= t) { const x = pd(d), e = addDays(d, 6 - (x.getDay() + 6) % 7), end = e > t ? t : e; out.push({ f: d, t: end, l: x.getDate() + ' ' + MSHORT[x.getMonth()], tip: 'Неделя с ' + x.getDate() + ' ' + MGEN[x.getMonth()] }); d = addDays(end, 1) } return { g: 'неделя', list: out } }
  let x = pd(f); x = new Date(x.getFullYear(), x.getMonth(), 1);
  while (ds(x) <= t) { const a = ds(x), e = ds(new Date(x.getFullYear(), x.getMonth() + 1, 0)); out.push({ f: a < f ? f : a, t: e > t ? t : e, l: MSHORT[x.getMonth()] + (x.getMonth() === 0 || out.length === 0 ? ' ' + String(x.getFullYear()).slice(2) : ''), tip: MONTHS[x.getMonth()] + ' ' + x.getFullYear() }); x = new Date(x.getFullYear(), x.getMonth() + 1, 1) }
  return { g: 'месяц', list: out };
}
let charts = [];
function chartBox(id, bizList, title) {
  const r = range(), B = buckets(r), m = metric;
  const series = B.list.map(k => ({ ...k, vals: bizList.map(b => { const s = sumPeriod(D().orders, b, k.f, k.t, D().expenses); return Math.max(0, s[m]) }) }));
  charts.push({ id, series, bizList, m });
  const mt = METRICS.find(x => x[0] === m)[1];
  return `<div class="chart"><div class="chead"><b>${esc(title || mt)}</b><span class="note">по ${B.g === 'неделя' ? 'неделям' : B.g === 'день' ? 'дням' : 'месяцам'}</span>
  <div class="seg sm" role="group" aria-label="Показатель">${METRICS.map(([k, n]) => `<button data-metric="${k}" class="${m === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  ${bizList.length > 1 ? `<div class="legend">${bizList.map(b => `<span><i style="background:${colorOf(b.id)}"></i>${esc(b.name)}</span>`).join('')}</div>` : ''}
  <svg id="${id}" role="img" aria-label="${esc(mt)} по периодам"></svg>
  <details><summary>Показать таблицей</summary><div class="scroll"><table><thead><tr><th>Период</th>${bizList.map(b => `<th class="n">${esc(b.name)}</th>`).join('')}<th class="n">Итого</th></tr></thead><tbody>${series.map(r => `<tr><td>${esc(r.tip)}</td>${r.vals.map(x => `<td class="n">${m === 'n' ? x : money(x)}</td>`).join('')}<td class="n">${m === 'n' ? r.vals.reduce((a, b) => a + b, 0) : money(r.vals.reduce((a, b) => a + b, 0))}</td></tr>`).join('')}</tbody></table></div></details></div>`;
}
const ROs = [];
function drawCharts() {
  while (ROs.length) ROs.pop().disconnect();
  for (const c of charts) { const svg = $(c.id); if (!svg) continue; const ro = new ResizeObserver(() => drawOne(svg, c)); ro.observe(svg); ROs.push(ro) }
  charts = [];
}
function drawOne(svg, c) {
  const W = svg.clientWidth || 600, H = 280, L = 60, R = 8, T = 12, Bm = 28, s = c.series, isN = c.m === 'n';
  const max = Math.max(1, ...s.map(r => r.vals.reduce((a, b) => a + b, 0)));
  const step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step;
  const y = v => T + (H - T - Bm) * (1 - v / top), bw = (W - L - R) / s.length, w = Math.max(2, Math.min(44, bw * .66));
  const every = Math.ceil(s.length / Math.max(1, Math.floor((W - L) / 46)));
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = top * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${isN ? nf.format(v) : esc(fmt(v, currency))}</text>` }
  s.forEach((r, i) => {
    const x = L + bw * i + (bw - w) / 2; let acc = 0;
    r.vals.forEach((v, j) => { if (v <= 0) return; const y1 = y(acc), y2 = y(acc + v), h = Math.max(0, y1 - y2 - (acc > 0 ? 2 : 0)); acc += v; const last = r.vals.slice(j + 1).every(z => z <= 0); g += `<rect x="${x}" y="${y2}" width="${w}" height="${h}" rx="${last ? Math.min(4, w / 2) : 1}" fill="${colorOf(c.bizList[j].id)}"/>` });
    if (i % every === 0) g += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--mute)">${esc(r.l)}</text>`;
    g += `<rect class="hit" data-i="${i}" x="${L + bw * i}" y="${T}" width="${bw}" height="${H - T - Bm}" fill="transparent"/>`;
  });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
  const tip = $('tip'), f = v => isN ? nf.format(v) : money(v);
  svg.querySelectorAll('.hit').forEach(h => {
    h.addEventListener('mousemove', e => { const r = s[+h.dataset.i];
      tip.innerHTML = `<b>${esc(r.tip)}</b><br>` + (c.bizList.length > 1 ? c.bizList.map((b, j) => `<i style="background:${colorOf(b.id)}"></i>${esc(b.name)}: ${f(r.vals[j])}`).join('<br>') + '<br>' : '') + `<b>Итого: ${f(r.vals.reduce((a, b) => a + b, 0))}</b><br><span style="opacity:.7">Нажмите, чтобы открыть этот период</span>`;
      tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, innerWidth - 220) + scrollX + 'px'; tip.style.top = e.clientY + scrollY + 14 + 'px' });
    h.addEventListener('mouseleave', () => tip.style.display = 'none');
    h.addEventListener('click', () => { tip.style.display = 'none'; const r = s[+h.dataset.i]; const x = pd(r.f), mEnd = ds(new Date(x.getFullYear(), x.getMonth() + 1, 0));
      setP(r.f === r.t ? { kind: 'day', anchor: r.f } : (x.getDate() === 1 && r.t === mEnd) ? { kind: 'month', anchor: r.f } : (daysBetween(r.f, r.t) === 7 && x.getDay() === 1) ? { kind: 'week', anchor: r.f } : { kind: 'custom', from: r.f, to: r.t }) });
  });
}

/* ---------- dashboard ---------- */
function dash() {
  const r = range(), pr = prevRange(), rows = businesses.map(b => [b, sumR(b, r)]), prev = pr ? businesses.map(b => [b, sumR(b, pr)]) : null;
  const T = f => tot(rows, f), Pv = f => prev ? tot(prev, f) : null;
  const mine = T('mine'), rev = T('total'), n = T('n'), net = T('profit') - T('exp'), days = daysBetween(r[0], r[1] < today() ? r[1] : (r[0] > today() ? r[1] : today()));
  const os = D().orders.filter(o => inR(o, r));
  return `<h1>${esc(label())}: ваша прибыль ${money(mine)}</h1>
  <p class="sub">Свой магазин после расходов плюс ваша доля от партнёров. Сравнение с предыдущим таким же периодом.</p>
  <div class="kpis">
    ${kpi('Ваша прибыль', money(mine), delta(mine, Pv('mine')), '', true)}
    ${kpi('Оборот всех магазинов', money(rev), delta(rev, Pv('total')))}
    ${kpi('Чистая прибыль всех магазинов', money(net), delta(net, prev ? Pv('profit') - Pv('exp') : null), '<small>до деления, после расходов Coral</small>')}
    ${kpi('Заказов', nf.format(n), delta(n, Pv('n')))}
    ${kpi('Средний чек', money(n ? rev / n : 0), delta(n ? rev / n : 0, prev && Pv('n') ? Pv('total') / Pv('n') : null))}
    ${kpi('Маржа', (rev ? Math.round(T('profit') / rev * 100) : 0) + '%', '', '<small>прибыль от оборота</small>')}
    ${kpi('Заказов в день', (n / Math.max(1, days)).toFixed(1).replace('.', ','), '', `<small>за ${days} дн.</small>`)}
    ${kpi('С доставкой', (n ? Math.round(T('deliveries') / n * 100) : 0) + '%', '', `<small>доставка всего ${money(T('del'))}</small>`)}
  </div>
  ${goalBlock(r)}
  ${chartBox('ch-main', businesses)}
  <h2>Сводка по магазинам</h2>
  <div class="scroll"><table><thead><tr><th>Магазин</th><th class="n">Заказов</th><th class="n">Оборот</th><th class="n">Ср. чек</th><th class="n">Кост</th><th class="n">Доставка</th><th class="n">Прибыль</th><th class="n">Ваша доля</th><th class="n">Изм.</th><th class="n">Расчёт</th></tr></thead><tbody>
  ${rows.map(([b, s], i) => `<tr><td><a href="#${esc(b.id)}"><span class="dot" style="background:${colorOf(b.id)}"></span>${esc(b.name)}</a></td><td class="n">${s.n}</td><td class="n">${money(s.total)}</td><td class="n">${money(s.n ? s.total / s.n : 0)}</td><td class="n">${money(s.cost)}</td><td class="n">${money(s.del)}</td><td class="n">${money(s.profit)}</td><td class="n">${money(s.mine)}${b.is_own && s.exp ? `<br><span class="note">после расходов ${money(s.exp)}</span>` : ''}</td><td class="n">${prev && prev[i][1].mine ? delta(s.mine, prev[i][1].mine).replace(' ' + cmpText(), '') : '—'}</td><td class="n">${b.is_own ? '—' : settleText(s.settle, b)}</td></tr>`).join('')}
  <tr class="tot"><td>Итого</td><td class="n">${n}</td><td class="n">${money(rev)}</td><td class="n">${money(n ? rev / n : 0)}</td><td class="n">${money(T('cost'))}</td><td class="n">${money(T('del'))}</td><td class="n">${money(T('profit'))}</td><td class="n">${money(mine)}</td><td></td><td></td></tr>
  </tbody></table></div>
  ${partnerRating(r, pr)}${stats(rows, rev, os)}${analytics(os, pr)}${sourcesBlock(os)}${deliveryBlock(os)}`;
}
function bar(color, name, v, max, txt) { return `<div class="hb"><div class="hbl"><span>${color ? `<span class="dot" style="background:${color}"></span>` : ''}${esc(name)}</span><b>${txt}</b></div><div class="hbt"><div style="background:${color || 'var(--accent)'};width:${max ? Math.max(0, v / max * 100) : 0}%"></div></div></div>` }
function weekdays(os) {
  const w = Array.from({ length: 7 }, () => ({ n: 0, t: 0 }));
  for (const o of os) { const i = (pd(dOf(o)).getDay() + 6) % 7; w[i].n++; w[i].t += num(o.total) }
  const mx = Math.max(...w.map(x => x.t)), best = w.indexOf(w.find(x => x.t === mx));
  return `<div class="kpi"><span>Оборот по дням недели${mx ? ` · лучший день: ${WD[best]}` : ''}</span>${w.map((x, i) => bar(i === best ? 'var(--accent)' : 'var(--s2)', WD[i] + ' · ' + x.n + ' зак.', x.t, mx, money(x.t))).join('')}</div>`;
}
function topClients(os, k = 7) {
  const cl = {}; for (const o of os) { const c = String(o.client || '').trim(); if (!c) continue; cl[c] = cl[c] || { n: 0, t: 0 }; cl[c].n++; cl[c].t += num(o.total) }
  const top = Object.entries(cl).sort((a, b) => b[1].t - a[1].t).slice(0, k);
  return `<div class="kpi"><span>Топ клиентов по сумме</span>${top.length ? top.map(([c, v], i) => `<div class="row2"><span>${i + 1}. ${esc(c)} <span class="note">· ${v.n} зак.</span></span><b>${money(v.t)}</b></div>`).join('') : '<p class="note">Нет имён клиентов в заказах.</p>'}<p class="note"><a href="#clients">Все клиенты →</a></p></div>`;
}
function checkSizes(os) {
  const bands = [[0, 50], [50, 100], [100, 150], [150, 250], [250, 1e12]], cnt = bands.map(() => 0);
  for (const o of os) { const t = num(o.total); const i = bands.findIndex(([a, b]) => t >= a && t < b); if (i >= 0) cnt[i]++ }
  const mx = Math.max(...cnt), c = currency;
  return `<div class="kpi"><span>Заказы по сумме чека</span>${bands.map(([a, b], i) => bar('var(--s3)', b > 1e11 ? 'от ' + fmt(a, c) : fmt(a, c) + '–' + fmt(b, c), cnt[i], mx, cnt[i] + ' зак.')).join('')}</div>`;
}
function stats(rows, rev, os) {
  const avg = s => s.n ? s.total / s.n : 0, maxAvg = Math.max(...rows.map(([, s]) => avg(s)));
  return `<h2>Статистика за период</h2><div class="kpis wide">
  <div class="kpi"><span>Доля в обороте</span>${rows.map(([b, s]) => bar(colorOf(b.id), b.name, s.total, rev, (rev ? Math.round(s.total / rev * 100) : 0) + '%')).join('')}</div>
  <div class="kpi"><span>Средний чек по магазинам</span>${rows.map(([b, s]) => bar(colorOf(b.id), b.name, avg(s), maxAvg, money(avg(s)))).join('')}</div>
  <div class="kpi"><span>Кост цветов, % от оборота</span>${rows.map(([b, s]) => bar(colorOf(b.id), b.name, s.total ? s.cost / s.total * 100 : 0, 100, (s.total ? Math.round(s.cost / s.total * 100) : 0) + '%')).join('')}</div>
  ${weekdays(os)}${checkSizes(os)}${topClients(os)}</div>`;
}


/* ---------- аналитика: поводы, категории, пиковые дни, праздники ---------- */
function groupBy(os, keyFn) {
  const g = {};
  for (const o of os) { const b = BIZ(o.business_id); if (!b) continue; const k = keyFn(o) || ''; const c = calcOrder(o, b); const x = g[k] = g[k] || { n: 0, t: 0, cost: 0, p: 0, mine: 0 }; x.n++; x.t += c.total; x.cost += c.cost; x.p += c.profit; x.mine += c.mine }
  return Object.entries(g).sort((a, b) => b[1].mine - a[1].mine);
}
function analytics(os, pr) {
  const occ = groupBy(os, occOf), cat = groupBy(os, o => o.category), guessed = os.filter(isGuessed).length;
  const mxO = Math.max(1, ...occ.map(([, x]) => x.mine));
  const days = {}; for (const o of os) { const d = dOf(o); days[d] = days[d] || { n: 0, t: 0 }; days[d].n++; days[d].t += num(o.total) }
  const peaks = Object.entries(days).sort((a, b) => b[1].t - a[1].t).slice(0, 7);
  const hi = os.filter(hiCost);
  const td = today(), all = D().orders;
  const hol = upcomingHolidays(td, 3).map(h => {
    const ly = +h.date.slice(0, 4) - 1, lh = holidays(ly).find(x => x.key === h.key), f = addDays(lh.date, -lh.before);
    const last = all.filter(o => { const d = dOf(o); return d >= f && d <= lh.date });
    return { ...h, n: last.length, t: last.reduce((a, o) => a + num(o.total), 0), ly };
  });
  const dd = d => { const x = pd(d); return x.getDate() + ' ' + MGEN[x.getMonth()] };
  return `<h2>Поводы, букеты и сезон</h2><div class="kpis wide">
  <div class="kpi"><span>Ваша прибыль по поводам</span>${occ.map(([k, x]) => bar('var(--s1)', occName(k) + ' · ' + x.n + ' зак.', x.mine, mxO, money(x.mine))).join('')}
  ${guessed ? `<p class="note">${guessed} зак. без повода отнесены к празднику по дате. Укажите повод в заказе, чтобы было точнее.</p>` : ''}</div>
  <div class="kpi"><span>Маржа по категориям букетов</span>${cat.map(([k, x]) => `<div class="row2"><span>${esc(catName(k))} <span class="note">· ${x.n} зак. · ср. ${money(x.t / x.n)}</span></span><b class="${x.t && x.p / x.t * 100 < 100 - costAlert ? 'down' : ''}">${x.t ? Math.round(x.p / x.t * 100) : 0}%</b></div>`).join('')}
  ${cat.length === 1 && !cat[0][0] ? '<p class="note">Пока ни у одного заказа нет категории. Выберите её в форме заказа.</p>' : ''}</div>
  <div class="kpi"><span>Высокий кост (больше ${costAlert}% от чека)</span><b>${hi.length} зак.</b><small>${os.length ? Math.round(hi.length / os.length * 100) : 0}% заказов периода, переплата по косту ${money(hi.reduce((a, o) => a + num(o.cost) - num(o.total) * costAlert / 100, 0))}</small>
  ${hi.slice(0, 5).map(o => `<div class="row2"><span>${esc(dd(dOf(o)))} · ${esc(o.client || '—')} <span class="note">· ${esc(BIZ(o.business_id)?.name)}</span></span><b>${Math.round(num(o.cost) / num(o.total) * 100)}%</b></div>`).join('')}</div>
  <div class="kpi"><span>Пиковые дни периода</span>${peaks.length ? peaks.map(([d, x]) => `<div class="row2"><span>${esc(dd(d))} ${WD[(pd(d).getDay() + 6) % 7]} <span class="note">· ${x.n} зак.</span></span><b>${money(x.t)}</b></div>`).join('') : '<p class="note">Нет заказов.</p>'}</div>
  <div class="kpi"><span>Ближайшие праздники: что было год назад</span>${hol.map(h => `<div class="row2"><span><b>${esc(h.name)}</b>${h.key === 'mothers_day' ? ' · ' + esc(dd(h.date)) : ''}, через ${h.days} дн.<br><span class="note">в ${h.ly} за ${h.before + 1} дн. до праздника: ${h.n} зак.</span></span><b>${money(h.t)}</b></div>`).join('')}
  <p class="note">Планируйте флористов и закупку на рынке под эти дни.</p></div>
  </div>`;
}

/* ---------- напоминания ---------- */
function reminderList() {
  const td = today(), vis = new Set(visibleBiz().map(b => b.id)), out = new Map();
  const os = D().orders.filter(o => vis.has(o.business_id));
  const lastBy = {}; for (const o of os) { const k = String(o.client || '').trim().toLowerCase(); if (k && (!lastBy[k] || dOf(o) > lastBy[k])) lastBy[k] = dOf(o) }
  const add = (o, kind, date, days, why) => {
    const name = String(o.client || '').trim(); if (!name) return;
    const key = name.toLowerCase() + '|' + kind + '|' + date, prevIt = out.get(key);
    if (prevIt && dOf(prevIt.o) >= dOf(o)) return;
    out.set(key, { o, kind, date, days, why, done: o.reminded_year === +date.slice(0, 4), last: lastBy[name.toLowerCase()] });
  };
  for (const o of os) {
    const occ = o.occasion;
    if (YEARLY.includes(occ) || o.event_date) {
      const base = o.event_date || o.date; if (!base || dOf({ date: base }) > td) continue;
      const n = nextAnniversary(base, td); if (n.date.slice(0, 4) > String(base).slice(0, 4) && n.days <= remDays && n.days >= 0) add(o, occ || 'event', n.date, n.days, occName(occ) || 'Дата');
    }
  }
  for (const h of upcomingHolidays(td, 3)) {
    if (h.days > remDays) continue;
    const ly = +h.date.slice(0, 4) - 1;
    for (const o of os) { if (occOf(o) === h.key && dOf(o).startsWith(String(ly))) add(o, h.key, h.date, h.days, h.name + ' (заказывал в ' + ly + ')') }
  }
  return [...out.values()].sort((a, b) => a.done - b.done || a.days - b.days);
}
function remindersView() {
  const list = reminderList(), todo = list.filter(x => !x.done);
  const dd = d => { const x = pd(d); return x.getDate() + ' ' + MGEN[x.getMonth()] };
  return `<h1>Напоминания</h1><p class="sub">Кому написать в ближайшие дни: дни рождения и годовщины из прошлых заказов, а также клиенты, которые заказывали к этому празднику в прошлом году.</p>
  <div class="filters"><label class="chk">Показывать на <select id="remDays" class="fsel">${[7, 14, 30, 60].map(n => `<option value="${n}" ${remDays === n ? 'selected' : ''}>${n} дней</option>`).join('')}</select> вперёд</label></div>
  <div class="kpis">${kpi('Написать', todo.length, '', '', true)}${kpi('Уже сделано', list.length - todo.length)}${kpi('Средний прошлый заказ', money(list.length ? list.reduce((a, x) => a + num(x.o.total), 0) / list.length : 0))}</div>
  ${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Когда</th><th>Клиент</th><th>Повод</th><th>Прошлый заказ</th><th class="n">Сумма</th><th></th></tr></thead><tbody>
  ${list.map(x => `<tr class="${x.done ? 'muted' : ''}"><td><b>${x.days === 0 ? 'сегодня' : 'через ' + x.days + ' дн.'}</b><br><span class="note">${esc(dd(x.date))}</span></td><td>${esc(x.o.client)}${x.o.phone ? `<br><a href="tel:${esc(String(x.o.phone).replace(/[^+\d]/g, ''))}">${esc(x.o.phone)}</a>` : ''}${x.o.recipient ? `<br><span class="note">для: ${esc(x.o.recipient)}</span>` : ''}</td>
  <td>${esc(x.why)}</td><td>${esc(dd(dOf(x.o)) + ' ' + dOf(x.o).slice(0, 4))} <span class="note">· ${esc(BIZ(x.o.business_id)?.name)}${x.o.category ? ' · ' + esc(catName(x.o.category)) : ''}</span>${x.last && x.last > dOf(x.o) ? `<br><span class="note">последний заказ ${esc(dd(x.last))}</span>` : ''}</td>
  <td class="n">${money(num(x.o.total))}</td><td class="n">${x.done ? '<span class="pill">Сделано</span>' : `<button class="b ghost sm" data-act="remdone" data-id="${esc(x.o.id)}" data-y="${x.date.slice(0, 4)}">Написал ✓</button>`}</td></tr>`).join('')}
  </tbody></table></div>` : `<p class="empty">На ближайшие ${remDays} дней напоминаний нет. Чтобы они появлялись, указывайте в заказах повод «День рождения» или «Годовщина» и дату повода.</p>`}`;
}


/* ---------- 7. цель на месяц ---------- */
function goalBlock(r) {
  const td = today(), m = (P.kind === 'month' ? r[0] : td).slice(0, 7), g = goals.find(x => x.month === m) || { profit: 0, revenue: 0 };
  const f = m + '-01', y = +m.slice(0, 4), mo = +m.slice(5, 7), t = ds(new Date(y, mo, 0)), dim = daysBetween(f, t);
  const el = td < f ? 0 : td > t ? dim : daysBetween(f, td);
  const rows = businesses.map(b => sumPeriod(D().orders, b, f, t, D().expenses)), mine = rows.reduce((a, x) => a + x.mine, 0), rev = rows.reduce((a, x) => a + x.total, 0);
  // прогноз: заказы — по темпу, расходы — уже учтены за весь месяц
  const exp = rows.reduce((a, x) => a + x.exp, 0), fMine = el ? (mine + exp) / el * dim - exp : 0, fRev = el ? rev / el * dim : 0;
  const line = (name, val, goal, fc) => `<div class="hb"><div class="hbl"><span>${name}: <b>${money(val)}</b>${goal ? ` из ${money(goal)}` : ''}</span><b>${goal ? Math.round(val / goal * 100) + '%' : ''}</b></div><div class="hbt"><div style="background:var(--accent);width:${goal ? Math.min(100, val / goal * 100) : 0}%"></div></div><p class="note">Прогноз к концу месяца: ${money(fc)}${goal ? (fc >= goal ? ' — цель будет выполнена' : `, не хватит ${money(goal - fc)}`) : ''}</p></div>`;
  return `<div class="goal"><div class="chead"><b>Цель на ${MONTHS[mo - 1].toLowerCase()} ${y}</b><span class="note">прошло ${el} из ${dim} дн.</span>
  <form id="gform" class="ginline" data-m="${m}"><label>Прибыль<input name="profit" inputmode="decimal" value="${g.profit || ''}" placeholder="цель"></label><label>Оборот<input name="revenue" inputmode="decimal" value="${g.revenue || ''}" placeholder="цель"></label><button class="b ghost sm" type="submit">Сохранить цель</button></form></div>
  <div class="kpis wide">${line('Ваша прибыль', mine, num(g.profit), fMine)}${line('Оборот', rev, num(g.revenue), fRev)}</div></div>`;
}
/* ---------- 5. рейтинг партнёров ---------- */
function partnerRating(r, pr) {
  const ps = businesses.filter(b => !b.is_own); if (!ps.length) return '';
  const rows = ps.map(b => { const s = sumR(b, r), p = pr ? sumR(b, pr) : null; return { b, s, p, ppo: s.n ? s.mine / s.n : 0 } }).sort((a, b) => b.s.mine - a.s.mine);
  const all = rows.reduce((a, x) => a + Math.max(0, x.s.mine), 0);
  return `<h2>Рейтинг партнёров</h2><div class="scroll"><table><thead><tr><th>#</th><th>Партнёр</th><th class="n">Ваша прибыль</th><th class="n">Доля среди партнёров</th><th class="n">Ваша прибыль с заказа</th><th class="n">Средний чек</th><th class="n">Заказов</th><th class="n">Рост</th></tr></thead><tbody>
  ${rows.map((x, i) => `<tr><td>${i + 1}</td><td><a href="#${esc(x.b.id)}"><span class="dot" style="background:${colorOf(x.b.id)}"></span>${esc(x.b.name)}</a> <span class="note">${100 - num(x.b.partner_pct)}% ваши</span></td><td class="n"><b>${money(x.s.mine)}</b></td><td class="n">${all && x.s.mine > 0 ? Math.round(x.s.mine / all * 100) + '%' : '—'}</td><td class="n">${money(x.ppo)}</td><td class="n">${money(x.s.n ? x.s.total / x.s.n : 0)}</td><td class="n">${x.s.n}</td><td class="n">${x.p && x.p.mine ? delta(x.s.mine, x.p.mine).replace(' ' + cmpText(), '') : '—'}</td></tr>`).join('')}
  </tbody></table></div>`;
}
/* ---------- 8. источники ---------- */
function sourcesBlock(os) {
  const g = groupBy(os, o => o.source), mx = Math.max(1, ...g.map(([, x]) => x.mine));
  if (g.length === 1 && !g[0][0]) return `<h2>Источники заказов</h2><p class="note">Пока ни у одного заказа нет источника. Выбирайте его в форме заказа (Instagram, WhatsApp, сайт…), и здесь появится прибыль по каналам.</p>`;
  return `<h2>Источники заказов</h2><div class="kpis wide"><div class="kpi"><span>Ваша прибыль по каналам</span>${g.map(([k, x]) => bar('var(--s2)', srcName(k) + ' · ' + x.n + ' зак. · ср. ' + fmt(x.t / x.n, currency), x.mine, mx, money(x.mine))).join('')}</div></div>`;
}
/* ---------- 9. доставка по районам ---------- */
function deliveryBlock(os) {
  const del = os.filter(o => num(o.delivery) > 0), g = {};
  for (const o of del) { const k = outward(o.postcode) || '—'; const b = BIZ(o.business_id); const c = b ? calcOrder(o, b) : null; const x = g[k] = g[k] || { n: 0, d: 0, t: 0, p: 0 }; x.n++; x.d += num(o.delivery); x.t += num(o.total); x.p += c ? c.profit + c.del : 0 }
  const rows = Object.entries(g).sort((a, b) => b[1].n - a[1].n), D_ = del.reduce((a, o) => a + num(o.delivery), 0), P_ = rows.reduce((a, [, x]) => a + x.p, 0);
  if (!del.length) return '';
  return `<h2>Доставка</h2><div class="kpis">${kpi('Доставок', del.length, '', `<small>${os.length ? Math.round(del.length / os.length * 100) : 0}% заказов</small>`)}${kpi('Стоимость доставок', money(D_), '', `<small>в среднем ${money(D_ / del.length)}</small>`)}${kpi('Доставка съедает', (P_ ? Math.round(D_ / P_ * 100) : 0) + '%', '', '<small>прибыли до доставки</small>')}</div>
  ${rows.length > 1 || rows[0][0] !== '—' ? `<div class="scroll"><table><thead><tr><th>Район (индекс)</th><th class="n">Доставок</th><th class="n">Ср. доставка</th><th class="n">Ср. чек</th><th class="n">Доставка от прибыли</th></tr></thead><tbody>${rows.slice(0, 15).map(([k, x]) => `<tr><td>${k === '—' ? '<span class="note">индекс не указан</span>' : esc(k)}</td><td class="n">${x.n}</td><td class="n">${money(x.d / x.n)}</td><td class="n">${money(x.t / x.n)}</td><td class="n">${x.p ? Math.round(x.d / x.p * 100) : 0}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Указывайте почтовый индекс в заказах с доставкой, и здесь появится разбивка по районам Лондона.</p>'}`;
}
/* ---------- 6. взаиморасчёты ---------- */
function balanceOf(b, upTo = today()) {
  let settle = 0; for (const o of D().orders) if (o.business_id === b.id && dOf(o) <= upTo) settle += calcOrder(o, b).settle;
  let paid = 0; for (const x of payments) if (x.business_id === b.id && String(x.date) <= upTo) paid += x.direction === 'to_coral' ? num(x.amount) : -num(x.amount);
  return { settle, paid, bal: settle - paid };
}
function settlementBlock(b) {
  const { settle, paid, bal } = balanceOf(b), ps = payments.filter(x => x.business_id === b.id).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const dd = d => String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(2, 4);
  return `<h2>Взаиморасчёты за всё время</h2><div class="kpis">${kpi('Начислено по заказам', settleText(settle, b))}${kpi('Выплачено', paid >= 0 ? `${esc(b.name)} → Coral ${money(paid)}` : `Coral → ${esc(b.name)} ${money(-paid)}`)}${kpi('Остаток долга', settleText(bal, b), '', '<small>на сегодня</small>', true)}</div>
  <div class="grid2">${isAdmin() ? `<form class="card" id="payform" data-biz="${esc(b.id)}"><h3>Записать выплату</h3><div class="two"><label>Дата<input type="date" name="date" value="${today()}" required></label><label>Сумма<input name="amount" inputmode="decimal" required></label></div>
  <label>Кто кому<select name="direction"><option value="to_coral">${esc(b.name)} → Coral</option><option value="to_partner">Coral → ${esc(b.name)}</option></select></label><label>Заметка<input name="note" placeholder="например, за ноябрь"></label>
  <button class="b" type="submit">Записать</button><p class="note" id="payerr"></p></form>` : '<div></div>'}
  <div>${ps.length ? `<div class="scroll"><table><thead><tr><th>Дата</th><th>Кто кому</th><th>Заметка</th><th class="n">Сумма</th>${isAdmin() ? '<th></th>' : ''}</tr></thead><tbody>${ps.map(x => `<tr><td>${dd(x.date)}</td><td>${x.direction === 'to_coral' ? esc(b.name) + ' → Coral' : 'Coral → ' + esc(b.name)}</td><td>${esc(x.note)}</td><td class="n">${money(num(x.amount))}</td>${isAdmin() ? `<td class="n"><button class="b ghost sm" data-act="paydel" data-id="${esc(x.id)}" aria-label="Удалить выплату">✕</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="empty">Выплат пока не записано.</p>'}
  <button class="b ghost" data-act="act" data-biz="${esc(b.id)}">Акт сверки за период (печать / PDF)</button></div></div>`;
}
function printAct(b) {
  const r = range(), s = sumR(b, r), os = D().orders.filter(o => o.business_id === b.id && inR(o, r)).sort((x, y) => dOf(x).localeCompare(dOf(y)));
  const ps = payments.filter(x => x.business_id === b.id && String(x.date) >= r[0] && String(x.date) <= r[1]);
  const open_ = balanceOf(b, addDays(r[0], -1)).bal, close_ = balanceOf(b, r[1]).bal, f = v => esc(fmt(v, currency)), pp = num(b.partner_pct);
  const side = v => Math.abs(v) < .5 ? '0' : v > 0 ? `${esc(b.name)} должен Coral ${f(v)}` : `Coral должен ${esc(b.name)} ${f(-v)}`;
  const w = window.open('', '_blank'); if (!w) return;
  w.document.write(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Акт сверки ${esc(b.name)} ${esc(label())}</title><style>body{font:13px/1.45 system-ui,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left}td.n,th.n{text-align:right}.tot td{font-weight:700}.sig{display:flex;gap:60px;margin-top:40px}.sig div{flex:1;border-top:1px solid #000;padding-top:4px}</style></head><body>
  <h1>Акт сверки взаиморасчётов</h1><p>Coral Flowers и ${esc(b.name)} · период: ${esc(label())} · деление прибыли ${pp}% / ${100 - pp}%</p>
  <p><b>Сальдо на начало периода:</b> ${side(open_)}</p>
  <table><thead><tr><th>Дата</th><th>Клиент</th><th class="n">Total</th><th class="n">Кост</th><th class="n">Доставка</th><th class="n">Прибыль</th><th class="n">Доля Coral</th><th class="n">К расчёту</th></tr></thead><tbody>
  ${os.map(o => { const c = calcOrder(o, b); return `<tr><td>${esc(dOf(o))}</td><td>${esc(o.client || '')}</td><td class="n">${f(c.total)}</td><td class="n">${f(c.cost)}</td><td class="n">${f(c.del)}</td><td class="n">${f(c.profit)}</td><td class="n">${f(c.mine)}</td><td class="n">${f(c.settle)}</td></tr>` }).join('')}
  <tr class="tot"><td>Итого</td><td>${s.n} зак.</td><td class="n">${f(s.total)}</td><td class="n">${f(s.cost)}</td><td class="n">${f(s.del)}</td><td class="n">${f(s.profit)}</td><td class="n">${f(s.mine)}</td><td class="n">${f(s.settle)}</td></tr></tbody></table>
  ${ps.length ? `<p><b>Выплаты за период:</b></p><table><tbody>${ps.map(x => `<tr><td>${esc(String(x.date))}</td><td>${x.direction === 'to_coral' ? esc(b.name) + ' → Coral' : 'Coral → ' + esc(b.name)}</td><td>${esc(x.note || '')}</td><td class="n">${f(num(x.amount))}</td></tr>`).join('')}</tbody></table>` : '<p>Выплат за период не было.</p>'}
  <p><b>Сальдо на конец периода:</b> ${side(close_)}</p>
  <div class="sig"><div>Coral Flowers</div><div>${esc(b.name)}</div></div><script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
/* ---------- 10. закупки на рынке ---------- */
function purchasesBlock(b) {
  const r = range(), ps = purchases.filter(x => x.business_id === b.id && String(x.date) >= r[0] && String(x.date) <= r[1]).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const os = D().orders.filter(o => o.business_id === b.id && inR(o, r)), byDay = {};
  for (const o of os) { const d = dOf(o); byDay[d] = byDay[d] || { rev: 0, cost: 0, del: 0, buy: 0 }; byDay[d].rev += num(o.total); byDay[d].cost += num(o.cost); byDay[d].del += num(o.delivery) }
  for (const x of ps) { const d = String(x.date); byDay[d] = byDay[d] || { rev: 0, cost: 0, del: 0, buy: 0 }; byDay[d].buy += num(x.amount) }
  const days = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])), T = f => days.reduce((a, [, x]) => a + x[f], 0);
  const realM = T('rev') - T('buy') - T('del'), dd = d => String(d).slice(8, 10) + '.' + String(d).slice(5, 7);
  return `<h2>Закупки на рынке и реальная маржа</h2><p class="sub">Сколько реально потрачено на рынке против выручки. Кост в заказах — оценка, закупка — факт.</p>
  ${seeMoney() ? `<div class="kpis">${kpi('Закуплено на рынке', money(T('buy')))}${kpi('Кост по заказам', money(T('cost')), '', `<small>${T('buy') ? 'разница ' + money(T('buy') - T('cost')) : 'внесите закупки'}</small>`)}${kpi('Реальная маржа', money(realM), '', `<small>выручка − закупки − доставка, ${T('rev') ? Math.round(realM / T('rev') * 100) : 0}%</small>`, true)}</div>` : ''}
  <div class="grid2"><form class="card" id="purform" data-biz="${esc(b.id)}"><h3>Внести закупку</h3><div class="two"><label>Дата<input type="date" name="date" value="${today()}" required></label><label>Сумма<input name="amount" inputmode="decimal" required></label></div>
  <label>Заметка<input name="note" placeholder="розы, эвкалипт…"></label><button class="b" type="submit">Добавить</button><p class="note" id="purerr"></p></form>
  <div>${days.length ? `<div class="scroll"><table><thead><tr><th>День</th>${seeMoney() ? '<th class="n">Выручка</th>' : ''}<th class="n">Закупка</th>${seeMoney() ? '<th class="n">Маржа дня</th>' : ''}</tr></thead><tbody>${days.slice(0, 31).map(([d, x]) => `<tr><td>${dd(d)} ${WD[(pd(d).getDay() + 6) % 7]}</td>${seeMoney() ? `<td class="n">${money(x.rev)}</td>` : ''}<td class="n">${x.buy ? money(x.buy) : '—'}</td>${seeMoney() ? `<td class="n ${x.rev - x.buy - x.del < 0 ? 'down' : ''}">${money(x.rev - x.buy - x.del)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="empty">Нет данных за период.</p>'}
  ${ps.length ? `<details><summary>Закупки периода (${ps.length})</summary><table><tbody>${ps.map(x => `<tr><td>${dd(x.date)}</td><td>${esc(x.note)}</td><td class="n">${money(num(x.amount))}</td><td class="n"><button class="b ghost sm" data-act="purdel" data-id="${esc(x.id)}" aria-label="Удалить закупку">✕</button></td></tr>`).join('')}</tbody></table></details>` : ''}</div></div>`;
}
/* ---------- 12. флорист: заказы на сегодня ---------- */
function todayView() {
  const td = today(), tm = addDays(td, 1), vis = new Set(visibleBiz().map(b => b.id));
  const os = D().orders.filter(o => vis.has(o.business_id) && (dOf(o) === td || dOf(o) === tm || (o.status && o.status !== 'done' && dOf(o) < td))).sort((a, b) => dOf(a).localeCompare(dOf(b)));
  const card = o => `<div class="tcard ${o.status === 'done' ? 'muted' : ''}"><div class="row2"><b>${esc(o.client || 'Без имени')}</b><span class="pill">${ST[o.status] || 'Новый'}</span></div>
  <p class="note">${dOf(o) === td ? 'Сегодня' : dOf(o) === tm ? 'Завтра' : 'Просрочен: ' + esc(dOf(o))}${o.occasion ? ' · ' + esc(occName(o.occasion)) : ''}${o.category ? ' · ' + esc(catName(o.category)) : ''}${o.recipient ? ' · для: ' + esc(o.recipient) : ''}${num(o.delivery) > 0 ? ' · доставка' + (o.postcode ? ' ' + esc(o.postcode) : '') : ''}</p>
  ${o.note ? `<p>${esc(o.note)}</p>` : ''}<div class="row-btns">${o.status !== 'work' && o.status !== 'done' ? `<button class="b ghost sm" data-act="st" data-st="work" data-id="${esc(o.id)}">Взять в работу</button>` : ''}${o.status !== 'done' ? `<button class="b acc sm" data-act="st" data-st="done" data-id="${esc(o.id)}">Готово ✓</button>` : ''}</div></div>`;
  return `<h1>Заказы на сегодня и завтра</h1><p class="sub">${os.filter(o => o.status !== 'done').length} в работе. Отмечайте статус, администратор и владелец видят его сразу.</p>
  ${os.length ? `<div class="tgrid">${os.map(card).join('')}</div>` : '<p class="empty">На сегодня и завтра заказов нет.</p>'}`;
}

/* ---------- orders ---------- */
function orderForm(b) {
  const o = editId ? D().orders.find(x => x.id === editId) : null;
  const val = (f, d = '') => esc(o?.[f] ?? d);
  const opt = (f, list, d) => list.map(([v, t]) => `<option value="${v}" ${(o?.[f] ?? d) === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const [, t] = range(), dflt = today() <= t && today() >= range()[0] ? today() : t;
  return `<form class="card" id="oform" data-biz="${esc(b.id)}"><h3>${o ? 'Редактировать заказ' : 'Новый заказ'}</h3>
  <div class="two"><label>Дата<input type="date" name="date" value="${val('date', dflt)}" required></label><label>Клиент<input name="client" value="${val('client')}"></label></div>
  ${b.is_own ? `<label>Телефон<input name="phone" value="${val('phone')}" inputmode="tel"></label>` : ''}
  <label>Клиент заплатил (total, с доставкой)<input name="total" inputmode="decimal" value="${val('total')}" required></label>
  <div class="two"><label>Кост букета<input name="cost" inputmode="decimal" value="${val('cost')}"></label><label>Доставка<input name="delivery" inputmode="decimal" value="${val('delivery')}"></label></div>
  ${b.is_own ? `<label>Статус<select name="status">${opt('status', [['new', 'Новый'], ['work', 'В работе'], ['done', 'Выполнен']], 'done')}</select></label>`
    : `<div class="two"><label>Доставку делал<select name="delivered_by">${opt('delivered_by', [['coral', 'Coral'], ['partner', b.name], ['none', 'Без доставки']], b.delivered_by_default)}</select></label>
  <label>Деньги получил<select name="paid_to">${opt('paid_to', [['partner', b.name], ['coral', 'Coral']], b.paid_to_default)}</select></label></div>`}
  <div class="two"><label>Повод<select name="occasion"><option value="">—</option>${opt('occasion', OCCASIONS, '')}</select></label><label>Категория букета<select name="category"><option value="">—</option>${opt('category', CATEGORIES, '')}</select></label></div>
  <div class="two"><label>Источник<select name="source"><option value="">—</option>${opt('source', SOURCES, '')}</select></label><label>Индекс доставки<input name="postcode" value="${val('postcode')}" placeholder="SW1A 1AA"></label></div>
  <div class="two"><label>Дата повода (для напоминания)<input type="date" name="event_date" value="${val('event_date')}"></label><label>Получатель<input name="recipient" value="${val('recipient')}" placeholder="мама, жена…"></label></div>
  <label>Заметка<input name="note" value="${val('note')}"></label><div class="preview" id="pv"></div>
  <div class="row-btns"><button class="b acc" type="submit">${o ? 'Сохранить' : 'Добавить заказ'}</button>
  ${o ? `<button class="b ghost" type="button" data-act="cancel">Отмена</button><button class="b ghost" type="button" data-act="del" data-id="${esc(o.id)}">Удалить</button>` : ''}</div><p class="note" id="ferr"></p></form>`;
}
function filteredOrders(b) {
  const r = range(), qq = F.q.trim().toLowerCase();
  const list = D().orders.filter(o => o.business_id === b.id && inR(o, r)
    && (!qq || [o.client, o.note, o.phone, o.total].join(' ').toLowerCase().includes(qq))
    && (!F.status || o.status === F.status) && (!F.deliv || o.delivered_by === F.deliv) && (!F.paid || o.paid_to === F.paid)
    && (!F.flag || String(o.note || '').includes('⚠')) && (!F.occ || occOf(o) === F.occ) && (!F.cat || (o.category || '') === F.cat) && (!F.hi || hiCost(o)) && (!F.src || (o.source || '') === F.src));
  const key = { date: o => dOf(o), client: o => String(o.client || '').toLowerCase(), total: o => num(o.total), cost: o => num(o.cost), del: o => num(o.delivery), profit: o => calcOrder(o, b).profit, mine: o => calcOrder(o, b).mine }[F.sort] || (o => dOf(o));
  return list.sort((x, y) => { const a = key(x), c = key(y); return (a > c ? 1 : a < c ? -1 : 0) * F.dir });
}
function orderTable(b) {
  const os = filteredOrders(b), shown = os.slice(0, F.limit), flagged = D().orders.some(o => o.business_id === b.id && String(o.note || '').includes('⚠'));
  const th = (k, t, n) => `<th class="${n ? 'n' : ''}"><button class="sortb" data-sort="${k}">${t}${F.sort === k ? (F.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  const sel = (id, cur, opts) => `<select id="${id}" class="fsel">${opts.map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const sumT = os.reduce((a, o) => a + num(o.total), 0), sumP = os.reduce((a, o) => a + calcOrder(o, b).profit, 0);
  return `<div class="filters"><input class="search" id="fq" type="search" placeholder="Поиск: клиент, телефон, заметка, сумма" value="${esc(F.q)}">
  ${b.is_own ? sel('fstatus', F.status, [['', 'Все статусы'], ['new', 'Новые'], ['work', 'В работе'], ['done', 'Выполненные']])
    : sel('fdeliv', F.deliv, [['', 'Любая доставка'], ['coral', 'Доставлял Coral'], ['partner', 'Доставлял партнёр'], ['none', 'Без доставки']]) + sel('fpaid', F.paid, [['', 'Деньги у кого угодно'], ['partner', 'Деньги у партнёра'], ['coral', 'Деньги у Coral']])}
  ${sel('focc', F.occ, [['', 'Любой повод'], ...OCCASIONS])}${sel('fcat', F.cat, [['', 'Любая категория'], ...CATEGORIES])}${sel('fsrc', F.src || '', [['', 'Любой источник'], ...SOURCES])}
  <label class="chk"><input type="checkbox" id="fhi" ${F.hi ? 'checked' : ''}> Кост &gt; ${costAlert}%</label>
  ${flagged ? `<label class="chk"><input type="checkbox" id="fflag" ${F.flag ? 'checked' : ''}> Только с ⚠</label>` : ''}
  <button class="b ghost sm" data-act="csv" data-biz="${esc(b.id)}">Скачать CSV</button></div>
  <p class="note">Найдено ${os.length} зак. на ${money(sumT)}${seeMoney() ? `, прибыль ${money(sumP)}` : ''}</p>
  ${os.length ? `<div class="scroll"><table class="stack"><thead><tr>${th('date', 'Дата')}${th('client', 'Клиент')}${th('total', 'Total', 1)}${th('cost', 'Кост', 1)}${th('del', 'Доставка', 1)}${seeMoney() ? th('profit', 'Прибыль', 1) : ''}${b.is_own ? '<th class="n">Статус</th>' : th('mine', 'Доля Coral', 1)}</tr></thead><tbody>
  ${shown.map(o => { const c = calcOrder(o, b), d = dOf(o); const hc = hiCost(o), oc = occOf(o); return `<tr class="row${editId === o.id ? ' sel' : ''}${hc ? ' warn' : ''}" data-id="${esc(o.id)}" tabindex="0"><td>${esc(d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(2, 4))}</td><td>${esc(o.client) || '—'}${oc || o.category ? `<br><span class="tags">${oc ? `<span class="pill">${esc(occName(oc))}</span>` : ''}${o.category ? `<span class="pill">${esc(catName(o.category))}</span>` : ''}</span>` : ''}${o.note ? `<br><span class="note">${esc(String(o.note).slice(0, 80))}</span>` : ''}</td><td class="n">${money(c.total)}</td><td class="n">${money(c.cost)}${hc ? `<br><span class="down note">⚠ ${Math.round(c.cost / c.total * 100)}%</span>` : ''}</td><td class="n">${money(c.del)}</td>${seeMoney() ? `<td class="n">${money(c.profit)}</td>` : ''}<td class="n">${b.is_own ? `<span class="pill">${ST[o.status] || '—'}</span>` : money(c.mine)}</td></tr>` }).join('')}
  </tbody></table></div>${os.length > F.limit ? `<button class="b ghost" data-act="more">Показать ещё (${os.length - F.limit})</button>` : ''}<p class="note">Нажмите на заказ, чтобы изменить его.</p>` : `<p class="empty">Заказов не найдено.</p>`}`;
}
function bizKpis(b, s, p) {
  const pp = num(b.partner_pct);
  if (b.is_own) return `<div class="kpis">${kpi('Оборот', money(s.total), delta(s.total, p?.total))}${kpi('Заказов', s.n, delta(s.n, p?.n))}${kpi('Средний чек', money(s.n ? s.total / s.n : 0))}
  ${kpi('Кост цветов', money(s.cost), '', `<small>${s.total ? Math.round(s.cost / s.total * 100) + '% от оборота' : ''}</small>`)}${kpi('Валовая прибыль', money(s.profit), delta(s.profit, p?.profit))}
  ${kpi('Расходы', money(s.exp), '', '<small>доля месячных расходов за дни периода</small>')}${kpi('Чистая прибыль', money(s.mine), delta(s.mine, p?.mine), '', true)}</div>`;
  return `<div class="kpis">${kpi('Заказов', s.n, delta(s.n, p?.n))}${kpi('Оборот', money(s.total), delta(s.total, p?.total))}${kpi('Средний чек', money(s.n ? s.total / s.n : 0))}${kpi('Чистая прибыль', money(s.profit), delta(s.profit, p?.profit))}
  ${kpi(`Доля ${esc(b.name)} (${pp}%)`, money(s.theirs), '', '', !isAdmin())}${kpi(`Доля Coral (${100 - pp}%)`, money(s.mine), delta(s.mine, p?.mine), '', isAdmin())}</div>`;
}
function ownView(b) {
  const r = range(), pr = prevRange(), s = sumR(b, r), p = sumR(b, pr);
  const months = [...new Set(D().expenses.filter(e => e.business_id === b.id && e.month >= r[0].slice(0, 7) && e.month <= r[1].slice(0, 7)).map(e => e.month))];
  const es = D().expenses.filter(e => e.business_id === b.id && months.includes(e.month)).sort((x, y) => x.month.localeCompare(y.month));
  return `<h1>${esc(b.name)} · ${esc(label())}</h1><p class="sub">Свой магазин. Прибыль = total − кост цветов − доставка, затем минус расходы.</p>
  ${seeMoney() ? bizKpis(b, s, p) + chartBox('ch-own', [b], 'Динамика') : `<div class="kpis">${kpi('Заказов', s.n, delta(s.n, p?.n))}</div>`}
  <h2>Заказы</h2><div class="grid2"><div>${orderForm(b)}</div><div>${orderTable(b)}</div></div>
  ${purchasesBlock(b)}
  ${seeMoney() ? `<h2>Расходы</h2><div class="grid2"><form class="card" id="eform" data-biz="${esc(b.id)}"><h3>Добавить расход</h3>
  <label>Месяц<input type="month" name="month" value="${r[1].slice(0, 7)}" required></label>
  <label>Статья<select name="category">${COSTCATS.map(c => `<option>${c}</option>`).join('')}</select></label>
  <div class="two"><label>Сумма<input name="amount" inputmode="decimal" required></label><label>Заметка<input name="note"></label></div>
  <button class="b" type="submit">Добавить</button><p class="note" id="eerr"></p></form>
  <div>${es.length ? `<div class="scroll"><table><thead><tr><th>Месяц</th><th>Статья</th><th>Заметка</th><th class="n">Сумма</th><th></th></tr></thead><tbody>${es.map(e => `<tr><td>${esc(MSHORT[+e.month.slice(5, 7) - 1] + ' ' + e.month.slice(0, 4))}</td><td>${esc(e.category)}</td><td>${esc(e.note)}</td><td class="n">${money(num(e.amount))}</td><td class="n"><button class="b ghost sm" data-act="edel" data-id="${esc(e.id)}" aria-label="Удалить расход">✕</button></td></tr>`).join('')}<tr class="tot"><td>Итого за месяцы периода</td><td></td><td></td><td class="n">${money(es.reduce((a, e) => a + num(e.amount), 0))}</td><td></td></tr></tbody></table></div>` : `<p class="empty">Расходов за месяцы этого периода нет.</p>`}</div></div>` : ''}`;
}
function partnerView(b) {
  const r = range(), s = sumR(b, r), p = sumR(b, prevRange()), pp = num(b.partner_pct), os = D().orders.filter(o => o.business_id === b.id && inR(o, r));
  return `<h1>${esc(b.name)} × Coral Flowers</h1><p class="sub">${esc(label())}. Прибыль = total − кост букета − доставка. Делим ${pp}% ${esc(b.name)} / ${100 - pp}% Coral.</p>
  ${bizKpis(b, s, p)}
  <div class="banner"><span>Расчёт за период: <b style="font-size:20px">${settleText(s.settle, b)}</b><br><span class="note">Учтены кост букетов, доставка (кто её делал), доля Coral и то, кто получил деньги от клиента.</span></span>
  <button class="b ghost" data-act="copy" data-biz="${esc(b.id)}">Скопировать отчёт</button></div>
  ${chartBox('ch-p', [b], 'Динамика')}
  <div class="kpis wide">${weekdays(os)}${checkSizes(os)}${topClients(os, 5)}</div>
  <h2>Заказы</h2><div class="grid2"><div>${orderForm(b)}</div><div>${orderTable(b)}</div></div>
  ${settlementBlock(b)}`;
}
function reportText(b) {
  const s = sumR(b, range()), f = v => fmt(v, currency), pp = num(b.partner_pct);
  return `${b.name} × Coral Flowers, ${label()}\nЗаказов: ${s.n}\nКлиенты заплатили: ${f(s.total)}\nКост букетов: ${f(s.cost)}\nДоставка: ${f(s.del)}\nЧистая прибыль: ${f(s.profit)}\nДоля ${b.name} (${pp}%): ${f(s.theirs)}\nДоля Coral (${100 - pp}%): ${f(s.mine)}\nК расчёту: ${Math.abs(s.settle) < .5 ? '0' : s.settle > 0 ? b.name + ' платит Coral ' + f(s.settle) : 'Coral платит ' + b.name + ' ' + f(-s.settle)}`;
}

/* ---------- clients ---------- */
const SLEEP = 90;
function clientRows() {
  const r = range(), m = {}, td = today(), sleepFrom = addDays(td, -SLEEP);
  for (const o of D().orders) {
    if (C.biz && o.business_id !== C.biz) continue;
    const name = String(o.client || '').trim(); if (!name) continue;
    const k = name.toLowerCase(), x = m[k] = m[k] || { name, phone: '', n: 0, t: 0, p: 0, first: '9999', last: '', biz: new Set(), ltv: 0, ltvN: 0, firstAll: '9999', lastAll: '' };
    const b = BIZ(o.business_id), d = dOf(o);
    x.ltv += num(o.total); x.ltvN++; if (d < x.firstAll) x.firstAll = d; if (d > x.lastAll) x.lastAll = d; if (o.phone && !x.phone) x.phone = o.phone;
    if (!inR(o, r)) continue;
    x.n++; x.t += num(o.total); x.p += b ? calcOrder(o, b).mine : 0; x.biz.add(o.business_id); if (d < x.first) x.first = d; if (d > x.last) x.last = d;
  }
  const all = Object.values(m);
  for (const x of all) x.st = x.lastAll < sleepFrom ? 'sleep' : x.n && x.firstAll >= r[0] ? 'new' : x.n ? 'back' : 'other';
  const qq = C.q.trim().toLowerCase();
  const list = all.filter(x => (C.st === 'sleep' ? x.st === 'sleep' : x.n > 0) && (!C.st || C.st === 'sleep' || x.st === C.st) && (!qq || (x.name + ' ' + x.phone).toLowerCase().includes(qq)));
  const key = { name: x => x.name.toLowerCase(), n: x => x.n, t: x => x.t, avg: x => x.n ? x.t / x.n : 0, p: x => x.p, last: x => x.lastAll, ltv: x => x.ltv }[C.sort];
  list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * C.dir });
  list.all = all; return list;
}
function clientsView() {
  const rows = clientRows(), all = rows.all, inP = all.filter(x => x.n > 0), shown = rows.slice(0, C.limit);
  const nNew = inP.filter(x => x.st === 'new').length, nBack = inP.filter(x => x.st === 'back').length, sleep = all.filter(x => x.st === 'sleep');
  const avgLtv = all.length ? all.reduce((a, x) => a + x.ltv, 0) / all.length : 0, rep = all.filter(x => x.ltvN > 1).length;
  const th = (k, t, n) => `<th class="${n ? 'n' : ''}"><button class="sortb" data-csort="${k}">${t}${C.sort === k ? (C.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  const dd = d => d && d !== '9999' ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(2, 4) : '';
  const stName = { new: 'Новый', back: 'Вернулся', sleep: 'Спит', other: '' };
  return `<h1>Клиенты · ${esc(label())}</h1><p class="sub">Клиенты объединяются по имени. «Спит» — нет заказов больше ${SLEEP} дней. Ценность клиента — сумма всех его заказов за всё время.</p>
  <div class="kpis">${kpi('Клиентов в периоде', nf.format(inP.length))}${kpi('Новых', nf.format(nNew), '', '<small>первый заказ в этом периоде</small>')}${kpi('Вернулись', nf.format(nBack), '', '<small>заказывали и раньше</small>')}
  ${kpi('Спят', nf.format(sleep.length), '', `<small>на сумму ${money(sleep.reduce((a, x) => a + x.ltv, 0))} за всё время</small>`)}${kpi('Средняя ценность клиента', money(avgLtv), '', `<small>${all.length ? Math.round(rep / all.length * 100) : 0}% клиентов заказывали больше одного раза</small>`, true)}</div>
  <div class="filters"><input class="search" id="cq" type="search" placeholder="Поиск по имени или телефону" value="${esc(C.q)}">
  <select id="cst" class="fsel"><option value="">Все в периоде</option><option value="new" ${C.st === 'new' ? 'selected' : ''}>Новые</option><option value="back" ${C.st === 'back' ? 'selected' : ''}>Вернувшиеся</option><option value="sleep" ${C.st === 'sleep' ? 'selected' : ''}>Спят (вернуть клиента)</option></select>
  <select id="cbiz" class="fsel"><option value="">Все магазины</option>${businesses.map(b => `<option value="${esc(b.id)}" ${C.biz === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
  <button class="b ghost sm" data-act="ccsv">Скачать CSV</button></div>
  ${rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${th('name', 'Клиент')}<th>Статус</th>${th('n', 'Заказов', 1)}${th('t', 'Сумма', 1)}${th('p', 'Ваша прибыль', 1)}${th('ltv', 'За всё время', 1)}${th('last', 'Последний заказ', 1)}</tr></thead><tbody>
  ${shown.map(x => `<tr><td>${esc(x.name)}${x.phone ? `<br><span class="note">${esc(x.phone)}</span>` : ''}<br>${[...x.biz].map(id => `<span class="dot" title="${esc(BIZ(id)?.name)}" style="background:${colorOf(id)}"></span>`).join('')}</td><td>${stName[x.st] ? `<span class="pill ${x.st === 'sleep' ? 'bad' : x.st === 'new' ? 'good' : ''}">${stName[x.st]}</span>` : ''}</td><td class="n">${x.n || '—'}</td><td class="n">${x.n ? money(x.t) : '—'}</td><td class="n">${x.n ? money(x.p) : '—'}</td><td class="n">${money(x.ltv)}<br><span class="note">${x.ltvN} зак. с ${dd(x.firstAll)}</span></td><td class="n">${dd(x.lastAll)}</td></tr>`).join('')}
  </tbody></table></div>${rows.length > C.limit ? `<button class="b ghost" data-act="cmore">Показать ещё (${rows.length - C.limit})</button>` : ''}` : '<p class="empty">Клиентов не найдено.</p>'}`;
}

/* ---------- settings ---------- */
function settingsView() {
  const partners = businesses.filter(b => !b.is_own);
  return `<h1>Настройки</h1><p class="sub">Проценты партнёров, валюта и доступы.</p>
  <form class="card" id="sform" style="max-width:680px"><div class="two"><label>Валюта<input name="currency" value="${esc(currency)}" maxlength="6"></label><label>Метка «высокий кост», % от чека<input name="cost_alert_pct" inputmode="decimal" value="${esc(costAlert)}"></label></div>
  ${partners.map(b => `<h3 style="margin-top:12px"><span class="dot" style="background:${colorOf(b.id)}"></span>${esc(b.name)}</h3>
  <div class="two"><label>Название<input name="${b.id}.name" value="${esc(b.name)}"></label><label>Процент партнёра от прибыли<input name="${b.id}.partner_pct" inputmode="decimal" value="${esc(b.partner_pct)}"></label></div>
  <div class="two"><label>Доставку обычно делает<select name="${b.id}.delivered_by_default"><option value="coral" ${b.delivered_by_default === 'coral' ? 'selected' : ''}>Coral</option><option value="partner" ${b.delivered_by_default === 'partner' ? 'selected' : ''}>Партнёр</option></select></label>
  <label>Деньги от клиента обычно получает<select name="${b.id}.paid_to_default"><option value="partner" ${b.paid_to_default === 'partner' ? 'selected' : ''}>Партнёр</option><option value="coral" ${b.paid_to_default === 'coral' ? 'selected' : ''}>Coral</option></select></label></div>`).join('')}
  <div class="row-btns"><button class="b acc" type="submit">Сохранить</button></div><p class="note" id="serr"></p></form>
  <h2>Пользователи</h2><p class="sub">Добавьте человека в Supabase (Authentication → Users → Add user), затем выберите здесь его роль и магазин.</p>
  <div class="scroll"><table><thead><tr><th>Email</th><th>Роль</th><th>Магазин</th></tr></thead><tbody>
  ${profiles.map(p => `<tr><td>${esc(p.email)}</td><td><select data-prof="${esc(p.id)}" data-f="role" ${p.id === me.id ? 'disabled' : ''}><option value="partner" ${p.role === 'partner' ? 'selected' : ''}>Партнёр</option><option value="staff" ${p.role === 'staff' ? 'selected' : ''}>Администратор Coral</option><option value="florist" ${p.role === 'florist' ? 'selected' : ''}>Флорист Coral</option><option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Суперадмин</option></select></td>
  <td><select data-prof="${esc(p.id)}" data-f="business_id"><option value="">—</option>${businesses.map(b => `<option value="${esc(b.id)}" ${p.business_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></td></tr>`).join('')}
  </tbody></table></div>`;
}
function preview(f) {
  const pv = $('pv'); if (!pv) return; const b = BIZ(f.dataset.biz), o = Object.fromEntries(new FormData(f)), c = calcOrder(o, b);
  if (!seeMoney()) { pv.innerHTML = ''; return }
  pv.innerHTML = `Прибыль: <b>${money(c.profit)}</b>` + (b.is_own ? '' : ` · Coral: <b>${money(c.mine)}</b> · ${esc(b.name)}: <b>${money(c.theirs)}</b>`);
}

/* ---------- CSV ---------- */
function download(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const r2 = v => Math.round(v * 100) / 100;

/* ---------------- events ---------------- */
const fail = (el, e) => { if ($(el)) $(el).textContent = 'Не удалось сохранить: ' + (e?.message || 'ошибка') };
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, fd = Object.fromEntries(new FormData(f));
  if (f.id === 'lform') { const { error } = await sb.auth.signInWithPassword({ email: fd.email, password: fd.password }); msg = error ? 'Неверный email или пароль.' : ''; if (error) render(); return }
  if (demo) return;
  if (f.id === 'oform') {
    const b = BIZ(f.dataset.biz);
    const body = { business_id: b.id, date: fd.date, client: fd.client || '', occasion: fd.occasion || '', category: fd.category || '', source: fd.source || '', postcode: (fd.postcode || '').toUpperCase().trim(), event_date: fd.event_date || null, recipient: fd.recipient || '', total: num(fd.total), cost: num(fd.cost), delivery: num(fd.delivery), note: fd.note || '', updated_at: new Date().toISOString() };
    if (b.is_own) { body.phone = fd.phone || ''; body.status = fd.status || 'done' } else { body.delivered_by = fd.delivered_by; body.paid_to = fd.paid_to }
    const r = editId ? await sb.from('orders').update(body).eq('id', editId) : await sb.from('orders').insert(body);
    if (r.error) return fail('ferr', r.error);
    editId = null; const [a, z] = range(); if (fd.date && (fd.date < a || fd.date > z)) { P = { kind: P.kind === 'custom' || P.kind === 'all' ? 'month' : P.kind, anchor: fd.date }; store.set('period', P) }
    await loadAll(); render();
  } else if (f.id === 'gform') {
    const r = await sb.from('goals').upsert({ month: f.dataset.m, profit: num(fd.profit), revenue: num(fd.revenue) });
    if (r.error) { alert('Не удалось сохранить цель: ' + r.error.message); return } await loadAll(); render();
  } else if (f.id === 'payform') {
    const r = await sb.from('payments').insert({ business_id: f.dataset.biz, date: fd.date, amount: num(fd.amount), direction: fd.direction, note: fd.note || '' });
    if (r.error) return fail('payerr', r.error); await loadAll(); render();
  } else if (f.id === 'purform') {
    const r = await sb.from('purchases').insert({ business_id: f.dataset.biz, date: fd.date, amount: num(fd.amount), note: fd.note || '' });
    if (r.error) return fail('purerr', r.error); await loadAll(); render();
  } else if (f.id === 'eform') {
    const r = await sb.from('expenses').insert({ business_id: f.dataset.biz, month: fd.month, category: fd.category, amount: num(fd.amount), note: fd.note || '' });
    if (r.error) return fail('eerr', r.error); await loadAll(); render();
  } else if (f.id === 'sform') {
    const c = await sb.from('settings').update({ currency: (fd.currency || '').trim() || '£', cost_alert_pct: Math.min(100, Math.max(1, num(fd.cost_alert_pct) || 50)) }).eq('id', 1);
    if (c.error) return fail('serr', c.error);
    for (const b of businesses.filter(x => !x.is_own)) {
      const r = await sb.from('businesses').update({ name: fd[b.id + '.name'] || b.name, partner_pct: Math.min(100, Math.max(0, num(fd[b.id + '.partner_pct']))), delivered_by_default: fd[b.id + '.delivered_by_default'], paid_to_default: fd[b.id + '.paid_to_default'] }).eq('id', b.id);
      if (r.error) return fail('serr', r.error);
    }
    await loadAll(); render(); if ($('serr')) $('serr').textContent = 'Сохранено.';
  }
});
let typingT = null;
document.addEventListener('input', e => {
  const t = e.target, keep = (id) => { clearTimeout(typingT); typingT = setTimeout(() => { const p = t.selectionStart; render(); const n = $(id); if (n) { n.focus(); try { n.setSelectionRange(p, p) } catch (er) {} } }, 200) };
  if (t.id === 'fq') { F.q = t.value; F.limit = 50; keep('fq') }
  else if (t.id === 'cq') { C.q = t.value; C.limit = 50; keep('cq') }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'pFrom' || t.id === 'pTo') { const f = $('pFrom').value, to = $('pTo').value; if (f && to) setP({ kind: 'custom', from: f <= to ? f : to, to: f <= to ? to : f }); return }
  if (t.id === 'fstatus') { F.status = t.value; render(); return } if (t.id === 'fdeliv') { F.deliv = t.value; render(); return }
  if (t.id === 'fpaid') { F.paid = t.value; render(); return } if (t.id === 'fflag') { F.flag = t.checked; render(); return }
  if (t.id === 'cbiz') { C.biz = t.value; render(); return }
  if (t.id === 'cst') { C.st = t.value; render(); return }
  if (t.id === 'fsrc') { F.src = t.value; render(); return } if (t.id === 'focc') { F.occ = t.value; render(); return } if (t.id === 'fcat') { F.cat = t.value; render(); return } if (t.id === 'fhi') { F.hi = t.checked; render(); return }
  if (t.id === 'cmpSel') { cmp = t.value; store.set('cmp', cmp); render(); return }
  if (t.id === 'remDays') { remDays = +t.value; store.set('remDays', remDays); render(); return }
  const s = t.closest('select[data-prof]'); if (!s) return;
  const r = await sb.from('profiles').update({ [s.dataset.f]: s.value || null }).eq('id', s.dataset.prof);
  if (r.error) alert('Не удалось сохранить: ' + r.error.message); await loadAll(); render();
});
document.addEventListener('click', async e => {
  if (e.target.id === 'logout') { await sb.auth.signOut(); return }
  const k = e.target.closest('[data-kind]'); if (k) { const kind = k.dataset.kind; if (kind === 'custom') { const [f, t] = range(); setP({ kind, from: f, to: t }) } else setP({ kind, anchor: P.kind === 'custom' || P.kind === 'all' ? today() : (P.anchor || today()) }); return }
  const mt = e.target.closest('[data-metric]'); if (mt) { metric = mt.dataset.metric; store.set('metric', metric); render(); return }
  const so = e.target.closest('[data-sort]'); if (so) { const s = so.dataset.sort; F.dir = F.sort === s ? -F.dir : (s === 'client' ? 1 : -1); F.sort = s; render(); return }
  const cs = e.target.closest('[data-csort]'); if (cs) { const s = cs.dataset.csort; C.dir = C.sort === s ? -C.dir : (s === 'name' ? 1 : -1); C.sort = s; render(); return }
  const row = e.target.closest('tr.row'); if (row) { editId = row.dataset.id; render(); $('oform')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
  const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act;
  if (act === 'prev' || act === 'next') setP(shifted(P, act === 'prev' ? -1 : 1));
  else if (act === 'now') setP(P.kind === 'custom' ? { kind: 'month', anchor: today() } : { ...P, anchor: today() });
  else if (act === 'demo-on') { buildDemo(); demo = true; render() }
  else if (act === 'demo-off') { demo = false; editId = null; render() }
  else if (act === 'cancel') { editId = null; render() }
  else if (act === 'more') { F.limit += 100; render() }
  else if (act === 'act') printAct(BIZ(a.dataset.biz));
  else if (act === 'st') { if (demo) return; const r = await sb.from('orders').update({ status: a.dataset.st }).eq('id', a.dataset.id); if (!r.error) { await loadAll(); render() } }
  else if (act === 'paydel' || act === 'purdel') { if (demo) return; if (a.dataset.confirm !== '1') { a.dataset.confirm = '1'; a.textContent = 'Удалить?'; return } const r = await sb.from(act === 'paydel' ? 'payments' : 'purchases').delete().eq('id', a.dataset.id); if (!r.error) { await loadAll(); render() } }
  else if (act === 'remdone') { if (demo) return; const r = await sb.from('orders').update({ reminded_year: +a.dataset.y }).eq('id', a.dataset.id); if (r.error) { a.textContent = 'Ошибка'; return } await loadAll(); render() }
  else if (act === 'cmore') { C.limit += 100; render() }
  else if (act === 'csv') {
    const b = BIZ(a.dataset.biz), os = filteredOrders(b);
    download(`${b.id}-${range()[0]}_${range()[1]}.csv`, [['Дата', 'Клиент', 'Телефон', 'Total', 'Кост', 'Доставка', 'Прибыль', 'Доля Coral', 'Доля партнёра', 'Доставлял', 'Деньги у', 'Статус', 'Повод', 'Категория', 'Получатель', 'Заметка'],
      ...os.map(o => { const c = calcOrder(o, b); return [dOf(o), o.client, o.phone, r2(c.total), r2(c.cost), r2(c.del), r2(c.profit), r2(c.mine), r2(c.theirs), o.delivered_by, o.paid_to, o.status, occName(occOf(o)), o.category ? catName(o.category) : '', o.recipient, o.note] })]);
  } else if (act === 'ccsv') {
    download(`clients-${range()[0]}_${range()[1]}.csv`, [['Клиент', 'Телефон', 'Статус', 'Заказов в периоде', 'Сумма в периоде', 'Ваша прибыль', 'Ценность за всё время', 'Заказов всего', 'Первый заказ', 'Последний заказ', 'Магазины'],
      ...clientRows().map(x => [x.name, x.phone, x.st, x.n, r2(x.t), r2(x.p), r2(x.ltv), x.ltvN, x.firstAll, x.lastAll, [...x.biz].map(id => BIZ(id)?.name).join(', ')])]);
  } else if (act === 'del' || act === 'edel') {
    if (demo) return; if (a.dataset.confirm !== '1') { a.dataset.confirm = '1'; a.textContent = act === 'del' ? 'Точно удалить?' : 'Удалить?'; return }
    const r = await sb.from(act === 'del' ? 'orders' : 'expenses').delete().eq('id', a.dataset.id);
    if (!r.error) { editId = null; await loadAll(); render() }
  } else if (act === 'copy') { try { await navigator.clipboard.writeText(reportText(BIZ(a.dataset.biz))); a.textContent = 'Скопировано' } catch (err) { a.textContent = 'Не удалось скопировать' } }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('tr.row')) e.target.click();
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === 'ArrowLeft' && P.kind !== 'all') setP(shifted(P, -1));
  if (e.key === 'ArrowRight' && P.kind !== 'all') setP(shifted(P, 1));
});
addEventListener('hashchange', () => { editId = null; F = { ...F, q: '', status: '', deliv: '', paid: '', occ: '', cat: '', src: '', hi: false, flag: false, limit: 50 }; render(); scrollTo(0, 0) });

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
