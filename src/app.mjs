// Shared runtime: reads the form, draws the worked sum, remembers inputs on this device.
import * as calc from './calc.mjs';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gs:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('gs:' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('gs:' + k); } catch {} },
};
export const money = (n, cur) => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n);
export const num = (n, d = 1) => new Intl.NumberFormat(undefined, { maximumFractionDigits: d }).format(n);
export const isoDay = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export async function copy(button, text) {
  const was = button.dataset.was ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { prompt('Copy this:', text); }
  setTimeout(() => (button.textContent = was), 1600);
}
export function readForm(form) {
  const v = {};
  for (const i of form.elements) if (i.name && (i.type !== 'radio' || i.checked)) v[i.name] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Math.max(+i.min || 0, Math.min(i.max === '' ? Infinity : +i.max, +i.value || 0)) : i.value;
  return v;
}
export function rawForm(form) { return Object.fromEntries([...form.elements].filter(i => i.name && i.type !== 'file' && (i.type !== 'radio' || i.checked)).map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value])); }
export function fillForm(form, v) { for (const i of form.elements) if (i.name && i.type !== 'file' && v && i.name in v) i.type === 'radio' ? (i.checked = i.value === v[i.name]) : i.type === 'checkbox' ? (i.checked = v[i.name] === true || v[i.name] === 'true') : (i.value = v[i.name]); }

// Each view returns { rows: [[label, text]], total: [label, text], note } or { ask } when an input needs a value.
const views = {
  rate(v, m) {
    const r = calc.hourlyRate(v);
    if (!(r.hours > 0)) return { ask: 'Enter your working hours and billable share to see the rate.' };
    return { rows: [['Take-home pay', m(v.takeHome)], [`Tax at ${num(v.tax)}%`, '+ ' + m(r.taxAmount)], ['Business costs', '+ ' + m(v.costs)], ['Income to bill in a year', m(r.revenue)], ['Billable hours in a year', '÷ ' + num(r.hours, 0)]],
      total: ['Hourly rate', m(r.rate)], note: `That is ${m(r.rate * 8)} for an 8-hour day, or ${m(r.revenue / 12)} billed in an average month.` };
  },
  quote(v, m) {
    const r = calc.quote(v), rows = [[`${num(v.hours)} hours at ${m(v.rate)}`, m(r.labour)]];
    if (r.bufferAmount) rows.push([`Buffer, ${num(v.buffer)}%`, '+ ' + m(r.bufferAmount)]);
    if (r.rushAmount) rows.push([`Rush fee, ${num(v.rush)}%`, '+ ' + m(r.rushAmount)]);
    if (r.discountAmount) rows.push([`Discount, ${num(v.discount)}%`, '− ' + m(r.discountAmount)]);
    if (v.expenses) rows.push(['Expenses', '+ ' + m(v.expenses)]);
    if (r.feeAmount) rows.push([`Platform or payment fee, ${num(v.fee)}%`, '+ ' + m(r.feeAmount)]);
    if (r.vatAmount) rows.push([`VAT, GST or sales tax, ${num(v.vat)}%`, '+ ' + m(r.vatAmount)]);
    return { rows, total: ['Quote', m(r.total)], note: v.deposit ? `Deposit to start: ${m(r.deposit)}. Balance on delivery: ${m(r.total - r.deposit)}.` : '' };
  },
  aside(v, m) {
    const r = calc.setAside(v), rows = [['Payment received', m(v.income)]];
    if (r.vatPart) rows.push([`VAT or GST inside it, ${num(v.vat)}%`, m(r.vatPart)]);
    if (v.costs) rows.push(['Costs for this job', '− ' + m(v.costs)]);
    rows.push(['Profit', m(r.profit)], [`Income tax and contributions, ${num(v.rate)}%`, m(r.tax)]);
    return { rows, total: ['Move to tax savings', m(r.aside)], note: `${m(r.keep)} is yours to spend after tax and costs.` };
  },
  late(v, _, cur) {
    const m = n => money(n, v.method === 'uk' ? 'GBP' : cur);
    if (!v.due || !v.paid) return { ask: 'Enter the due date and the date to charge up to.' };
    const r = calc.lateFee(v), rows = [['Invoice amount', m(v.amount)], ['Days past due', num(r.daysLate, 0)]];
    if (v.method !== 'flat') rows.push([{ monthly: `Interest, ${num(v.monthly, 2)}% a month`, annual: `Interest, ${num(v.annual, 2)}% a year`, uk: `Statutory interest, ${num(8 + v.base, 2)}% a year` }[v.method], '+ ' + m(r.interest)]);
    if (v.method === 'flat' || v.method === 'uk') rows.push([v.method === 'uk' ? 'Fixed recovery sum' : 'Flat late fee', '+ ' + m(r.fixed)]);
    return { rows, total: ['Total due', m(r.total)], note: !r.days ? (r.daysLate ? 'This invoice is inside the grace period, so the original amount is due.' : 'This invoice is on time, so the original amount is due.') : r.perDay ? `Interest grows by ${m(r.perDay)} a day.` : '' };
  },
  paypal(v, m) {
    if (v.percent >= 100) return { ask: 'Enter a percentage fee below 100.' };
    const p = v.percent + v.cross + (v.conv || 0), r = calc.paymentFee({ ...v, percent: p });
    const rows = [['Client pays', m(r.charge)], [`Fee: ${num(p, 2)}% + ${m(v.fixed)}`, '− ' + m(r.fee)]];
    return v.mode === 'receive'
      ? { rows: [['You want to receive', m(v.amount)], [`Fee: ${num(p, 2)}% + ${m(v.fixed)}`, '+ ' + m(r.fee)]], total: ['Ask the client for', m(r.charge)], note: `The fee works out at ${num(r.effective, 2)}% of the payment.` }
      : { rows, total: ['You receive', m(r.net)], note: `The fee works out at ${num(r.effective, 2)}% of the payment.` };
  },
  w2(v) {
    const m = n => money(n, 'USD');
    if (!v.hours) return { ask: 'Enter the hours you expect to bill in a year.' };
    const r = calc.w2vs1099({ ...v, year: +v.year });
    if (v.direction === 'to1099') return { rows: [['W2 salary', m(v.salary)], ['Employer benefits', '+ ' + m(v.benefits)], ['Social Security and Medicare you pay as an employee', '− ' + m(r.fica)], ['Value of the job before income tax', m(r.value)], ['Self-employment tax on 1099 profit', '+ ' + m(r.seTax)], ['Business costs', '+ ' + m(v.costs)], ['1099 income to match', m(r.gross)], ['Billable hours', '÷ ' + num(v.hours, 0)]],
      total: ['Matching 1099 rate', m(r.rate) + '/hr'], note: `The same W2 salary is ${m(r.w2Hourly)} an hour over 2,080 paid hours.` };
    return { rows: [[`${num(v.hours, 0)} hours at ${m(v.rate)}`, m(r.gross)], ['Business costs', '− ' + m(v.costs)], ['Self-employment tax', '− ' + m(r.seTax)], ['Value before income tax', m(r.value)], ['Benefits an employer would cover', '− ' + m(v.benefits)], ['Employee Social Security and Medicare', '+ ' + m(r.fica)]],
      total: ['Matching W2 salary', m(r.salary)], note: `That is ${m(r.w2Hourly)} an hour over 2,080 paid hours.` };
  },
  day(v, m) {
    const r = calc.dayRate(v);
    if (r.days <= 0 || !v.hoursDay) return { ask: 'Enter hours per day, and leave at least one working day in the year.' };
    const off = v.holiday + v.publicHols + v.sick + v.gaps;
    if (v.direction === 'toDay') return { rows: [['Salary to match', m(v.salary)], [`Benefits and overheads, ${num(v.uplift)}%`, '+ ' + m(r.target - v.salary)], ['Income to bill', m(r.target)], [`Days billed (260 − ${num(off, 0)})`, '÷ ' + num(r.days, 0)]], total: ['Day rate', m(r.day)], note: `That is ${m(r.hour)} an hour over a ${num(v.hoursDay)}-hour day.` };
    return { rows: [['Day rate', m(v.rate)], [`Days billed (260 − ${num(off, 0)})`, '× ' + num(r.days, 0)], ['Billed in a year', m(r.gross)], [`Benefits and overheads, ${num(v.uplift)}%`, '− ' + m(r.gross - r.salary)]], total: ['Matching salary', m(r.salary)], note: `Your rate is ${m(r.hour)} an hour over a ${num(v.hoursDay)}-hour day.` };
  },
};
Object.assign(views, {
  hours(v, m) {
    const unit = +v.unit, r = calc.billable({ lines: v.lines, unit, up: v.round === 'up', rate: v.rate });
    if (!r.entries.length) return { ask: 'Enter one task per line, starting with the time.' };
    const rows = r.entries.slice(0, 60).map(e => [e.text || 'Entry', `${clock(e.minutes)} → ${dec(e.billed)}`]);
    if (r.entries.length > 60) rows.push([`${r.entries.length - 60} more entries`, 'included']);
    rows.push(['Time worked', clock(r.worked)], ['Hours to bill', dec(r.billed)], ['Hourly rate', '× ' + m(v.rate)]);
    return { rows, total: ['Amount to bill', m(r.amount)], note: skipNote(r.skipped) };
  },
  decimal(v) {
    const r = calc.billable({ lines: v.lines, unit: 0, up: true, rate: 0 });
    if (!r.entries.length) return { ask: 'Enter a time, such as 45, 1:25 or 1h 25m.' };
    const rows = r.entries.slice(0, 100).map(e => [clock(e.minutes) + (e.text ? ' ' + e.text : ''), dec(e.minutes)]);
    if (r.entries.length > 100) rows.push([`${r.entries.length - 100} more entries`, 'included']);
    return { rows, total: [r.entries.length > 1 ? 'Total decimal hours' : 'Decimal hours', dec(r.worked)], note: [`${num(r.worked, 2)} minutes, or ${clock(r.worked)} in hours and minutes.`, skipNote(r.skipped)].filter(Boolean).join(' ') };
  },
  due(v, m) {
    if (!v.issued) return { ask: 'Enter the invoice date.' };
    const net = v.terms === 'custom' ? Math.floor(v.days) : +v.terms, due = calc.dueDate({ issued: v.issued, net, eom: v.eom, weekday: v.weekday });
    const rows = [['Invoice date', day(v.issued)], ['Terms', net ? `Net ${net}${v.eom ? ' from the end of the month' : ''}` : v.eom ? 'End of month' : 'Due on receipt']], left = calc.daysBetween(isoDay(0), due), span = calc.daysBetween(v.issued, due);
    if (v.discount && v.within < span) rows.push([`Early payment by ${day(calc.addDays(v.issued, Math.floor(v.within)))}`, m(v.amount * (1 - v.discount / 100))], ['Saved by paying early', m(v.amount * v.discount / 100)], ['Same as a yearly return of', num(calc.discountApr(v.discount, v.within, span)) + '%']);
    return { rows, total: ['Due date', day(due)], note: `${new Date(due + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' })}, ${left > 0 ? `${left} ${left === 1 ? 'day' : 'days'} from today` : left ? `${-left} ${left === -1 ? 'day' : 'days'} ago` : 'today'}.` };
  },
  bdays(v) {
    if (!v.from || (v.direction === 'count' && !v.to)) return { ask: 'Enter your dates to see the result.' };
    const holidays = v.holidays.match(/\d{4}-\d\d-\d\d/g) || [], names = { satsun: 'Saturdays and Sundays', frisat: 'Fridays and Saturdays', sun: 'Sundays', none: 'Weekend days' };
    if (v.direction === 'add') { const d = calc.addBusinessDays({ ...v, count: Math.min(v.count, 20000), holidays }); return { rows: [['Start date', day(v.from)], ['Business days to add', '+ ' + num(Math.floor(v.count), 0)], ['Calendar days that takes', num(calc.daysBetween(v.from, d), 0)]], total: ['End date', day(d)], note: new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' }) + '.' }; }
    if (Math.abs(calc.daysBetween(v.from, v.to)) > 40000) return { ask: 'Choose dates within 100 years of each other.' };
    const r = calc.businessDays({ ...v, holidays });
    return { rows: [['Calendar days', num(r.total, 0)], [names[v.weekend], '− ' + num(r.weekends, 0)], ['Holidays on working days', '− ' + num(r.hols, 0)]], total: ['Business days', num(r.work, 0)], note: `At 8 hours a day, that is ${num(r.work * 8, 0)} working hours.` };
  },
  upwork(v) {
    const m = n => money(n, 'USD'), r = calc.upwork(v);
    if (v.view === 'client') return { rows: [['Freelancer’s price', m(v.amount)], [`Marketplace fee, ${num(v.clientFee, 2)}%`, '+ ' + m(r.fee)], ['Contract initiation fee', '+ ' + m(v.start)]], total: ['Client pays', m(r.total)], note: 'Taxes may be added, depending on where the client is.' };
    const fee = [`Upwork service fee, ${num(v.fee, 2)}%`, (v.view === 'bid' ? '+ ' : '− ') + m(r.fee)], w = v.withdrawal ? [['Withdrawal fee', (v.view === 'bid' ? '+ ' : '− ') + m(v.withdrawal)]] : [];
    return v.view === 'bid' ? { rows: [['You want to keep', m(v.amount)], fee, ...w], total: ['Bid', m(r.bid)], note: 'Connects for the proposal are paid separately.' } : { rows: [['Client pays you', m(v.amount)], fee, ...w], total: ['You keep', m(Math.max(0, r.keep))], note: 'Before income tax. Connects for the proposal are paid separately.' };
  },
  markup(v, m) {
    if (v.solve === 'margin' && v.margin >= 100) return { ask: 'Enter a margin below 100%.' };
    const r = calc.markup(v), rows = [['Your cost', m(v.cost)], ['Profit', (r.profit < 0 ? '− ' : '+ ') + m(Math.abs(r.profit))], ['Markup on cost', num(r.markup, 2) + '%'], ['Margin on price', num(r.margin, 2) + '%']];
    return v.solve === 'price' ? { rows: [rows[0], ['Your price', m(v.price)], rows[1], rows[2]], total: ['Profit margin', num(r.margin, 2) + '%'], note: r.profit < 0 ? 'This price is below your cost.' : `You keep ${m(r.profit)} from each sale before overheads and tax.` } : { rows, total: ['Price to charge', m(r.price)], note: `A ${num(r.markup)}% markup is the same as a ${num(r.margin)}% margin.` };
  },
  setax(v) {
    const m = n => money(n, 'USD'), r = calc.selfEmployment({ ...v, year: +v.year });
    const rows = [['Profit', m(r.profit)], ['Taxable share, 92.35%', m(r.base)]];
    if (!r.total) return { rows, total: ['Self-employment tax', m(0)], note: 'Self-employment tax starts once the taxable share reaches $400.' };
    rows.push(['Social Security, 12.4%', m(r.ss)], ['Medicare, 2.9%', '+ ' + m(r.medicare)]);
    if (r.extra) rows.push(['Additional Medicare, 0.9%', '+ ' + m(r.extra)]);
    rows.push(['Deductible half', m(r.deduction)]);
    return { rows, total: ['Self-employment tax', m(r.total)], note: `That is ${num(r.total / r.profit * 100)}% of your profit, or ${m(r.total / 4)} a quarter. Income tax is separate.` };
  },
});
Object.assign(views, {
  estimated(v) {
    const m = n => money(n, 'USD'), r = calc.estimatedTax({ ...v, year: +v.year }), rows = [];
    if (v.mode === 'estimate') rows.push(['Self-employment tax', m(r.se)], [`Income tax at ${num(v.rate)}%`, '+ ' + m(r.income)]);
    rows.push(['Expected tax for the year', m(r.current)], ['90% of that', m(r.safeNow)]);
    if (v.prior) rows.push([`${v.high ? '110' : '100'}% of last year’s tax`, m(r.safePrior)]);
    if (v.withheld) rows.push(['Withheld from wages', '− ' + m(v.withheld)]);
    if (r.small) return { rows, total: ['Quarterly payments', m(0)], note: 'You expect to owe less than $1,000 after withholding, which the IRS generally allows you to pay with your return.' };
    rows.push(['To pay across the year', m(r.need)]);
    for (const d of r.dates) rows.push([day(d.date), d.due ? m(d.due) : 'Covered']);
    const next = r.dates.findIndex(d => d.date >= isoDay(0)), due = r.dates.slice(0, next + 1).reduce((a, d) => a + d.due, 0);
    if (next < 0) return { rows, total: ['Still to pay', m(r.dates.reduce((a, d) => a + d.due, 0))], note: 'All four dates for this tax year have passed. Paying soon keeps any penalty smaller.' };
    return { rows, total: [`Pay by ${day(r.dates[next].date)}`, m(due)], note: due > r.dates[next].due + .005 ? 'This includes amounts from earlier dates.' : `Each full quarterly payment is ${m(r.quarter)}.` };
  },
  retainer(v, m) {
    const r = calc.retainer(v), rows = [[`${num(v.hours, 2)} hours at ${m(v.rate)}`, m(r.full)]]; if (r.saving) rows.push([`Retainer discount, ${num(v.discount)}%`, '− ' + m(r.saving)]);
    if (v.view === 'fee') return { rows, total: ['Monthly retainer', m(r.fee)], note: `That is ${m(r.fee * 12)} a year${v.hours ? `, at ${m(r.fee / v.hours)} an hour` : ''}.` };
    rows.push(['Monthly retainer', m(r.fee)], ['Hours included this month', num(r.included, 2)], ['Hours used', num(v.used, 2)]);
    if (r.extraHours) rows.push([`${num(r.extraHours, 2)} extra hours at ${m(v.overage)}`, '+ ' + m(r.extra)]);
    return { rows, total: ['Invoice this month', m(r.total)], note: [r.left ? `${num(r.left, 2)} hours are left. Your agreement decides if they roll over.` : '', v.used ? `You earned ${m(r.effective)} for each hour worked.` : ''].filter(Boolean).join(' ') };
  },
  vat(v, m) {
    const r = calc.vat(v), india = v.country === 'IN:18:INR', half = calc.round2(r.tax / 2), add = v.direction === 'add', tax = india && v.split ? [[`CGST, ${num(v.rate / 2, 2)}%`, m(half)], [`SGST, ${num(v.rate / 2, 2)}%`, m(r.tax - half)]] : [[`Tax at ${num(v.rate, 2)}%`, m(r.tax)]];
    return add ? { rows: [['Price before tax', m(r.net)], ...tax], total: ['Price with tax', m(r.gross)] } : { rows: [['Price with tax', m(r.gross)], ...tax], total: ['Price before tax', m(r.net)], note: `Tax is ${num(v.rate / (100 + v.rate) * 100, 2)}% of the full price.` };
  },
  mileage(v, m) {
    const s = calc.MILEAGE[v.scheme], unit = s ? s.unit : v.unit, r = calc.mileage({ ...v, today: isoDay(0) }), cents = n => money(n, s.cur);
    if (!r.trips.length) return { ask: r.early.length ? 'These dates are earlier than the published rates here. Choose “My own rate” for them.' : 'Enter one trip per line: the date, the distance and a note.' };
    if (s) m = cents;
    const rows = r.trips.slice(0, 60).map(t => [`${day(t.date)}${t.text ? ', ' + t.text : ''}`, `${num(t.distance, 1)} ${unit} = ${m(t.amount)}`]);
    if (r.trips.length > 60) rows.push([`${r.trips.length - 60} more trips`, 'included']);
    rows.push(['Total distance', `${num(r.distance, 1)} ${unit}`]);
    const note = [r.trips.some(t => t.over) ? (v.scheme === 'au' ? 'Distance above 5,000 km in a year is outside this method.' : `Part of the distance is above ${num(s.limit, 0)} ${unit}, so the lower rate applies to it.`) : '', r.later ? 'Some trips are later than the rates published here, so they use the latest one. Check for a newer rate before you claim.' : '', r.early.length ? `Earlier than these rates, so left out: ${r.early.slice(0, 2).join('; ')}.` : '', r.skipped.length ? `Start these lines with a distance, or a date and a distance: ${r.skipped.slice(0, 3).join('; ')}.` : ''].filter(Boolean).join(' ');
    return { rows, total: ['Mileage claim', m(r.total)], note, csv: [['Date', 'Note', `Distance (${unit})`, `Amount (${s ? s.cur : v.cur})`], ...r.trips.map(t => [t.date, t.text, t.distance, t.amount.toFixed(2)]), ['Total', '', calc.round2(r.distance), r.total.toFixed(2)]] };
  },
  photo(v, m) {
    const r = calc.photography(v), rows = [[`Shooting, ${num(v.shoot, 2)} hours`, m(v.shoot * v.shootRate)], [`Editing and admin, ${num(v.edit, 2)} hours`, '+ ' + m(v.edit * v.editRate)]];
    if (r.licenceFee) rows.push([`Image licence, ${num(v.licence)}%`, '+ ' + m(r.licenceFee)]); if (v.expenses) rows.push(['Travel, assistant and hire', '+ ' + m(v.expenses)]);
    return { rows, total: ['Price for the shoot', m(r.total)], note: [v.images ? `That is ${m(r.perImage)} for each of ${num(v.images, 0)} images.` : '', r.perHour ? `After expenses, you earn ${m(r.perHour)} an hour across all your time.` : ''].filter(Boolean).join(' ') };
  },
  creator(v, m) {
    const r = calc.creatorRate(v), rows = [v.kind === 'ugc' ? [`${num(v.videos, 0)} videos at ${m(v.videoRate)}`, m(r.base)] : [`${num(v.posts, 0)} ${v.posts === 1 ? 'post' : 'posts'}, ${num(v.views, 0)} views each`, m(r.base)]];
    const add = (l, n) => n && rows.push([l, '+ ' + m(n)]); if (r.off) rows.push([`Bundle discount, ${num(v.discount)}%`, '− ' + m(r.off)]);
    const months = n => `${num(n)} ${n === 1 ? 'month' : 'months'}`; add(`Use in paid ads, ${months(v.ads)}`, r.adsFee); add(`Ads from your account, ${months(v.handle)}`, r.handleFee); add(`Exclusivity, ${months(v.exclusive)}`, r.exclusiveFee); add('Raw footage', r.rawFee);
    return { rows, total: ['Your quote', m(r.total)], note: r.total > r.base ? `Usage rights and extras add ${m(r.total - (r.base - r.off))} to the content price.` : 'This covers the content and normal use on the brand’s own pages.' };
  },
  meeting(v, m) {
    if (!v.people) return { ask: 'Enter how many people are in the meeting.' };
    const r = calc.meeting(v), rows = [['Cost per person, per hour', m(r.wage)], ['People', '× ' + num(v.people, 0)], ['Length', `${num(v.minutes, 0)} minutes`], ['Working time used', `${num(r.hours, 2)} hours`]];
    return { rows, total: ['This meeting costs', m(r.cost)], note: `${m(r.perMinute)} a minute.${v.times > 1 ? ` Held ${num(v.times, 0)} times a year, it comes to ${m(r.yearly)}.` : ''}` };
  },
  fiverr(v) {
    const m = n => money(n, 'USD'), r = calc.fiverr(v);
    if (v.view === 'buyer') { const rows = [['Gig price', m(r.price)], [`Service fee, ${num(v.buyerFee, 2)}%`, '+ ' + m(r.service)]]; if (r.small) rows.push([`Small order fee, under ${m(v.smallUnder)}`, '+ ' + m(r.small)]); return { rows, total: ['Buyer pays', m(r.buyer)], note: `The seller keeps ${m(calc.round2(r.price * (1 - v.fee / 100)))} of this. Local taxes may be added at checkout.` }; }
    if (v.view === 'price') return { rows: [['You want to keep', m(v.amount)], [`Fiverr’s share, ${num(v.fee, 2)}%`, '+ ' + m(r.taken)]], total: ['Set your price at', m(r.price)], note: `The buyer pays ${m(r.buyer)} with Fiverr’s service fees.` };
    const rows = [['Order price', m(v.amount)]]; if (v.tip) rows.push(['Tip', '+ ' + m(v.tip)]); rows.push([`Fiverr’s share, ${num(v.fee, 2)}%`, '− ' + m(r.taken)]);
    return { rows, total: ['You keep', m(r.keep)], note: `The buyer pays ${m(r.buyer)} for the order with Fiverr’s service fees. Withdrawal fees and income tax are separate.` };
  },
});
const dec = min => (min / 60).toFixed(2), clock = min => { const t = Math.round(min); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const skipNote = s => s.length ? `Start these lines with a time to include them: ${s.slice(0, 3).join('; ')}${s.length > 3 ? '…' : ''}` : '';
export function drawSum(box, out) {
  const body = $('tbody', box), note = $('.note', box);
  body.replaceChildren();
  for (const [a, b] of out.rows || []) body.append(el('tr', {}, el('th', { scope: 'row', textContent: a }), el('td', { textContent: b })));
  const a = $('.answer', box); a.hidden = !out.total;
  if (out.total) { a.firstElementChild.textContent = out.total[0]; a.lastElementChild.textContent = out.total[1]; a.classList.toggle('long', out.total[1].length > 10); }
  note.textContent = out.ask || out.note || '';
}
export const sumText = out => [...(out.rows || []), out.total].filter(Boolean).map(r => r.join(': ')).join('\n') + (out.note ? '\n' + out.note : '');

function start(root) {
  const id = root.dataset.tool, form = $('form', root), box = $('.sum', root), key = 'tool:' + id, home = root.dataset.mini === '1';
  for (const i of $$('[data-day]', form)) i.defaultValue = isoDay(+i.dataset.day);
  const cur = store.get('cur'); if (cur && home) form.elements.cur.value = cur; else if (cur && form.elements.cur) { for (const o of form.elements.cur.options) o.defaultSelected = o.value === cur; }
  if (!home) { fillForm(form, store.get(key)); if (location.hash.length > 1) fillForm(form, Object.fromEntries(new URLSearchParams(location.hash.slice(1)))); }
  let out;
  const draw = () => {
    const v = readForm(form), c = v.cur || 'USD';
    for (const n of $$('[data-show]', form)) { const [k, vals] = n.dataset.show.split('='); n.hidden = !vals.split('|').includes(v[k]); }
    for (const n of $$('[data-cur]', root)) n.textContent = c;
    out = views[id](v, n => money(n, c), c); drawSum(box, out);
    const r = $('[data-reminder]', root); if (r) r.value = reminder(v, out);
  };
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => {
    if (e.target.name === 'preset' && e.target.value !== 'custom') { const [p, f, x, c] = e.target.value.split('|'); fillForm(form, { percent: p, fixed: f, cross: x, cur: c }); }
    else if (['percent', 'fixed', 'cross'].includes(e.target.name) && form.elements.preset) form.elements.preset.value = 'custom';
    if (e.target.name === 'country' && e.target.value !== 'custom') { const [, r, c] = e.target.value.split(':'); fillForm(form, { rate: r, cur: c }); }
    else if (e.target.name === 'rate' && form.elements.country) form.elements.country.value = 'custom';
    if (form.elements.cur) store.set('cur', form.elements.cur.value);
    if (!home) store.set(key, rawForm(form)); draw();
  });
  $('[data-act=copy]', root)?.addEventListener('click', e => copy(e.currentTarget, sumText(out)));
  $('[data-act=csv]', root)?.addEventListener('click', () => {
    if (!out.csv) return; // a leading quote keeps spreadsheet apps from running a note as a formula
    const cell = c => `"${String(c).replace(/^(?=[=+\-@\t])/, "'").replaceAll('"', '""')}"`, a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + out.csv.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: 'mileage.csv' });
    a.click(); URL.revokeObjectURL(a.href);
  });
  $('[data-act=link]', root)?.addEventListener('click', e => copy(e.currentTarget, location.href.split('#')[0] + '#' + new URLSearchParams(rawForm(form))));
  $('[data-act=reset]', root)?.addEventListener('click', () => { form.reset(); store.del(key); history.replaceState(null, '', location.pathname); draw(); });
  $('[data-act=reminder]', root)?.addEventListener('click', e => copy(e.currentTarget, $('[data-reminder]', root).value));
  draw();
}
const day = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
function reminder(v, out) {
  if (!out.total) return '';
  return `Hello,\n\nThis is a reminder about the invoice due on ${day(v.due)}. The balance as of ${day(v.paid)} is below.\n\n${[...out.rows, out.total].map(r => r.join(': ')).join('\n')}\n\nPlease let me know the date you expect to pay. If payment is already on its way, thank you.\n\nKind regards,`;
}
$$('[data-tool]').forEach(start);
