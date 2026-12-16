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
    const p = v.percent + v.cross, r = calc.paymentFee({ ...v, percent: p });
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
    if (form.elements.cur) store.set('cur', form.elements.cur.value);
    if (!home) store.set(key, rawForm(form)); draw();
  });
  $('[data-act=copy]', root)?.addEventListener('click', e => copy(e.currentTarget, sumText(out)));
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
