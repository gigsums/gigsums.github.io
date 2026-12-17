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

// Reads "1:25 Call", "1h 25m edits", "1.5 hours", "85 min" or "85" (minutes) from the start of a line.
export function parseDuration(line) {
  const s = String(line).trim(); let m;
  if ((m = /^(\d+):([0-5]\d)(?!\d)/.exec(s))) return { minutes: +m[1] * 60 + +m[2], text: s.slice(m[0].length).trim() };
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?![a-z])(?:\s*(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)?(?![a-z\d]))?/i.exec(s))) return { minutes: +m[1] * 60 + +(m[2] || 0), text: s.slice(m[0].length).trim() };
  if ((m = /^(\d+(?:\.\d+)?)(?:\s*(?:minutes?|mins?|m)(?![a-z]))?(?![\d:])/i.exec(s))) return { minutes: +m[1], text: s.slice(m[0].length).trim() };
  return null;
}
export const roundUnits = (minutes, unit, up) => (unit ? (up ? Math.ceil(minutes / unit - 1e-9) : Math.round(minutes / unit)) * unit : minutes);
export function billable({ lines, unit, up, rate }) {
  const entries = [], skipped = [];
  for (const l of lines.split('\n').filter(x => x.trim())) { const p = parseDuration(l); p ? entries.push({ ...p, billed: roundUnits(p.minutes, unit, up) }) : skipped.push(l.trim()); }
  const worked = entries.reduce((a, e) => a + e.minutes, 0), billed = entries.reduce((a, e) => a + e.billed, 0);
  return { entries, skipped, worked, billed, amount: round2(billed / 60 * rate) };
}

const toTs = iso => Date.parse(iso + 'T00:00Z'), toIso = ts => new Date(ts).toISOString().slice(0, 10), DAY = 864e5;
export const addDays = (iso, n) => toIso(toTs(iso) + n * DAY);
export const monthEnd = iso => { const d = new Date(toTs(iso)); return toIso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); };
export function dueDate({ issued, net, eom, weekday }) {
  let d = addDays(eom ? monthEnd(issued) : issued, net);
  if (weekday) while ([0, 6].includes(new Date(toTs(d)).getUTCDay())) d = addDays(d, 1);
  return d;
}
// Yearly rate a client gives up by paying on the due date in place of taking the early discount.
export const discountApr = (percent, within, net) => percent / (100 - percent) * 365 / (net - within) * 100;

export const WEEKENDS = { satsun: [6, 0], frisat: [5, 6], sun: [0], none: [] };
export function businessDays({ from, to, weekend, holidays, first }) {
  if (toTs(from) > toTs(to)) [from, to] = [to, from];
  const off = WEEKENDS[weekend], hol = new Set(holidays); let work = 0, weekends = 0, hols = 0, total = 0;
  for (let t = toTs(from) + (first ? 0 : DAY); t <= toTs(to); t += DAY) { total++; if (off.includes(new Date(t).getUTCDay())) weekends++; else if (hol.has(toIso(t))) hols++; else work++; }
  return { work, weekends, hols, total };
}
export function addBusinessDays({ from, count, weekend, holidays }) {
  const off = WEEKENDS[weekend], hol = new Set(holidays); let t = toTs(from), left = Math.floor(count);
  while (left > 0) { t += DAY; if (!off.includes(new Date(t).getUTCDay()) && !hol.has(toIso(t))) left--; }
  return toIso(t);
}

export function upwork({ view, amount, fee, withdrawal, clientFee, start }) {
  if (view === 'client') return { fee: round2(amount * pct(clientFee)), total: round2(amount + round2(amount * pct(clientFee)) + start) };
  const bid = view === 'bid' ? Math.ceil(round2((amount + withdrawal) / (1 - pct(fee)) * 100) - 1e-6) / 100 : amount;
  const taken = round2(bid * pct(fee));
  return { bid, fee: taken, keep: round2(bid - taken - withdrawal) };
}

export function markup({ solve, cost, markup: mu, margin, price }) {
  const p = solve === 'markup' ? cost * (1 + pct(mu)) : solve === 'margin' ? cost / (1 - pct(margin)) : price;
  const profit = p - cost;
  return { price: p, profit, markup: cost ? profit / cost * 100 : 0, margin: p ? profit / p * 100 : 0 };
}

// US Schedule SE: 12.4% up to the wage base (shared with W2 wages), 2.9% on everything, 0.9% extra above the filing threshold.
export const MEDICARE_THRESHOLD = { single: 200000, joint: 250000, separate: 125000, head: 200000 };
export function selfEmployment({ income, expenses, wages, year, status }) {
  const profit = income - expenses, base = Math.max(0, profit) * 0.9235;
  if (base < 400) return { profit, base, ss: 0, medicare: 0, extra: 0, tax: 0, deduction: 0, total: 0 };
  const ss = Math.min(base, Math.max(0, WAGE_BASE[year] - wages)) * 0.124, medicare = base * 0.029;
  const extra = Math.max(0, base - Math.max(0, MEDICARE_THRESHOLD[status] - wages)) * 0.009;
  return { profit, base, ss, medicare, extra, tax: ss + medicare, deduction: (ss + medicare) / 2, total: ss + medicare + extra };
}

// US estimated tax dates: the 15th of April, June, September and January, moved past weekends, Martin Luther King Jr. Day and Emancipation Day.
export function estimatedDates(year) {
  return [[year, 4], [year, 6], [year, 9], [year + 1, 1]].map(([y, m]) => {
    let d = `${y}-${String(m).padStart(2, '0')}-15`;
    for (;;) {
      const t = new Date(toTs(d)), w = t.getUTCDay(), day = t.getUTCDate(), month = t.getUTCMonth() + 1;
      const holiday = (month === 1 && w === 1 && day > 14 && day < 22) || (month === 4 && ((day === 16 && w > 0 && w < 6) || (day === 15 && w === 5) || (day === 17 && w === 1)));
      if (w && w < 6 && !holiday) return d;
      d = addDays(d, 1);
    }
  });
}
export function estimatedTax({ mode, known, profit, rate, prior, high, withheld, paid, year, status }) {
  const se = selfEmployment({ income: profit, expenses: 0, wages: 0, year, status });
  const income = Math.max(0, profit - se.deduction) * pct(rate), current = mode === 'known' ? known : se.total + income;
  const safeNow = current * .9, safePrior = prior * (high ? 1.1 : 1), target = prior ? Math.min(safeNow, safePrior) : safeNow;
  const small = current - withheld < 1000, need = small ? 0 : Math.max(0, target - withheld), quarter = round2(need / 4);
  let left = paid;
  const dates = estimatedDates(year).map(date => { const covered = Math.min(quarter, left); left -= covered; return { date, due: round2(quarter - covered) }; });
  return { se: se.total, income, current, safeNow, safePrior, target, small, need, quarter, dates };
}

export function retainer({ hours, rate, discount, used, rollover, overage }) {
  const full = hours * rate, fee = round2(full * (1 - pct(discount))), included = hours + rollover;
  const extraHours = Math.max(0, used - included), extra = round2(extraHours * overage);
  return { full, fee, saving: round2(full - fee), included, extraHours, extra, left: Math.max(0, included - used), total: round2(fee + extra), effective: used ? (fee + extra) / used : 0 };
}

export function vat({ direction, amount, rate }) {
  if (direction === 'add') { const tax = round2(amount * pct(rate)); return { net: amount, tax, gross: round2(amount + tax) }; }
  const net = round2(amount / (1 + pct(rate))); return { net, tax: round2(amount - net), gross: amount };
}

// Published mileage rates. Each band: [first day, rate, rate after the limit].
export const MILEAGE = {
  us: { unit: 'miles', cur: 'USD', until: '2026-12-31', bands: [['2025-01-01', .70], ['2026-01-01', .725], ['2026-07-01', .76]], start: '01-01' },
  uk: { unit: 'miles', cur: 'GBP', until: '2028-04-05', limit: 10000, bands: [['2011-04-06', .45, .25], ['2026-04-06', .55, .25], ['2027-04-06', .55, .35]], start: '04-06' },
  ca: { unit: 'km', cur: 'CAD', until: '2026-12-31', limit: 5000, bands: [['2025-01-01', .72, .66], ['2026-01-01', .73, .67]], start: '01-01' },
  au: { unit: 'km', cur: 'AUD', until: '2027-06-30', limit: 5000, bands: [['2024-07-01', .88, 0], ['2026-07-01', .91, 0]], start: '07-01' },
};
export function mileage({ lines, scheme, own, prior, today }) {
  const s = MILEAGE[scheme], trips = [], skipped = [], early = [];
  for (const line of lines.split('\n').map(l => l.trim()).filter(Boolean)) {
    const m = /^(?:(\d{4}-\d\d-\d\d)[\s,]+)?(\d+(?:\.\d+)?)(?:\s*(?:miles?|mi|kms?)\b)?(?![\d.\-/:])[\s,]*(.*)$/i.exec(line), date = m?.[1] || today;
    if (!m || Number.isNaN(toTs(date)) || toIso(toTs(date)) !== date) { skipped.push(line); continue; }
    if (s && date < s.bands[0][0]) { early.push(line); continue; }
    trips.push({ date, distance: +m[2], text: m[3] });
  }
  trips.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const year = d => (d.slice(5) >= s.start ? +d.slice(0, 4) : +d.slice(0, 4) - 1), run = {};
  if (s && trips.length) run[year(trips.at(-1).date)] = prior;
  for (const t of trips) {
    if (!s) { t.amount = round2(t.distance * own); continue; }
    const [, high, low] = s.bands.findLast(b => b[0] <= t.date), y = year(t.date), before = run[y] || 0;
    const first = s.limit ? Math.min(t.distance, Math.max(0, s.limit - before)) : t.distance;
    run[y] = before + t.distance; t.rate = high; t.amount = round2(first * high + (t.distance - first) * (low || 0));
    if (first < t.distance) t.over = true;
  }
  return { trips, skipped, early, later: !!s && trips.some(t => t.date > s.until), distance: trips.reduce((a, t) => a + t.distance, 0), total: round2(trips.reduce((a, t) => a + t.amount, 0)) };
}

export function photography({ shoot, shootRate, edit, editRate, expenses, licence, images }) {
  const creative = round2(shoot * shootRate + edit * editRate), licenceFee = round2(creative * pct(licence)), total = round2(creative + licenceFee + expenses), hours = shoot + edit;
  return { creative, licenceFee, total, perImage: images ? total / images : 0, perHour: hours ? (total - expenses) / hours : 0 };
}

export function creatorRate({ kind, videos, videoRate, posts, views, cpm, production, discount, ads, adsPct, handle, handlePct, exclusive, exclusivePct, raw }) {
  const base = round2(kind === 'ugc' ? videos * videoRate : posts * (views / 1000 * cpm + production)), off = round2(base * pct(discount)), b = base - off;
  const adsFee = round2(b * pct(adsPct) * ads), handleFee = round2(b * pct(handlePct) * handle), exclusiveFee = round2(b * pct(exclusivePct) * exclusive), rawFee = round2(b * pct(raw));
  return { base, off, adsFee, handleFee, exclusiveFee, rawFee, total: round2(b + adsFee + handleFee + exclusiveFee + rawFee) };
}

export function meeting({ people, basis, hourly, salary, overhead, minutes, times }) {
  const wage = (basis === 'salary' ? salary / 2080 : hourly) * (1 + pct(overhead)), perHour = wage * people;
  return { wage, perHour, perMinute: perHour / 60, cost: round2(perHour * minutes / 60), yearly: round2(perHour * minutes / 60 * times), hours: people * minutes / 60 };
}

export function fiverr({ view, amount, tip, fee, buyerFee, smallFee, smallUnder }) {
  let price = amount;
  if (view === 'price') { price = Math.ceil(round2(amount / (1 - pct(fee)) * 100) - 1e-6) / 100; tip = 0; }
  const taken = round2((price + tip) * pct(fee)), service = round2(price * pct(buyerFee)), small = price && price < smallUnder ? smallFee : 0;
  return { price, taken, keep: round2(price + tip - taken), service, small, buyer: round2(price + service + small) };
}
