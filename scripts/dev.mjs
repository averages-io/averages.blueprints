// The site on this computer, with made-up grades:   npm run dev
//   http://localhost:8790   the site, built again on every reload
//   http://localhost:8787   stands in for the API (skipped when something, like the real API, already runs there)
// In the terminal: --full gives a whole term of scores, --many eight classes instead of five.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { sample } from '../test/sample.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json' };

/** The files the way Cloudflare serves them: with the headers, and index.html for every address that isn't a file. */
export function serveSite(port, { rebuild = false, api = 'http://localhost:8787' } = {}) {
  return createServer((q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (rebuild && !extname(path)) build();
    const file = DIST + path.slice(1),
      found = !path.includes('..') && path !== '/' && path !== '/_headers' && existsSync(file) && statSync(file).isFile() ? file : `${DIST}index.html`;
    const policy = /Content-Security-Policy: (.+)/.exec(readFileSync(`${DIST}_headers`, 'utf8'))[1];
    r.writeHead(200, {
      'Content-Type': TYPES[extname(found)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': policy.replace('https://api.averages.io', api).replace('; upgrade-insecure-requests', ''),
    });
    r.end(readFileSync(found));
  }).listen(port);
}
/** The answers of the API that this site asks for. `answer` can be swapped while it runs. */
export function serveApi(port, state, site = 'http://localhost:8790') {
  return createServer(async (q, r) => {
    const cors = { 'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (q.method === 'OPTIONS') return void r.writeHead(204, cors).end();
    const path = new URL(q.url, 'http://x').pathname;
    let text = '';
    for await (const part of q) text += part;
    state.calls?.push({ method: q.method, path, body: text, auth: q.headers.authorization || '', cookie: q.headers.cookie || '' });
    if (state.wait) await new Promise(done => setTimeout(done, state.wait));
    const send = (status, body) => r.writeHead(status, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (state.error) return send(state.error[0], { error: state.error[1] });
    if (path === '/blueprints/open') return send(200, { key: 'sample-key', ...state.answer });
    if (path === '/blueprints/grades') return q.headers.authorization === 'Bearer sample-key' ? send(200, state.answer) : send(401, { error: 'expired' });
    if (path === '/blueprints/translate') return send(200, { texts: JSON.parse(text).texts.map(t => `«${t}»`) });
    send(404, { error: 'not_found' });
  }).listen(port);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const state = { answer: sample({ full: process.argv.includes('--full'), many: process.argv.includes('--many') }) };
  build();
  serveSite(8790, { rebuild: true });
  serveApi(8787, state).on('error', () => console.log('Port 8787 is taken, so the grades come from what runs there.'));
  console.log('Blueprints with made-up grades: http://localhost:8790/#pass=sample');
}
