// Statement of work and contract makers: form on the left, finished document on the right.
import { $, $$, el, store, money, isoDay, rawForm, fillForm, copy } from './app.mjs';
import { AGREEMENTS, compose } from './agreements.mjs';
const root = $('[data-agreement]'), type = root.dataset.agreement, conf = AGREEMENTS[type], form = $('form', root), paper = $('.paper', root);
const nice = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
let out;
const block = (label, text) => el('div', {}, el('small', { textContent: label }), el('p', { className: 'pre', textContent: text }));
function draw() {
  const v = rawForm(form);
  for (const n of $$('[data-show]', form)) { const [k, vals] = n.dataset.show.split('='); n.hidden = !vals.split('|').includes(v[k]); }
  for (const n of $$('[data-cur]', form)) n.textContent = v.cur;
  out = compose(type, v, n => money(n, v.cur), nice);
  const sections = out.sections.flatMap(([h, ...parts]) => [el('h3', { textContent: h }), ...parts.map(p => p.list ? el('ul', {}, ...p.list.map(t => el('li', { textContent: t }))) : el('p', { textContent: p }))]);
  const sign = who => el('div', {}, el('b', { textContent: who }), ...['Signature', 'Name', 'Date'].map(t => el('p', { className: 'line', textContent: t })));
  paper.replaceChildren(el('div', { className: 'head' }, el('div', {}, el('h2', { textContent: out.title }), el('p', { className: 'pre', textContent: out.sub }))), el('div', { className: 'two' }, block('Freelancer', v.from || '[Your name]'), block('Client', v.to || '[Client name]')), block('Date', v.date ? nice(v.date) : '[Date]'), ...sections, el('div', { className: 'two signs' }, sign('Freelancer'), sign('Client')));
  store.set(type, v); store.set('cur', v.cur); if (v.from.trim()) store.set('from', v.from);
}
function reset() { for (const i of $$('[data-day]', form)) i.defaultValue = isoDay(+i.dataset.day); form.reset(); }
reset(); if (store.get('cur')) form.elements.cur.value = store.get('cur'); form.elements.from.value = store.get('from') || ''; fillForm(form, store.get(type));
form.addEventListener('input', draw); form.addEventListener('submit', e => e.preventDefault());
const act = (a, f) => $(`[data-act=${a}]`, root)?.addEventListener('click', f);
act('print', () => { const was = document.title; document.title = `${out.title} ${out.sub}`; print(); document.title = was; });
act('copy', e => { const v = rawForm(form); copy(e.currentTarget, [out.title, out.sub, '', `Freelancer: ${v.from}`, `Client: ${v.to}`, `Date: ${v.date ? nice(v.date) : ''}`, ...out.sections.flatMap(([h, ...p]) => ['', h, ...p.flatMap(x => x.list ? x.list.map(t => '- ' + t) : [x])]), '', 'Freelancer signature, name and date:', '', 'Client signature, name and date:'].join('\n')); });
act('clear', () => { if (!confirm(`Clear this ${conf.title.toLowerCase()} and your saved details from this browser?`)) return; store.del('from'); store.del(type); reset(); draw(); });
act('convert', () => {
  const v = rawForm(form), there = store.get(conf.next);
  if (there?.to?.trim() && there.to !== v.to && !confirm('This replaces the agreement for another client saved in this browser. Continue?')) return;
  const keep = {}; for (const k of ['from', 'to', 'project', 'deliverables', 'fee', 'cur', 'schedule', 'terms', 'revisions', 'start', 'end']) keep[k] = v[k];
  store.set(conf.next, { ...there, ...keep, basis: 'fixed' }); location.href = conf.nextUrl;
});
draw();
