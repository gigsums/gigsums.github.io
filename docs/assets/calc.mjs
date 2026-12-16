// Pure calculation functions. Percentages are whole numbers (25 means 25%). Tested in test/calc.test.mjs.
export const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const pct = n => n / 100;

export function hourlyRate({ takeHome, costs, tax, weeksOff, hoursWeek, billable }) {
  const beforeTax = takeHome / (1 - pct(tax));
  const revenue = beforeTax + costs;
  const hours = Math.max(0, 52 - weeksOff) * hoursWeek * pct(billable);
  return { taxAmount: beforeTax - takeHome, revenue, hours, rate: revenue / hours };
}

export function quote({ hours, rate, buffer, expenses, rush, discount, fee, vat, deposit }) {
  const labour = hours * rate;
  const bufferAmount = labour * pct(buffer);
  const rushAmount = (labour + bufferAmount) * pct(rush);
  const work = labour + bufferAmount + rushAmount;
  const discountAmount = work * pct(discount);
  const beforeFee = work - discountAmount + expenses;
  const net = beforeFee / (1 - pct(fee));
  const vatAmount = net * pct(vat);
  const total = net + vatAmount;
  return { labour, bufferAmount, rushAmount, discountAmount, feeAmount: net - beforeFee, net, vatAmount, total, deposit: total * pct(deposit) };
}

export function setAside({ income, vat, costs, rate }) {
  const net = income / (1 + pct(vat));
  const vatPart = income - net;
  const profit = Math.max(0, net - costs);
  const tax = profit * pct(rate);
  return { net, vatPart, profit, tax, aside: vatPart + tax, keep: income - vatPart - tax - costs };
}

export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);
export const ukFixedSum = debt => (debt <= 0 ? 0 : debt < 1000 ? 40 : debt < 10000 ? 70 : 100);

export function lateFee({ amount, due, paid, grace, method, flat, monthly, annual, base }) {
  const daysLate = Math.max(0, daysBetween(due, paid));
  const past = daysLate > grace;
  const days = past ? daysLate : 0;
  let interest = 0, fixed = 0;
  if (method === 'flat') fixed = past ? flat : 0;
  if (method === 'monthly') interest = amount * pct(monthly) * days / 30;
  if (method === 'annual') interest = amount * pct(annual) * days / 365;
  if (method === 'uk') { interest = amount * pct(8 + base) * days / 365; fixed = past ? ukFixedSum(amount) : 0; }
  return { daysLate, days, interest: round2(interest), fixed, total: round2(amount + interest + fixed), perDay: days ? interest / days : 0 };
}

export function paymentFee({ amount, percent, fixed, mode }) {
  // "receive": amount is what should land; find the smallest charge, in cents, that covers it.
  let charge = amount;
  if (mode === 'receive') {
    charge = amount > 0 ? Math.max(0, Math.floor((amount + fixed) / (1 - pct(percent)) * 100) / 100 - 0.02) : 0;
    charge = round2(charge);
    while (amount > 0 && round2(charge - round2(charge * pct(percent) + fixed)) < amount) charge = round2(charge + 0.01);
  }
  const fee = charge > 0 ? round2(charge * pct(percent) + fixed) : 0;
  return { charge, fee, net: round2(charge - fee), effective: charge ? fee / charge * 100 : 0 };
}

// US Social Security wage base by year (SSA).
export const WAGE_BASE = { 2026: 184500, 2027: 192300 };
export const employeeFica = (wage, year) => Math.min(wage, WAGE_BASE[year]) * 0.062 + wage * 0.0145;
export function seTax(profit, year) {
  const base = Math.max(0, profit) * 0.9235;
  return Math.min(base, WAGE_BASE[year]) * 0.124 + base * 0.029;
}
function solve(f, target) { // f rises with x
  let lo = 0, hi = 1e8;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; f(m) < target ? (lo = m) : (hi = m); }
  return hi;
}
export function w2vs1099({ direction, salary, benefits, rate, hours, costs, year }) {
  const contractorNet = gross => gross - costs - seTax(gross - costs, year);
  const employeeNet = wage => wage + benefits - employeeFica(wage, year);
  if (direction === 'to1099') {
    const value = employeeNet(salary);
    const gross = solve(contractorNet, value);
    return { fica: employeeFica(salary, year), value, gross, seTax: seTax(gross - costs, year), rate: gross / hours, w2Hourly: salary / 2080 };
  }
  const gross = rate * hours;
  const value = contractorNet(gross);
  const wage = value <= benefits ? 0 : solve(employeeNet, value);
  return { gross, seTax: seTax(gross - costs, year), value, salary: wage, fica: employeeFica(wage, year), w2Hourly: wage / 2080 };
}

export function dayRate({ direction, salary, uplift, rate, holiday, publicHols, sick, gaps, hoursDay }) {
  const days = 260 - holiday - publicHols - sick - gaps;
  if (direction === 'toDay') {
    const target = salary * (1 + pct(uplift));
    return { days, target, day: target / days, hour: target / days / hoursDay };
  }
  const gross = rate * days;
  return { days, gross, salary: gross / (1 + pct(uplift)), hour: rate / hoursDay };
}

const mins = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
export function shiftMinutes(start, end) { // an end before the start means it finished the next day
  const a = mins(start), b = mins(end);
  if (a === null || b === null) return 0;
  return b >= a ? b - a : b + 1440 - a;
}
export function timeCard({ days, rounding, otAfter, otRate, rate }) {
  const rows = days.map(d => {
    let m = Math.max(0, shiftMinutes(d.in1, d.out1) + shiftMinutes(d.in2, d.out2) - (d.brk || 0));
    if (rounding) m = Math.round(m / rounding) * rounding;
    return m;
  });
  const weeks = [];
  for (let i = 0; i < rows.length; i += 7) {
    const total = rows.slice(i, i + 7).reduce((a, b) => a + b, 0);
    const ot = otAfter > 0 ? Math.max(0, total - otAfter * 60) : 0;
    weeks.push({ total, ot, regular: total - ot });
  }
  const total = weeks.reduce((a, w) => a + w.total, 0), ot = weeks.reduce((a, w) => a + w.ot, 0);
  return { rows, weeks, total, ot, pay: ((total - ot) + ot * otRate) / 60 * rate };
}

export function invoiceTotals({ items, discount, taxRate }) {
  const lines = items.map(i => round2(i.qty * i.price));
  const subtotal = round2(lines.reduce((a, b) => a + b, 0));
  const discountAmount = round2(subtotal * pct(discount));
  const tax = round2((subtotal - discountAmount) * pct(taxRate));
  return { lines, subtotal, discountAmount, tax, total: round2(subtotal - discountAmount + tax) };
}

// Minutes a zone is ahead of UTC at a given instant, daylight saving included.
export function zoneOffset(ts, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ts).map(x => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ts) / 6e4);
}
export function zonedToUtc(date, hour, zone) { // local wall time in a zone to a UTC instant
  const wall = Date.parse(date + 'T00:00Z') + hour * 36e5;
  let ts = wall - zoneOffset(wall, zone) * 6e4;
  return wall - zoneOffset(ts, zone) * 6e4;
}
export function localParts(ts, zone) {
  const d = new Date(ts + zoneOffset(ts, zone) * 6e4);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes(), weekday: d.getUTCDay(), date: d.toISOString().slice(0, 10) };
}
