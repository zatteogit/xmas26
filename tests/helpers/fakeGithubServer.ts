// GitHub finto su una porta locale, con i contenuti veri del repository: serve a provare la copia online senza toccare GitHub.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fakeGithub } from './fakeGithub';

const ROOT = path.resolve(import.meta.dirname, '../..');
const files: Record<string, string> = {};
const walk = async (dir: string) => { for (const e of await readdir(path.join(ROOT, dir), { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) await walk(p); else if (e.name.endsWith('.json')) files[p] = await readFile(path.join(ROOT, p), 'utf8'); } };
await walk('content');
const hub = fakeGithub(files);

createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const url = `http://x${req.url}`;
  // Fuori dall'API: cosa c'è nel repository finto, e un commit fatto «da un agente».
  if (req.url === '/__state') { res.setHeader('content-type', 'application/json'); return void res.end(JSON.stringify({ head: hub.state.head, log: hub.log(), files: hub.files() })); }
  if (req.url === '/__push') { const { path: p, text, message } = JSON.parse(body); await hub.handle('POST', 'http://x/repos/a/b/git/trees', JSON.stringify({ base_tree: hub.commits[hub.state.head].tree, tree: [{ path: p, content: text }] }), 'Bearer buono').then((r) => r.json()).then(async (t: any) => { const c: any = await (await hub.handle('POST', 'http://x/repos/a/b/git/commits', JSON.stringify({ message, tree: t.sha, parents: [hub.state.head] }), 'Bearer buono')).json(); hub.state.head = c.sha; }); return void res.end('ok'); }
  const out = await hub.handle(req.method ?? 'GET', url, body || undefined, req.headers.authorization ?? null);
  res.statusCode = out.status; out.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await out.arrayBuffer()));
}).listen(8799, '127.0.0.1', () => console.log('GitHub finto su http://127.0.0.1:8799'));
