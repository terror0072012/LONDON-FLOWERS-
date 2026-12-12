import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcOrder, sumMonth } from '../src/calc.js';

const lotus = { id: 'lotus', partner_pct: 50, paid_to_default: 'partner' };
const royal = { id: 'royal', partner_pct: 70, paid_to_default: 'partner' };
const coral = { id: 'coral', is_own: true };

test('Lotus 50/50: прибыль = total − кост − доставка', () => {
  const c = calcOrder({ total: 1000, cost: 400, delivery: 50, delivered_by: 'coral', paid_to: 'partner' }, lotus);
  assert.equal(c.profit, 550);
  assert.equal(c.mine, 275);
  assert.equal(c.theirs, 275);
  // партнёр получил 1000, Coral причитается 400 + 50 + 275
  assert.equal(c.settle, 725);
});

test('Royal Roses 70/30, доставка партнёра', () => {
  const c = calcOrder({ total: 1000, cost: 400, delivery: 100, delivered_by: 'partner', paid_to: 'partner' }, royal);
  assert.equal(c.profit, 500);
  assert.equal(c.theirs, 350);
  assert.equal(c.mine, 150);
  assert.equal(c.settle, 550);
});

test('деньги получил Coral: Coral должен партнёру', () => {
  const c = calcOrder({ total: 1000, cost: 400, delivery: 100, delivered_by: 'partner', paid_to: 'coral' }, royal);
  // партнёру: 1000 − (400 + 150) = 450 (его 350 + доставка 100)
  assert.equal(c.settle, -450);
});

test('Coral Flowers: расходы месяца вычитаются', () => {
  const s = sumMonth([{ business_id: 'coral', date: '2026-12-05', total: 500, cost: 200, delivery: 0 }], coral, '2026-12',
    [{ business_id: 'coral', month: '2026-12', amount: 100 }]);
  assert.equal(s.profit, 300);
  assert.equal(s.mine, 200);
});

import { sumPeriod, expensesIn } from '../src/calc.js';
test('расходы месяца делятся по дням периода', () => {
  const e = [{ business_id: 'coral', month: '2026-11', amount: 3000 }];
  assert.equal(expensesIn(e, 'coral', '2026-11-01', '2026-11-30'), 3000);
  assert.equal(expensesIn(e, 'coral', '2026-11-01', '2026-11-10'), 1000);
  assert.equal(expensesIn(e, 'coral', '2026-12-01', '2026-12-31'), 0);
});
test('sumPeriod считает только заказы в границах периода', () => {
  const os = [{ business_id: 'lotus', date: '2026-12-01', total: 100, cost: 40, delivery: 10 }, { business_id: 'lotus', date: '2026-12-08', total: 200, cost: 0, delivery: 0 }];
  const s = sumPeriod(os, { id: 'lotus', partner_pct: 50, paid_to_default: 'partner' }, '2026-12-01', '2026-12-07');
  assert.equal(s.n, 1); assert.equal(s.profit, 50); assert.equal(s.mine, 25); assert.equal(s.deliveries, 1);
});

import { easter, mothersDayUK, guessOccasion, nextAnniversary } from '../src/occasions.js';
test('Пасха и День матери UK', () => {
  assert.equal(easter(2026), '2026-04-05');
  assert.equal(easter(2027), '2027-03-28');
  assert.equal(mothersDayUK(2026), '2026-03-15');
  assert.equal(mothersDayUK(2027), '2027-03-07');
});
test('повод по дате', () => {
  assert.equal(guessOccasion('2026-02-13'), 'valentines');
  assert.equal(guessOccasion('2026-03-07'), 'womens_day');
  assert.equal(guessOccasion('2026-03-14'), 'mothers_day');
  assert.equal(guessOccasion('2026-06-01'), '');
});
test('ближайшая годовщина', () => {
  assert.deepEqual(nextAnniversary('2025-12-20', '2026-12-12'), { date: '2026-12-20', days: 8 });
  assert.deepEqual(nextAnniversary('2025-01-05', '2026-12-12'), { date: '2027-01-05', days: 24 });
});
