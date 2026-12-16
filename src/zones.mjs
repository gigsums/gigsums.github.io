import { $, $$, el, store, isoDay, copy } from './app.mjs';
import { zonedToUtc, localParts, zoneOffset } from './calc.mjs';
const root = $('[data-zones]'), grid = $('.zones tbody', root), sumBody = $('.sum tbody', root), msg = $('[data-msg]', root);
const valid = z => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
const CITY = { Mumbai: 'Asia/Kolkata', Delhi: 'Asia/Kolkata', Bengaluru: 'Asia/Kolkata', Kolkata: 'Asia/Kolkata', Chennai: 'Asia/Kolkata', Hyderabad: 'Asia/Kolkata', 'San Francisco': 'America/Los_Angeles', Seattle: 'America/Los_Angeles', Boston: 'America/New_York', Miami: 'America/New_York', Washington: 'America/New_York', Atlanta: 'America/New_York', Austin: 'America/Chicago', Dallas: 'America/Chicago', Houston: 'America/Chicago', Montreal: 'America/Toronto', Barcelona: 'Europe/Madrid', Munich: 'Europe/Berlin', Milan: 'Europe/Rome', Geneva: 'Europe/Zurich', Edinburgh: 'Europe/London', Manchester: 'Europe/London', 'Cape Town': 'Africa/Johannesburg', Abuja: 'Africa/Lagos', 'Abu Dhabi': 'Asia/Dubai', Beijing: 'Asia/Shanghai', Islamabad: 'Asia/Karachi', Osaka: 'Asia/Tokyo', Canberra: 'Australia/Sydney', Kyiv: 'Europe/Kiev', 'Ho Chi Minh City': 'Asia/Saigon', Kathmandu: 'Asia/Katmandu', UTC: 'UTC' };
const legacy = /^(Calcutta|Saigon|Katmandu|Kiev|Rangoon)$/;
for (const z of Intl.supportedValuesOf?.('timeZone') || []) { const c = z.split('/').pop().replace(/_/g, ' '); if (!legacy.test(c)) CITY[c] ??= z; }
$('#cities').append(...Object.keys(CITY).sort().map(c => el('option', { value: c })));
const hourName = h => new Date(2026, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
for (const [s, d] of [['#ws', 9], ['#we', 17]]) $(s).append(...[...Array(24)].map((_, h) => el('option', { value: h, textContent: hourName(h), selected: h === d })));

const mine = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const myCity = Object.keys(CITY).find(c => CITY[c] === mine || (mine === 'Asia/Calcutta' && c === 'Kolkata')) || mine.split('/').pop().replace(/_/g, ' ');
let state = { cities: [[myCity, mine], ...[['New York', 'America/New_York'], ['London', 'Europe/London']].filter(c => zoneOffset(Date.now(), c[1]) !== zoneOffset(Date.now(), mine))], pick: null };
const saved = store.get('zones'); if (saved?.cities?.length) state.cities = saved.cities;
if (saved?.ws != null) { $('#ws').value = saved.ws; $('#we').value = saved.we; }
$('#date').value = isoDay(0);
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('z')) { const c = h.get('z').split(',').map(x => x.split('~')).filter(x => x.length === 2 && valid(x[1])); if (c.length) state.cities = c; if (/^\d{4}-\d\d-\d\d$/.test(h.get('d'))) $('#date').value = h.get('d'); if (+h.get('t')) state.pick = +h.get('t'); }

const when = (ts, z) => new Date(ts).toLocaleString(undefined, { timeZone: z, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const offset = (ts, z) => { const o = zoneOffset(ts, z), a = Math.abs(o); return `UTC${o < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`; };
function kind(ts, z, ws, we) {
  const p = localParts(ts, z), t = p.hour + p.minute / 60, len = ((we - ws + 24) % 24) || 24, since = (t - ws + 24) % 24;
  return since + 1 <= len ? 'work' : since < len + 2 || since >= 22 ? 'edge' : 'rest';
}
function draw() {
  const date = $('#date').value || isoDay(0), ws = +$('#ws').value, we = +$('#we').value, home = state.cities[0][1];
  const first = zonedToUtc(date, 0, home), cols = [...Array(24)].map((_, i) => first + i * 36e5);
  const score = cols.map(t => state.cities.reduce((a, [, z]) => a + ({ work: 10, edge: 3, rest: -12 }[kind(t, z, ws, we)]), 0));
  const top = Math.max(...score), best = cols.filter((_, i) => score[i] === top);
  if (!cols.includes(state.pick)) state.pick = best[0];
  grid.replaceChildren(...state.cities.map(([name, z], n) => {
    const x = el('button', { type: 'button', className: 'x', textContent: 'Remove', ariaLabel: 'Remove ' + name }); x.style.cssText = 'width:auto;background:none;min-height:24px;padding:0;text-decoration:underline';
    x.onclick = () => { state.cities.splice(n, 1); draw(); };
    const th = el('th', { scope: 'row' }, name, el('small', { textContent: offset(state.pick, z) })); if (state.cities.length > 1) th.append(x);
    return el('tr', {}, th, ...cols.map(t => {
      const p = localParts(t, z), k = kind(t, z, ws, we), b = el('button', { type: 'button', className: k + (t === state.pick ? ' on' : ''), title: `${name}: ${when(t, z)}`, ariaLabel: `${name}, ${when(t, z)}`, textContent: p.hour + (p.minute ? ':' + String(p.minute).padStart(2, '0') : '') });
      b.dataset.t = t; return el('td', {}, b);
    }));
  }));
  sumBody.replaceChildren(...state.cities.map(([name, z]) => el('tr', {}, el('th', { scope: 'row', textContent: name }), el('td', { textContent: when(state.pick, z) }))));
  const all = state.cities.length, fits = best.filter(t => state.cities.every(([, z]) => kind(t, z, ws, we) === 'work')).length;
  $('.sum .note', root).textContent = `Best times in ${state.cities[0][0]}: ${best.slice(0, 8).map(t => new Date(t).toLocaleTimeString(undefined, { timeZone: home, hour: 'numeric', minute: '2-digit' })).join(', ')}. ${fits ? `Everyone is at work for ${fits} of these one-hour slots.` : all > 1 ? 'These keep the most people in or near working hours.' : ''}`;
  store.set('zones', { cities: state.cities, ws, we });
}
grid.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { const t = +b.dataset.t, label = b.ariaLabel, left = $('.scroll', root).scrollLeft; state.pick = t; draw(); $('.scroll', root).scrollLeft = left; $$('[data-t]', grid).find(x => x.ariaLabel === label)?.focus({ preventScroll: true }); } });
$('form', root).addEventListener('submit', e => {
  e.preventDefault(); const q = $('#city').value.trim(), low = q.toLowerCase(); if (!q) return;
  const names = Object.keys(CITY), name = names.find(c => c.toLowerCase() === low) || names.find(c => c.toLowerCase().startsWith(low));
  if (!name) { msg.textContent = `Pick a nearby larger city from the list for “${q}”.`; return; }
  if (!state.cities.some(c => c[0] === name)) state.cities.push([name, CITY[name]]);
  msg.textContent = `${name} added.`; $('#city').value = ''; draw();
});
for (const s of ['#date', '#ws', '#we']) $(s).addEventListener('change', draw);
const lines = () => state.cities.map(([n, z]) => `${n}: ${when(state.pick, z)}`).join('\n');
const act = (a, f) => $(`[data-act=${a}]`, root).addEventListener('click', f);
act('copy', e => copy(e.currentTarget, lines()));
act('link', e => copy(e.currentTarget, location.href.split('#')[0] + '#' + new URLSearchParams({ z: state.cities.map(c => c.join('~')).join(','), d: $('#date').value, t: state.pick })));
act('ics', () => {
  const f = t => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''), text = lines().replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GigSums//Meeting planner//EN', 'BEGIN:VEVENT', `UID:${state.pick}-${Date.now()}@gigsums`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(state.pick)}`, `DTEND:${f(state.pick + 36e5)}`, 'SUMMARY:Meeting', `DESCRIPTION:${text}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const a = el('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'meeting.ics' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
});
draw();
{ // On narrow screens, start with the chosen time in view.
  const box = $('.scroll', root), on = $('.on', grid);
  if (on) box.scrollLeft = on.parentElement.offsetLeft - box.clientWidth + on.offsetWidth * 2;
}
