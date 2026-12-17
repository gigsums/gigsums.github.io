import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/calc.mjs';
import { compose } from '../src/agreements.mjs';
const near = (a, b, e = 0.005) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);

test('hourly rate', () => {
  const r = c.hourlyRate({ takeHome: 60000, costs: 8000, tax: 25, weeksOff: 6, hoursWeek: 40, billable: 60 });
  near(r.revenue, 88000); near(r.hours, 1104); near(r.rate, 79.71);
});
test('quote grosses up the platform fee', () => {
  const r = c.quote({ hours: 40, rate: 50, buffer: 15, expenses: 100, rush: 0, discount: 0, fee: 10, vat: 20, deposit: 50 });
  near(r.net, 2400 / 0.9); near(r.net * 0.9, 2400); near(r.total, 3200); near(r.deposit, 1600);
});
test('quote applies rush then discount to work only', () => {
  const r = c.quote({ hours: 10, rate: 100, buffer: 0, expenses: 50, rush: 20, discount: 10, fee: 0, vat: 0, deposit: 0 });
  near(r.total, 1130);
});
test('set aside splits out VAT', () => {
  const r = c.setAside({ income: 1200, vat: 20, costs: 100, rate: 30 });
  near(r.vatPart, 200); near(r.tax, 270); near(r.aside, 470); near(r.keep, 630);
});
test('late fees', () => {
  const b = { amount: 2000, due: '2026-10-01', paid: '2026-10-31', grace: 0, flat: 25, monthly: 1.5, annual: 10, base: 3.75 };
  assert.equal(c.lateFee({ ...b, method: 'flat' }).total, 2025);
  assert.equal(c.lateFee({ ...b, method: 'monthly' }).total, 2030);
  assert.equal(c.lateFee({ ...b, method: 'annual' }).interest, 16.44);
  const uk = c.lateFee({ ...b, method: 'uk' });
  assert.equal(uk.interest, 19.32); assert.equal(uk.fixed, 70);
  assert.equal(c.lateFee({ ...b, method: 'uk', paid: '2026-09-20' }).total, 2000);
  assert.equal(c.lateFee({ ...b, method: 'flat', grace: 30 }).total, 2000);
  assert.deepEqual([999.99, 1000, 9999.99, 10000].map(c.ukFixedSum), [40, 70, 70, 100]);
});
test('payment fee, both directions', () => {
  const r = c.paymentFee({ amount: 100, percent: 3.49, fixed: 0.49, mode: 'charge' });
  assert.equal(r.fee, 3.98); assert.equal(r.net, 96.02);
  for (const p of [2.99, 3.49, 4.99]) for (let a = 1; a < 3000; a += 7.37) {
    const amount = c.round2(a), x = c.paymentFee({ amount, percent: p, fixed: 0.49, mode: 'receive' });
    const less = c.paymentFee({ amount: c.round2(x.charge - 0.01), percent: p, fixed: 0.49, mode: 'charge' });
    assert.ok(less.net < amount, `${x.charge} is not the smallest charge for ${amount}`);
    assert.ok(x.net >= amount && x.net - amount < 0.021, `${amount} at ${p}% gives ${x.net}`);
  }
});
test('US payroll and self-employment tax', () => {
  near(c.seTax(100000, 2026), 14129.55); near(c.employeeFica(100000, 2026), 7650);
  near(c.employeeFica(300000, 2027), 192300 * 0.062 + 4350);
});
test('W2 and 1099 conversions reverse each other', () => {
  const b = { benefits: 12000, hours: 1800, costs: 5000, year: 2026 };
  for (const salary of [40000, 90000, 250000]) {
    const a = c.w2vs1099({ ...b, direction: 'to1099', salary });
    near(c.w2vs1099({ ...b, direction: 'toW2', rate: a.rate }).salary, salary, 0.01);
  }
});
test('day rate', () => {
  const b = { uplift: 20, holiday: 25, publicHols: 8, sick: 5, gaps: 22, hoursDay: 8 };
  const r = c.dayRate({ ...b, direction: 'toDay', salary: 50000 });
  assert.equal(r.days, 200); near(r.day, 300); near(r.hour, 37.5);
  near(c.dayRate({ ...b, direction: 'toSalary', rate: 300 }).salary, 50000);
});
test('time card', () => {
  assert.equal(c.shiftMinutes('22:00', '06:00'), 480); assert.equal(c.shiftMinutes('', '06:00'), 0);
  const day = { in1: '09:00', out1: '18:07', brk: 30 };
  const r = c.timeCard({ days: [...Array(5).fill(day), {}, {}, day, {}, {}, {}, {}, {}, {}], rounding: 15, otAfter: 40, otRate: 1.5, rate: 20 });
  assert.equal(r.rows[0], 510); assert.equal(r.weeks[0].ot, 150); assert.equal(r.weeks[1].ot, 0); near(r.pay, 800 + 75 + 170);
});
test('invoice totals', () => {
  const r = c.invoiceTotals({ items: [{ qty: 3, price: 33.335 }, { qty: 1, price: 50 }], discount: 10, taxRate: 18 });
  assert.equal(r.subtotal, 150.01); assert.equal(r.total, 159.31);
});
test('time zones follow daylight saving', () => {
  const h = (d, z) => c.localParts(c.zonedToUtc(d, 9, 'America/New_York'), z);
  assert.equal(h('2026-01-15', 'Europe/London').hour, 14);
  assert.equal(h('2026-03-20', 'Europe/London').hour, 13); // US has changed, UK has not yet
  const i = h('2026-12-16', 'Asia/Kolkata'); assert.deepEqual([i.hour, i.minute], [19, 30]);
  assert.equal(h('2026-12-16', 'Australia/Sydney').date, '2026-12-17');
});
test('durations are read in every common format', () => {
  const m = s => c.parseDuration(s)?.minutes;
  assert.deepEqual(['1:25 Call', '1h 25m edits', '1.5 hours', '85 min', '85', '2h', '0:06', '45m email', '2 hrs 5 mins'].map(m), [85, 85, 90, 85, 85, 120, 6, 45, 125]);
  assert.equal(c.parseDuration('1:25 Call with Ana').text, 'Call with Ana');
  assert.equal(c.parseDuration('30 mockups').text, 'mockups'); assert.equal(m('2 hats'), 2);
  assert.equal(m('Email'), undefined);
});
test('billable rounding', () => {
  assert.equal(c.roundUnits(7, 6, true), 12); assert.equal(c.roundUnits(12, 6, true), 12); assert.equal(c.roundUnits(8, 6, false), 6);
  const r = c.billable({ lines: '7\n1:25 Call\nnotes\n', unit: 6, up: true, rate: 100 });
  assert.equal(r.billed, 102); assert.equal(r.worked, 92); assert.equal(r.amount, 170); assert.deepEqual(r.skipped, ['notes']);
});
test('due dates', () => {
  const d = o => c.dueDate({ issued: '2026-12-16', net: 30, eom: false, weekday: false, ...o });
  assert.equal(d(), '2027-01-15'); assert.equal(d({ eom: true }), '2027-01-30'); assert.equal(d({ eom: true, weekday: true }), '2027-02-01');
  assert.equal(d({ issued: '2028-01-31', net: 29 }), '2028-02-29');
  near(c.discountApr(2, 10, 30), 37.24);
});
test('business days', () => {
  const b = { from: '2026-12-21', to: '2027-01-01', weekend: 'satsun', holidays: ['2026-12-25', '2027-01-01'], first: true };
  assert.deepEqual(c.businessDays(b), { work: 8, weekends: 2, hols: 2, total: 12 });
  assert.equal(c.businessDays({ ...b, first: false }).work, 7);
  assert.equal(c.businessDays({ ...b, weekend: 'none', holidays: [] }).work, 12);
  assert.equal(c.addBusinessDays({ ...b, from: '2026-12-24', count: 1 }), '2026-12-28');
  assert.equal(c.addBusinessDays({ ...b, from: '2026-12-21', count: 8 }), '2027-01-04');
});
test('Upwork views', () => {
  assert.equal(c.upwork({ view: 'keep', amount: 1000, fee: 10, withdrawal: 0.99 }).keep, 899.01);
  const b = c.upwork({ view: 'bid', amount: 1000, fee: 10, withdrawal: 0.99 }); assert.ok(b.keep >= 1000 && b.keep < 1000.02);
  assert.equal(c.upwork({ view: 'client', amount: 1000, clientFee: 5, start: 4.99 }).total, 1054.99);
});
test('markup and margin', () => {
  near(c.markup({ solve: 'markup', cost: 80, markup: 25 }).margin, 20); near(c.markup({ solve: 'margin', cost: 80, margin: 20 }).price, 100);
  near(c.markup({ solve: 'price', cost: 80, price: 100 }).markup, 25);
});
test('self-employment tax', () => {
  const b = { income: 60000, expenses: 10000, wages: 0, year: 2026, status: 'single' };
  near(c.selfEmployment(b).tax, 7064.775); near(c.selfEmployment(b).deduction, 3532.3875);
  assert.equal(c.selfEmployment({ ...b, income: 10400 }).tax, 0);
  near(c.selfEmployment({ ...b, wages: 184500 }).ss, 0);
  near(c.selfEmployment({ ...b, income: 310000 }).extra, (300000 * .9235 - 200000) * .009);
  near(c.selfEmployment({ ...b, income: 310000 }).ss, 184500 * .124);
});
test('Stripe and PayPal reverse mode never falls short', () => {
  for (const [p, f] of [[2.9, .3], [1.5, .2], [3, 0], [5.4, .3]]) for (let a = 5; a < 2000; a += 13.13) { const amount = c.round2(a); assert.ok(c.paymentFee({ amount, percent: p, fixed: f, mode: 'receive' }).net >= amount); }
});
test('estimated tax dates and safe harbour', () => {
  assert.deepEqual(c.estimatedDates(2026), ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15']);
  assert.deepEqual(c.estimatedDates(2027), ['2027-04-15', '2027-06-15', '2027-09-15', '2028-01-18']); // Sat, then Martin Luther King Jr. Day
  assert.equal(c.estimatedDates(2022)[0], '2022-04-18'); assert.equal(c.estimatedDates(2023)[2], '2023-09-15'); assert.equal(c.estimatedDates(2024)[1], '2024-06-17');
  const b = { mode: 'known', known: 20000, profit: 0, rate: 0, prior: 12000, high: false, withheld: 0, paid: 0, year: 2027, status: 'single' };
  assert.equal(c.estimatedTax(b).need, 12000); near(c.estimatedTax({ ...b, high: true }).need, 13200); assert.equal(c.estimatedTax({ ...b, prior: 0 }).need, 18000);
  assert.deepEqual(c.estimatedTax({ ...b, paid: 4000 }).dates.map(d => d.due), [0, 2000, 3000, 3000]); assert.equal(c.estimatedTax({ ...b, withheld: 19500 }).need, 0);
  const e = c.estimatedTax({ ...b, mode: 'estimate', profit: 50000, rate: 12, prior: 0 }); near(e.current, 7064.775 + (50000 - 3532.3875) * .12);
});
test('retainer', () => {
  const r = c.retainer({ hours: 20, rate: 80, discount: 10, used: 26, rollover: 2, overage: 90 });
  assert.equal(r.fee, 1440); assert.equal(r.extraHours, 4); assert.equal(r.total, 1800); near(r.effective, 1800 / 26);
  assert.equal(c.retainer({ hours: 20, rate: 80, discount: 0, used: 15, rollover: 0, overage: 90 }).left, 5);
});
test('VAT both ways', () => {
  assert.deepEqual(c.vat({ direction: 'add', amount: 100, rate: 20 }), { net: 100, tax: 20, gross: 120 });
  assert.deepEqual(c.vat({ direction: 'remove', amount: 120, rate: 20 }), { net: 100, tax: 20, gross: 120 });
  for (let a = 1; a < 500; a += 7.77) { const g = c.round2(a), r = c.vat({ direction: 'remove', amount: g, rate: 18 }); near(r.net + r.tax, g, 1e-9); }
});
test('mileage rates by date, tier and cap', () => {
  const run = (scheme, lines, prior = 0) => c.mileage({ scheme, lines, prior, own: .5, today: '2026-12-16' });
  const us = run('us', '2026-06-30 100 A\n2026-07-01 100 B\n50 miles Today'); near(us.total, 72.5 + 76 + 38); assert.equal(us.trips[2].text, 'Today'); assert.equal(us.later, false);
  assert.equal(run('us', '2027-01-04 10').later, true); assert.equal(run('us', '2024-01-04 10').early.length, 1);
  near(run('uk', '2026-04-05 100\n2026-04-06 100').total, 45 + 55); near(run('uk', '2026-05-01 100', 9950).total, 50 * .55 + 50 * .25); near(run('uk', '2027-05-01 100', 10000).total, 35);
  near(run('ca', '2026-05-01 100', 4950).total, 50 * .73 + 50 * .67); near(run('au', '2026-08-01 6000').total, 4550); near(run('au', '2026-06-30 10').total, 8.8);
  near(run('own', '10 x\n2026-01-01, 20, y').total, 15); assert.deepEqual(run('us', '2026-12-01\nhello\n2026-13-45 10').skipped.length, 3);
});
test('photography, creator, meeting and Fiverr', () => {
  const p = c.photography({ shoot: 4, shootRate: 100, edit: 6, editRate: 50, expenses: 60, licence: 20, images: 25 }); assert.equal(p.total, 900); assert.equal(p.perImage, 36); assert.equal(p.perHour, 84);
  const b = { kind: 'ugc', videos: 3, videoRate: 200, posts: 1, views: 20000, cpm: 25, production: 100, discount: 10, ads: 2, adsPct: 30, handle: 1, handlePct: 50, exclusive: 0, exclusivePct: 50, raw: 10 };
  assert.equal(c.creatorRate(b).total, 540 + 324 + 270 + 54); assert.equal(c.creatorRate({ ...b, kind: 'post' }).base, 600);
  const m = c.meeting({ people: 6, basis: 'hourly', hourly: 50, salary: 0, overhead: 20, minutes: 45, times: 52 }); assert.equal(m.cost, 270); assert.equal(m.yearly, 14040);
  const f = { view: 'keep', amount: 100, tip: 10, fee: 20, buyerFee: 5.5, smallFee: 3.5, smallUnder: 200 };
  assert.equal(c.fiverr(f).keep, 88); assert.equal(c.fiverr(f).buyer, 109); assert.equal(c.fiverr({ ...f, amount: 200 }).buyer, 211);
  for (let a = 5; a < 900; a += 3.33) { const amount = c.round2(a); assert.ok(c.fiverr({ ...f, view: 'price', amount }).keep >= amount); }
});
test('agreements carry every choice', () => {
  const v = { from: 'Ana', to: 'Acme\n1 Road', project: 'Site', deliverables: 'Home\nAbout', fee: '1001', schedule: 'half', terms: '14', revisions: '2', start: '2027-01-04', end: '2027-02-01', owner: 'client', portfolio: true, secret: true, notice: '14', kill: '25', cap: true, late: '8', law: 'India', basis: 'fixed' };
  const text = JSON.stringify(compose('contract', v, n => 'X' + n, d => d)); for (const x of ['Ana will provide the services below to Acme', 'X500.5', '25%', 'law of India', 'two years', 'portfolio', '8% a year']) assert.ok(text.includes(x), x);
  for (const type of ['sow', 'contract']) for (const [h, ...parts] of compose(type, { ...v, milestones: 'One\nTwo', needs: 'Logo', excluded: 'Text', accept: '5' }, n => 'X' + n, d => d).sections) { assert.equal(typeof h, 'string'); for (const p of parts) assert.ok(typeof p === 'string' || (Array.isArray(p.list) && p.list.length), h); }
  const bare = JSON.stringify(compose('contract', { ...v, portfolio: false, secret: false, kill: '0', cap: false, late: '0', basis: 'hourly' }, n => 'X' + n, d => d)); for (const x of ['portfolio', 'two years', 'cancellation fee', 'limited to', 'interest', 'X500.5']) assert.ok(!bare.includes(x), x);
});
