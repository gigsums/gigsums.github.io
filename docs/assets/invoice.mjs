import { $, $$, el, store, money, num, isoDay, rawForm, fillForm } from './app.mjs';
import { invoiceTotals } from './calc.mjs';
const root = $('[data-invoice]'), form = $('form', root), list = $('.items tbody', root), paper = $('.paper', root);
let logo = store.get('logo') || '';
const addItem = (d = '', q = 1, p = '') => {
  const row = el('tr', {}, ...[['text', d, 'Description'], ['number', q, 'Quantity'], ['number', p, 'Price']].map(([type, value, label]) => {
    const i = el('input', { type, value, ariaLabel: label }); if (type === 'number') { i.step = 'any'; i.inputMode = 'decimal'; } return el('td', {}, i);
  }));
  const x = el('button', { type: 'button', className: 'x', textContent: 'Remove' });
  x.onclick = () => { row.remove(); if (!list.rows.length) addItem(); draw(); };
  row.append(el('td', {}, x)); list.append(row);
};
const items = () => [...list.rows].map(r => { const [d, q, p] = $$('input', r); return { desc: d.value, qty: +q.value || 0, price: +p.value || 0, raw: [d.value, q.value, p.value] }; });
const nice = d => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const td = (t, r) => el('td', { textContent: t, className: r ? 'r' : '' });
function draw() {
  const v = rawForm(form), all = items(), m = n => money(n, v.cur), rate = v.taxType ? Math.max(0, +v.taxRate || 0) : 0;
  const t = invoiceTotals({ items: all, discount: Math.min(100, Math.max(0, +v.discount || 0)), taxRate: rate });
  const block = (label, text) => el('div', {}, el('small', { textContent: label }), el('p', { className: 'pre', textContent: text }));
  const head = el('div', { className: 'head' }, el('div', {}, el('h2', { textContent: 'Invoice' }), el('p', { className: 'pre', textContent: v.number })));
  if (logo) head.append(el('img', { src: logo, alt: 'Logo' }));
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Description' }), ...['Quantity', 'Price', 'Amount'].map(x => el('th', { textContent: x, className: 'r' })))), el('tbody', {}, ...all.map((i, n) => el('tr', {}, td(i.desc), td(num(i.qty, 3), 1), td(m(i.price), 1), td(m(t.lines[n]), 1)))));
  const sums = [['Subtotal', t.subtotal]];
  if (t.discountAmount) sums.push([`Discount ${num(+v.discount, 2)}%`, -t.discountAmount]);
  if (v.taxType === 'split') { const half = Math.round(t.tax * 50) / 100; sums.push([`CGST ${num(rate / 2, 3)}%`, half], [`SGST ${num(rate / 2, 3)}%`, t.tax - half]); }
  else if (v.taxType) sums.push([`${v.taxType} ${num(rate, 3)}%`, t.tax]);
  sums.push(['Total due', t.total]);
  const parts = [head, el('div', { className: 'two' }, block('From', v.from), block('Bill to', v.to)), el('div', { className: 'two' }, block('Invoice date', nice(v.issued)), block('Due date', nice(v.due))), table, el('table', { className: 'tot' }, el('tbody', {}, ...sums.map(([a, b]) => el('tr', {}, td(a), td(m(b), 1)))))];
  if (v.notes.trim()) parts.push(block('Payment details and notes', v.notes));
  paper.replaceChildren(...parts);
  store.set('invoice', { v, items: all.map(i => i.raw) }); store.set('cur', v.cur);
}
function reset() {
  for (const i of $$('[data-day]', form)) i.defaultValue = isoDay(+i.dataset.day);
  form.reset(); list.replaceChildren();
}
const saved = store.get('invoice');
reset(); if (store.get('cur')) form.elements.cur.value = store.get('cur');
if (saved) { fillForm(form, saved.v); saved.items.forEach(i => addItem(...i)); } else addItem('Website design', 1, 1200);
if (!list.rows.length) addItem();
form.addEventListener('input', draw); form.addEventListener('submit', e => e.preventDefault());
$('#logo').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image(); img.onload = () => { // shrink so it fits in browser storage
    const s = Math.min(1, 400 / Math.max(img.width, img.height)), c = el('canvas', { width: img.width * s, height: img.height * s });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); logo = c.toDataURL('image/png'); store.set('logo', logo); URL.revokeObjectURL(img.src); draw();
  }; img.src = URL.createObjectURL(f);
});
const act = (a, f) => $(`[data-act=${a}]`, root).addEventListener('click', f);
act('add', () => { addItem(); draw(); $$('input', list.lastElementChild)[0].focus(); });
act('print', () => { const was = document.title; document.title = 'Invoice ' + form.elements.number.value; print(); document.title = was; });
act('next', () => {
  form.elements.number.value = form.elements.number.value.replace(/(\d+)(\D*)$/, (_, d, t) => String(+d + 1).padStart(d.length, '0') + t);
  form.elements.issued.value = isoDay(0); form.elements.due.value = isoDay(30); list.replaceChildren(); addItem(); draw();
});
act('clear', () => { if (!confirm('Clear this invoice, your saved details and logo from this browser?')) return; logo = ''; store.del('logo'); reset(); addItem(); draw(); });
draw();
