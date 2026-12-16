import { $, $$, el, store, money, num, rawForm, readForm, fillForm, drawSum, sumText, copy } from './app.mjs';
import { timeCard } from './calc.mjs';
const root = $('[data-card]'), form = $('form', root), head = $('.card thead', root), body = $('.card tbody', root);
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const COLS = [['in1', 'Start'], ['out1', 'Finish'], ['in2', 'Start 2'], ['out2', 'Finish 2'], ['brk', 'Lunch (min)']];
const work = () => ({ in1: '09:00', out1: '17:30', in2: '', out2: '', brk: 30 }), free = () => ({ in1: '', out1: '', in2: '', out2: '', brk: 0 });
const saved = store.get('card');
let days = saved?.days?.length === 14 ? saved.days : [...Array(14)].map((_, i) => i % 7 < 5 ? work() : free()), out;
if (store.get('cur')) form.elements.cur.value = store.get('cur');
if (saved) fillForm(form, saved.v);
const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const used = () => days.slice(0, +form.elements.weeks.value * 7).map(d => form.elements.split.checked ? d : { ...d, in2: '', out2: '' });
function build() {
  const cols = COLS.filter(c => form.elements.split.checked || !c[0].endsWith('2') );
  head.replaceChildren(el('tr', {}, ...['Day', ...cols.map(c => c[1]), 'Hours', 'Decimal'].map(t => el('th', { scope: 'col', textContent: t }))));
  body.replaceChildren(...used().map((_, i) => {
    const name = DAYS[i % 7] + (+form.elements.weeks.value === 2 ? `, week ${i < 7 ? 1 : 2}` : '');
    return el('tr', {}, el('th', { scope: 'row', textContent: name }), ...cols.map(([k, t]) => {
      const inp = el('input', { type: k === 'brk' ? 'number' : 'time', value: days[i][k], ariaLabel: `${name} ${t}` }); if (k === 'brk') inp.min = 0;
      inp.oninput = () => { days[i][k] = k === 'brk' ? Math.max(0, +inp.value || 0) : inp.value; draw(); }; return el('td', {}, inp);
    }), el('td', { className: 'num' }), el('td', { className: 'num' }));
  }));
  draw();
}
function draw() {
  const v = readForm(form), m = n => money(n, v.cur), r = timeCard({ ...v, rounding: +v.rounding, days: used() });
  $('[data-cur]', root).textContent = v.cur;
  [...body.rows].forEach((row, i) => { row.cells[row.cells.length - 2].textContent = hm(r.rows[i]); row.cells[row.cells.length - 1].textContent = (r.rows[i] / 60).toFixed(2); });
  const rows = r.weeks.length > 1 ? r.weeks.map((w, i) => [`Week ${i + 1}`, `${hm(w.total)} (${num(w.total / 60, 2)})`]) : [];
  rows.push(['Regular hours', `${hm(r.total - r.ot)} (${num((r.total - r.ot) / 60, 2)})`]);
  if (r.ot) rows.push([`Overtime at ${num(v.otRate, 2)}×`, `${hm(r.ot)} (${num(r.ot / 60, 2)})`]);
  if (v.rate) rows.push(['Pay before tax', m(r.pay)]);
  out = { rows, total: ['Total hours', hm(r.total)], note: `${num(r.total / 60, 2)} in decimal hours.` };
  drawSum($('.sum', root), out); store.set('card', { v: rawForm(form), days }); store.set('cur', v.cur);
}
form.addEventListener('input', e => { if (['weeks', 'split'].includes(e.target.name)) build(); else if (e.target.name) draw(); });
form.addEventListener('submit', e => e.preventDefault());
const act = (a, f) => $(`[data-act=${a}]`, root).addEventListener('click', f);
act('copy', e => copy(e.currentTarget, sumText(out)));
act('print', () => print());
act('clear', () => { days = days.map(free); build(); });
act('csv', () => {
  const rows = [[...head.rows[0].cells].map(c => c.textContent), ...[...body.rows].map(r => [...r.cells].map(c => $('input', c)?.value ?? c.textContent)), ...[...out.rows, out.total]];
  const a = el('a', { href: URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' })), download: 'time-card.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
});
build();
