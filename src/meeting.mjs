// Live timer for the meeting cost calculator. The time comes from the clock, so it stays right in a background tab.
import { $, money, readForm } from './app.mjs';
import { meeting } from './calc.mjs';
const root = $('[data-tool=meeting]'), form = $('form', root), time = $('[data-time]', root), cost = $('[data-cost]', root), go = $('[data-act=go]', root);
let base = 0, since = 0, tick;
const ms = () => base + (since ? Date.now() - since : 0);
function draw() {
  const v = readForm(form), s = Math.floor(ms() / 1000), h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0');
  time.textContent = h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
  cost.textContent = money(meeting(v).perHour * ms() / 36e5, v.cur); go.textContent = since ? 'Pause' : ms() ? 'Continue' : 'Start the timer';
}
go.addEventListener('click', () => { if (since) { base = ms(); since = 0; clearInterval(tick); } else { since = Date.now(); tick = setInterval(draw, 250); } draw(); });
$('[data-act=zero]', root).addEventListener('click', () => { base = 0; since = 0; clearInterval(tick); draw(); });
form.addEventListener('input', draw); $('[data-act=reset]', root).addEventListener('click', () => setTimeout(draw)); draw();
