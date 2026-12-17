// Builds the static site into docs/. Run: node build.mjs
import fs from 'node:fs';
import { SITE, NAME, REPO, page, num, curSelect, sum, esc } from './src/layout.mjs';
import { TOOLS, GROUPS } from './src/tools.mjs';
const out = 'docs', today = new Date().toISOString().slice(0, 10);
fs.rmSync(out, { recursive: true, force: true });
const write = (p, s) => { fs.mkdirSync(`${out}/${p}`.replace(/\/[^/]*$/, ''), { recursive: true }); fs.writeFileSync(`${out}/${p}`, s); };
const by = s => TOOLS.find(t => t.slug === s) ?? (() => { throw Error('Unknown related tool ' + s); })();
const links = ts => `<ul class="rel">${ts.map(t => `<li><a href="/${t.slug}/"><i aria-hidden="true">${t.demo}</i><b>${t.name}</b>${t.short}</a></li>`).join('')}</ul>`;
for (const f of ['calc', 'app', 'document', 'doctypes', 'agreement', 'agreements', 'meeting', 'zones', 'timecard']) write(`assets/${f}.mjs`, fs.readFileSync(`src/${f}.mjs`));
write('assets/style.css', fs.readFileSync('src/style.css'));
write('favicon.svg', '<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="9.500" fill="#1d4434"/><path d="M9 12.500h14M9 19.500h14" stroke="#d5e3d7" stroke-width="3.600" stroke-linecap="round"/></svg>');
write('.nojekyll', '');

for (const t of TOOLS) {
  const body = t.form ?? fs.readFileSync(`src/${t.custom.replace('.mjs', '.html')}`, 'utf8').replace('%CUR%', curSelect());
  const group = GROUPS.find(g => g[0] === t.group);
  write(`${t.slug}/index.html`, page({
    path: `/${t.slug}/`, title: t.title, desc: t.desc, scripts: [t.custom || 'app.mjs'],
    schema: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebApplication', name: t.name, url: `${SITE}/${t.slug}/`, description: t.desc, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'All tools', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: t.name, item: `${SITE}/${t.slug}/` }] }] },
    body: `<p class="crumb"><a href="/">All tools</a> / <a href="/#${group[0]}">${group[1]}</a></p><h1>${t.name}</h1><p class="lede">${t.lede}</p>
${body}<noscript><p>This tool runs on JavaScript. Turn it on in your browser settings to use it.</p></noscript>
<article class="guide">${t.guide}</article><h2>Useful next</h2>${links(t.related.map(by))}` }));
}
write('index.html', page({ path: '/', title: 'GigSums: Free Calculators and Tools for Freelancers', desc: 'Free tools for freelancers and remote workers: hourly rates, quotes, invoices, late fees, time cards, time zones and tax set-aside.', scripts: ['app.mjs'],
  schema: { '@context': 'https://schema.org', '@type': 'WebSite', name: NAME, url: SITE + '/' },
  body: `<div class="hero"><h1>Know what to charge, bill and keep.</h1><p class="lede">Free tools for freelancers and remote workers. They open ready to use, and your numbers stay on your device.</p>
<div class="tool" data-tool="rate" data-mini="1"><form class="fields" autocomplete="off">${num('takeHome', 'Take-home pay you want', 60000, { unit: 'cur', hint: 'per year' })}${num('hoursWeek', 'Hours you work', 40, { unit: 'hours', hint: 'per week', max: 168 })}<input type="hidden" name="cur" value="USD">${num('tax', 'Tax on your profit', 25, { unit: '%', hint: 'average rate', max: 90 })}${num('costs', 'Business costs', 8000, { unit: 'cur', hint: 'per year' })}${num('weeksOff', 'Weeks off', 6, { unit: 'weeks', hint: 'per year', max: 52 })}${num('billable', 'Share you can bill', 60, { unit: '%', hint: 'of your working hours', max: 100 })}</form>${sum('Your hourly rate', false, '<div class="btns"><a class="btn pri" href="/freelance-hourly-rate-calculator/">See how it works</a></div>')}</div></div>
${GROUPS.map(([id, name]) => `<section id="${id}"><h2>${name}</h2>${links(TOOLS.filter(t => t.group === id))}</section>`).join('')}` }));

const simple = (path, title, desc, body, index = true) => write(path === '/404' ? '404.html' : path.slice(1) + 'index.html', page({ path, title, desc, index, body: `<div class="page" style="padding-top:36px">${body}</div>` }));
simple('/about/', 'About GigSums', 'What GigSums is, how the tools work and how figures are checked.', `<h1>About GigSums</h1>
<p class="lede">GigSums is a small independent site with free tools for people who work for themselves or work remotely.</p>
<h2>How the tools work</h2><p>Each tool runs inside your browser. The working is shown line by line, so you can check it, change it or explain it to a client. The guide below each tool gives the formula and the questions that come up most.</p>
<h2>How figures are checked</h2><p>The calculations have automated tests that run before each update. Where a tool uses a published rate, such as a tax rate or payment fee, the page names its sources and the date they were checked. Rates change, so confirm yours before you sign or file anything.</p>
<h2>How the site is made</h2><p>The tools and guides are built with the help of AI and tested before they are published. The code is public on <a href="${REPO}" rel="noopener">GitHub</a>.</p>
<h2>Who pays for it</h2><p>The tools are free to use. The site plans to cover its costs with advertising and optional paid template packs.</p>`);
simple('/privacy/', 'Privacy Policy | GigSums', 'What GigSums stores, where it is stored and how to remove it.', `<h1>Privacy</h1><p class="lede">What you type into the tools stays in your browser.</p><p>Last updated: 17 December 2026</p>
<h2>What is saved on your device</h2><p>The tools use your browser’s local storage to remember your inputs, currency, document details and logo for your next visit. This information stays on your device. Reset and Clear buttons remove a tool’s entries, and clearing this site’s data in your browser removes everything.</p>
<h2>Links you share</h2><p>“Copy link” puts your inputs into the link itself, after the # sign. Browsers keep that part on the device and leave it out of the request to the website. Anyone you give the link to can read the inputs.</p>
<h2>Hosting</h2><p>The site is hosted on GitHub Pages. GitHub logs visitors’ IP addresses for security, as described in <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noopener">GitHub’s privacy statement</a>.</p>
<h2>Cookies, analytics and ads</h2><p>GigSums itself sets no cookies and runs no analytics or ads today. If that changes, this page will be updated first, with the choices you have.</p>
<h2>Questions</h2><p>Use the <a href="/contact/">contact page</a>.</p>`);
simple('/contact/', 'Contact GigSums', 'How to report a problem, suggest a tool or ask a question.', `<h1>Contact</h1><p class="lede">Corrections, tool ideas and questions are welcome.</p>
<p>Open a message on the <a href="${REPO}/issues/new" rel="noopener">GigSums GitHub page</a>. It uses a free GitHub account, and messages there are public, so leave out personal and client details.</p>
<h2>Reporting a wrong figure</h2><p>Include the tool’s name, the numbers you entered and the result you expected. A link to the official source helps.</p>`);
simple('/404', 'Page moved | GigSums', 'Find the tool you were looking for.', `<h1>Let’s find your tool</h1><p class="lede">This address is empty. Every tool is listed here:</p>${links(TOOLS)}`, false);
const urls = ['/', ...TOOLS.map(t => `/${t.slug}/`), '/about/', '/privacy/', '/contact/'];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
for (const t of TOOLS) { if (t.title.length > 60) console.log('long title', t.title.length, t.slug); if (t.desc.length > 160) console.log('long desc', t.desc.length, t.slug); }
console.log(`Built ${urls.length} pages`);
