/**
 * Xmas26 online (Cloudflare Worker).
 * Serve gioco (/) e Studio (/studio/) come file statici e offre allo Studio la stessa API di quello locale,
 * ma al posto del disco c'è GitHub: ogni salvataggio è un commit sul ramo indicato in wrangler.jsonc.
 * Così persone e agenti lavorano tutti sullo stesso repository.
 *
 * In più riceve da Figma le modifiche fatte lì (pagina /invia, /api/figma): vedi worker/figma.ts.
 *
 * Segreti (mai nel repository): GITHUB_TOKEN = token GitHub con permesso «Contents: read and write» sul repo.
 */
import { MARK, PACKAGE_ID, applyPackage, codeOf } from './figma';
import { INVIA } from './invia';
import type { Dump } from '../src/figma/applyDump';

export interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  GITHUB_REPO: string; // "proprietario/nome"
  GITHUB_BRANCH: string;
  GITHUB_TOKEN?: string;
  /** Solo per le prove: un finto GitHub al posto di quello vero. */
  GITHUB_API?: string;
  /** Cloudflare Access: dominio della squadra e «audience» dell'applicazione. Se mancano (sviluppo locale) non si controlla la firma. */
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
}

const SAFE = /^(?:[a-z]+\/)?[a-z0-9][a-z0-9._-]*\.json$/;
const ASSET_ID = /^[a-z0-9]+(?:\.[a-z0-9-]+)+$/;
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };
const MANIFEST = 'content/assets.manifest.json';
const MAX_UPLOAD = 10e6;

const json = (code: number, data: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status: code, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
/** Risposte leggibili anche dal pannello del plugin di Figma (un'altra origine). */
const OPEN = { 'access-control-allow-origin': '*' };
class Problem extends Error { constructor(public code: number, message: string) { super(message); } }

/* ---- GitHub ---- */
const gh = async (env: Env, path: string, init: { method?: string; body?: unknown; raw?: boolean } = {}) => {
  if (!env.GITHUB_TOKEN) throw new Problem(503, 'Manca il token GitHub: va inserito come segreto GITHUB_TOKEN del Worker (vedi README, «Online su Cloudflare»).');
  const res = await fetch(`${env.GITHUB_API ?? 'https://api.github.com'}${path}`, {
    method: init.method ?? 'GET',
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: init.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'user-agent': 'xmas26-studio', 'x-github-api-version': '2022-11-28', ...(init.body ? { 'content-type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return res;
};
const ghJson = async (env: Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<any> => {
  const res = await gh(env, path, init);
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    if (res.status === 401) throw new Problem(502, 'GitHub rifiuta il token: è scaduto o sbagliato. Va rigenerato e reinserito come segreto GITHUB_TOKEN.');
    if (res.status === 403 || res.status === 404) throw new Problem(502, `GitHub non dà accesso a ${path.split('?')[0]}: il token deve avere «Contents: read and write» sul repository.`);
    throw Object.assign(new Problem(502, `GitHub ha risposto ${res.status}: ${detail.slice(0, 200)}`), { status: res.status });
  }
  return res.json();
};
const repo = (env: Env) => `/repos/${env.GITHUB_REPO}`;
const head = async (env: Env): Promise<string> => (await ghJson(env, `${repo(env)}/git/ref/heads/${encodeURIComponent(env.GITHUB_BRANCH)}`)).object.sha;

/** Tutta la cartella content/ del ramo in una sola richiesta. */
export async function readContent(env: Env): Promise<{ sha: string; files: Record<string, string> }> {
  const [owner, name] = env.GITHUB_REPO.split('/');
  const query = `query($owner:String!,$name:String!,$ref:String!,$expr:String!){repository(owner:$owner,name:$name){ref(qualifiedName:$ref){target{oid}} object(expression:$expr){... on Tree{entries{name type object{... on Blob{text isTruncated} ... on Tree{entries{name type object{... on Blob{text isTruncated}}}}}}}}}}`;
  const out = await ghJson(env, '/graphql', { method: 'POST', body: { query, variables: { owner, name, ref: `refs/heads/${env.GITHUB_BRANCH}`, expr: `${env.GITHUB_BRANCH}:content` } } });
  const r = out.data?.repository;
  if (!r?.ref || !r.object) throw new Problem(502, `Su GitHub non trovo il ramo «${env.GITHUB_BRANCH}» o la sua cartella content/.`);
  const files: Record<string, string> = {}; const truncated: string[] = [];
  const walk = (entries: any[], prefix: string) => {
    for (const e of entries ?? []) {
      if (e.type === 'tree') walk(e.object?.entries, `${prefix}${e.name}/`);
      else if (e.name.endsWith('.json')) { if (e.object?.isTruncated || typeof e.object?.text !== 'string') truncated.push(prefix + e.name); else files[prefix + e.name] = e.object.text; }
    }
  };
  walk(r.object.entries, '');
  // I file troppo grandi per la risposta unica si leggono uno per uno.
  for (const p of truncated) { const res = await gh(env, `${repo(env)}/contents/content/${p}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`, { raw: true }); if (res.ok) files[p] = await res.text(); }
  return { sha: r.ref.target.oid, files };
}

type TreeItem = { path: string; mode: '100644'; type: 'blob'; content?: string; sha?: string | null };
/** Un solo commit con tutte le modifiche. Se nel frattempo qualcun altro ha scritto sul ramo, si riparte dalla sua versione. */
export async function commit(env: Env, message: string, items: (base: string) => Promise<TreeItem[]> | TreeItem[]): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const parent = await head(env);
    const tree = await ghJson(env, `${repo(env)}/git/trees`, { method: 'POST', body: { base_tree: (await ghJson(env, `${repo(env)}/git/commits/${parent}`)).tree.sha, tree: await items(parent) } });
    const made = await ghJson(env, `${repo(env)}/git/commits`, { method: 'POST', body: { message, tree: tree.sha, parents: [parent] } });
    try { await ghJson(env, `${repo(env)}/git/refs/heads/${encodeURIComponent(env.GITHUB_BRANCH)}`, { method: 'PATCH', body: { sha: made.sha, force: false } }); return made.sha; }
    catch (e) { if ((e as any).status !== 422 || attempt >= 2) throw e; }
  }
}

/** Il commit che ha già applicato un pacchetto di Figma, se c'è (si riconosce dall'ultima riga del messaggio). */
let recent: { at: number; key: string; list: { sha: string; message: string }[] } | null = null;
export async function appliedCommit(env: Env, id: string, fresh = false): Promise<string | null> {
  const key = `${env.GITHUB_REPO}@${env.GITHUB_BRANCH}`;
  if (fresh || !recent || recent.key !== key || Date.now() - recent.at > 4000)
    recent = { at: Date.now(), key, list: (await ghJson(env, `${repo(env)}/commits?sha=${encodeURIComponent(env.GITHUB_BRANCH)}&per_page=50`)).map((c: any) => ({ sha: c.sha, message: c.commit?.message ?? '' })) };
  return recent.list.find((c) => c.message.split('\n').includes(MARK + id))?.sha ?? null;
}

/* ---- Cloudflare Access: chi scrive deve avere una sessione valida ---- */
const b64url = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
let keys: { at: number; team: string; list: any[] } | null = null;
export async function accessOk(req: Request, env: Env): Promise<boolean> {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return true;
  const token = req.headers.get('cf-access-jwt-assertion'); if (!token) return false;
  try {
    const [h, p, s] = token.split('.'); const header = JSON.parse(new TextDecoder().decode(b64url(h))); const claims = JSON.parse(new TextDecoder().decode(b64url(p)));
    if (!([] as string[]).concat(claims.aud ?? []).includes(env.ACCESS_AUD) || claims.exp * 1000 < Date.now() || claims.iss !== `https://${env.ACCESS_TEAM}`) return false;
    if (!keys || keys.team !== env.ACCESS_TEAM || Date.now() - keys.at > 3600e3) keys = { at: Date.now(), team: env.ACCESS_TEAM, list: (await (await fetch(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`)).json() as any).keys ?? [] };
    const jwk = keys.list.find((k) => k.kid === header.kid); if (!jwk) { keys = null; return false; }
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  } catch { return false; }
}

/* ---- API ---- */
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const anchorOf = (id: string) => (id.includes('.pose.') ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 });

async function api(req: Request, env: Env, path: string): Promise<Response> {
  if (req.method === 'GET' && path === '/content') {
    const { sha, files } = await readContent(env);
    const out: Record<string, unknown> = {};
    for (const [p, text] of Object.entries(files)) { try { out[p] = JSON.parse(text); } catch { /* un file rovinato non blocca gli altri */ } }
    return json(200, out, { 'x-head': sha });
  }
  if (req.method === 'GET' && path === '/head') return json(200, { sha: await head(env), branch: env.GITHUB_BRANCH, repo: env.GITHUB_REPO });
  // L'esito lo chiede il plugin di Figma, che non ha una sessione: dice solo se un pacchetto è arrivato nel gioco.
  if (req.method === 'GET' && path === '/figma/esito') {
    const id = new URL(req.url).searchParams.get('id') ?? '';
    if (!PACKAGE_ID.test(id)) return json(400, { error: 'Pacchetto non valido' }, OPEN);
    const sha = await appliedCommit(env, id);
    return json(200, { applied: !!sha, commit: sha?.slice(0, 7) ?? null }, OPEN);
  }
  if (req.method !== 'POST') return json(404, { error: 'Non trovato' });
  if (!(await accessOk(req, env))) return json(403, { error: 'Sessione non valida: ricarica la pagina e rifai l’accesso.' });

  if (path === '/save') {
    const { write = {}, remove = [] } = await req.json() as { write: Record<string, string>; remove: string[] };
    const names = [...Object.keys(write), ...remove];
    for (const n of names) if (!SAFE.test(n) || n === 'assets.manifest.json' || n === 'figma-map.json') return json(400, { error: `Percorso non consentito: ${n}` });
    for (const text of Object.values(write)) JSON.parse(text); // niente file corrotti nel repository
    if (!names.length) return json(200, { saved: 0, removed: 0, commit: null });
    const label = names.length <= 3 ? names.join(', ') : `${names.length} file`;
    const sha = await commit(env, `Studio: ${label}`, () => [
      ...Object.entries(write).map(([n, text]): TreeItem => ({ path: `content/${n}`, mode: '100644', type: 'blob', content: text.endsWith('\n') ? text : `${text}\n` })),
      ...remove.map((n): TreeItem => ({ path: `content/${n}`, mode: '100644', type: 'blob', sha: null })),
    ]);
    return json(200, { saved: Object.keys(write).length, removed: remove.length, commit: sha });
  }

  if (path === '/figma') {
    const q = await req.json() as { id?: string; dump?: Dump };
    const id = q.id ?? '';
    if (!PACKAGE_ID.test(id) || !q.dump || typeof q.dump !== 'object') return json(400, { error: 'Questo non è un pacchetto del plugin.' });
    const done = await appliedCommit(env, id, true);
    if (done) return json(200, { ok: true, already: true, commit: done, changes: [], code: codeOf(id) });
    const { files } = await readContent(env);
    const r = applyPackage(files, q.dump);
    if (r.problems.length) return json(422, { error: 'Niente è stato scritto: il gioco non può accettare queste modifiche così come sono.', problems: r.problems });
    const names = Object.keys(r.write);
    if (!names.length) return json(200, { ok: true, commit: null, changes: [], code: codeOf(id) });
    const lines = r.changes.flatMap((c) => c.notes.map((n) => `${c.file} · ${n}`));
    const sha = await commit(env, `Figma: ${names.length <= 3 ? names.join(', ') : `${names.length} file`}\n\n${lines.slice(0, 40).join('\n')}${lines.length > 40 ? `\n… e altre ${lines.length - 40}` : ''}\n\n${MARK}${id}`,
      () => names.map((n): TreeItem => ({ path: `content/${n}`, mode: '100644', type: 'blob', content: r.write[n] })));
    recent = null;
    return json(200, { ok: true, commit: sha, changes: r.changes, code: codeOf(id) });
  }

  if (path === '/import') {
    // { id, from: 'file', name, data (base64), width?, height? }
    const q = await req.json() as { id: string; from: string; name?: string; data?: string; width?: number; height?: number };
    if (q.from !== 'file') return json(400, { error: 'Online si caricano solo file dal computer: Figma, indirizzi e galleria funzionano nello Studio in locale.' });
    if (!ASSET_ID.test(q.id ?? '')) return json(400, { error: 'ID non valido: minuscole, numeri e punti, per esempio bg.piazza o char.luigi.pose.saluto' });
    const ext = (/\.[a-z0-9]+$/i.exec(q.name ?? '')?.[0] ?? '').toLowerCase();
    if (!TYPES[ext]) return json(400, { error: `Formato non gestito (${ext || 'sconosciuto'}): servono PNG, JPG, WebP, SVG o audio` });
    const data = (q.data ?? '').replace(/\s/g, '');
    let bytes: Uint8Array<ArrayBuffer>; try { bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); } catch { return json(400, { error: 'File illeggibile' }); }
    if (!bytes.length || bytes.length > MAX_UPLOAD) return json(400, { error: 'File vuoto o oltre 10 MB: i file più grandi si aggiungono dallo Studio in locale.' });
    const audio = TYPES[ext].startsWith('audio/');
    const origin = `assets/sorgenti-gioco/inbox/${q.id}${ext}`, placed = `caricati/${q.id}${ext}`;
    const asset = { id: q.id, path: placed, kind: audio ? 'audio' : 'image', width: audio ? 0 : Math.round(q.width ?? 0), height: audio ? 0 : Math.round(q.height ?? 0), anchor: anchorOf(q.id), status: 'da-sistemare', source: { type: 'local', origin }, sha256: hex(await crypto.subtle.digest('SHA-256', bytes)) };
    const blob = await ghJson(env, `${repo(env)}/git/blobs`, { method: 'POST', body: { content: data, encoding: 'base64' } });
    const sha = await commit(env, `Studio: asset ${q.id}`, async (base) => {
      // Il manifesto si rilegge dalla versione su cui si scrive: così due caricamenti contemporanei non si cancellano a vicenda.
      const res = await gh(env, `${repo(env)}/contents/${MANIFEST}?ref=${base}`, { raw: true });
      const manifest = res.ok ? await res.json() as { assets: Record<string, unknown> } : { schemaVersion: 1, assets: {} };
      manifest.assets = Object.fromEntries(Object.entries({ ...manifest.assets, [q.id]: asset }).sort(([a], [b]) => a.localeCompare(b)));
      return [
        // Sorgente (lo rilegge `npm run sync:assets`) e copia subito utilizzabile dal gioco.
        { path: origin, mode: '100644', type: 'blob', sha: blob.sha },
        { path: `assets/game/${placed}`, mode: '100644', type: 'blob', sha: blob.sha },
        { path: MANIFEST, mode: '100644', type: 'blob', content: `${JSON.stringify(manifest, null, 2)}\n` },
      ];
    });
    return json(200, { ok: true, asset, commit: sha });
  }
  return json(404, { error: 'Non trovato' });
}

/** Un asset appena caricato non è ancora nei file statici (ci entra alla build successiva): intanto si legge dal repository. */
async function fromRepo(env: Env, path: string): Promise<Response | null> {
  const ext = (/\.[a-z0-9]+$/i.exec(path)?.[0] ?? '').toLowerCase();
  if (!TYPES[ext] || !env.GITHUB_TOKEN || path.includes('..') || path.startsWith('/music/outrun/')) return null;
  const res = await gh(env, `${repo(env)}/contents/assets/game${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`, { raw: true });
  return res.ok ? new Response(res.body, { headers: { 'content-type': TYPES[ext], 'cache-control': 'private, max-age=300' } }) : null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url.pathname.slice(4)); }
      catch (e) { return json(e instanceof Problem ? e.code : 500, { error: e instanceof Problem ? e.message : String((e as Error)?.message ?? e) }); }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Metodo non consentito', { status: 405 });
    if (url.pathname === '/invia') return new Response(INVIA, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    // Lo Studio vive in /studio/ ma usa gli stessi asset del gioco, che stanno alla radice.
    const path = decodeURIComponent(url.pathname.replace(/^\/studio(?=\/)/, ''));
    if (path !== url.pathname) { const res = await env.ASSETS.fetch(new Request(new URL(path + url.search, url), req)); if (res.status !== 404) return res; }
    return (await fromRepo(env, path).catch(() => null)) ?? new Response('Non trovato', { status: 404 });
  },
};
