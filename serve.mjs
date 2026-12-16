// Local preview: node serve.mjs, then open http://localhost:4173
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, 'docs'), types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
http.createServer((q, r) => {
  let p = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  if (p.endsWith(path.sep)) p += 'index.html';
  fs.readFile(p, (e, d) => e ? (r.writeHead(404, { 'content-type': types['.html'] }), r.end(fs.readFileSync(root + '/404.html'))) : (r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }), r.end(d)));
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
