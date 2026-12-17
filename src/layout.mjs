export const SITE = 'https://gigsums.github.io', NAME = 'GigSums', REPO = 'https://github.com/gigsums/gigsums.github.io';
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CURS = 'USD EUR GBP INR CAD AUD NZD SGD AED ZAR PHP PKR BDT NGN KES BRL MXN CHF SEK NOK DKK PLN JPY MYR IDR'.split(' ');
export const curSelect = (d = 'USD') => `<div><label for="cur">Currency</label><select id="cur" name="cur">${CURS.map(c => `<option${c === d ? ' selected' : ''}>${c}</option>`).join('')}</select></div>`;
// n: name, l: label, v: default, unit: 'cur' | text, hint, show: 'field=value|value', max
export const num = (n, l, v, { unit, hint, show, max, step = 'any' } = {}) => {
  const input = `<input type="number" inputmode="decimal" id="${n}" name="${n}" value="${v}" min="0"${max ? ` max="${max}"` : ''} step="${step}">`;
  return `<div${show ? ` data-show="${show}"` : ''}><label for="${n}">${l}${hint ? `<span class="hint">${hint}</span>` : ''}</label>${unit ? `<div class="affix">${input}<span${unit === 'cur' ? ' data-cur>USD' : `>${unit}`}</span></div>` : input}</div>`;
};
export const sel = (n, l, opts, { hint, show } = {}) => `<div${show ? ` data-show="${show}"` : ''}><label for="${n}">${l}${hint ? `<span class="hint">${hint}</span>` : ''}</label><select id="${n}" name="${n}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
// Segmented control for two-way choices.
export const seg = (n, l, opts) => `<fieldset class="seg full"><legend>${l}</legend><div>${opts.map(([v, t], i) => `<input type="radio" name="${n}" id="${n}-${v}" value="${v}"${i ? '' : ' checked'}><label for="${n}-${v}">${t}</label>`).join('')}</div></fieldset>`;
export const area = (n, l, v, { hint, rows = 6, show } = {}) => `<div class="full"${show ? ` data-show="${show}"` : ''}><label for="${n}">${l}${hint ? `<span class="hint">${hint}</span>` : ''}</label><textarea id="${n}" name="${n}" rows="${rows}">${v}</textarea></div>`;
export const check = (n, l, on) => `<label class="check"><input type="checkbox" name="${n}"${on ? ' checked' : ''}> ${l}</label>`;
export const date = (n, l, day, show) => `<div${show ? ` data-show="${show}"` : ''}><label for="${n}">${l}</label><input type="date" id="${n}" name="${n}" data-day="${day}"></div>`;
export const sum = (title, buttons = true, extra = '') => `<section class="sum" aria-label="${title}"><h2>${title}</h2><p class="answer"><span></span><b></b></p><table><tbody></tbody></table><p class="note" aria-live="polite"></p>${buttons ? `<div class="btns"><button type="button" class="pri" data-act="copy">Copy result</button><button type="button" data-act="link">Copy link</button><button type="button" data-act="reset">Reset</button></div>` : ''}${extra}</section>`;
export const calcTool = (id, fields, extra = '') => `<div class="tool" data-tool="${id}"><form class="fields" autocomplete="off">${fields.join('')}</form>${sum('The sum', true, extra)}</div>`;

export function page({ path, title, desc, body, schema, scripts = [], index = true }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="google-site-verification" content="mQE997rClRmiYFzFccGidiZaiGyh-vVGlquhkqi_PKI">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${index ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">'}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="${NAME}">
<meta name="theme-color" content="#fbfcfb" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#0d1210" media="(prefers-color-scheme:dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css">
${scripts.map(s => `<script type="module" src="/assets/${s}"></script>`).join('\n')}
${schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="in"><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9.500" fill="#1d4434"/><path d="M9 12.500h14M9 19.500h14" stroke="#d5e3d7" stroke-width="3.600" stroke-linecap="round"/></svg>GigSums</a><nav class="main" aria-label="Main"><a href="/#price">Set your price</a><a href="/#paid">Get paid</a><a href="/#time">Plan time and tax</a></nav></div></header>
<main id="main"><div class="in">
${body}
</div></main>
<footer><div class="in"><p><a href="/">All tools</a><a href="/about/">About</a><a href="/privacy/">Privacy</a><a href="/contact/">Contact</a></p><p>GigSums tools give estimates for planning. For tax and legal decisions, check with a qualified adviser where you live.</p></div></footer>
</body>
</html>
`;
}
