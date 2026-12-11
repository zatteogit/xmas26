import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../../worker/index';
import { fakeGithub } from '../helpers/fakeGithub';

const manifest = { schemaVersion: 1, assets: { 'bg.a': { id: 'bg.a', path: 'bg/a.webp' } } };
const start = () => ({
  'content/game.json': '{"title":"A"}\n', 'content/nodes/x.json': '{"id":"x"}\n', 'content/assets.manifest.json': JSON.stringify(manifest),
  'assets/game/bg/a.webp': `b64:${Buffer.from('immagine').toString('base64')}`, 'README.md': 'ciao',
});
let hub: ReturnType<typeof fakeGithub>;
const statics: Record<string, string> = { '/index.html': 'gioco', '/bg/static.webp': 'statico' };
const env = (over: Partial<Env> = {}): Env => ({
  ASSETS: { fetch: async (req) => { const p = new URL(req.url).pathname; return statics[p] ? new Response(statics[p]) : new Response('no', { status: 404 }); } },
  GITHUB_REPO: 'tizio/gioco', GITHUB_BRANCH: 'main', GITHUB_TOKEN: 'buono', ...over,
});
const call = (path: string, body?: unknown, e = env()) => worker.fetch(new Request(`https://x.test${path}`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) }), e);

beforeEach(() => {
  hub = fakeGithub(start());
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => hub.handle(init?.method ?? 'GET', String(url), init?.body as string | undefined, new Headers(init?.headers).get('authorization')));
});
afterEach(() => vi.unstubAllGlobals());

describe('Worker online: lo Studio salva su GitHub', () => {
  it('legge tutti i contenuti del ramo con una sola richiesta', async () => {
    const res = await call('/api/content');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ 'game.json': { title: 'A' }, 'nodes/x.json': { id: 'x' }, 'assets.manifest.json': manifest });
    expect(res.headers.get('x-head')).toBe(hub.state.head);
    expect(hub.state.requests).toEqual(['POST /graphql']);
  });

  it('salva scritture ed eliminazioni in un solo commit, senza toccare il resto', async () => {
    const res = await call('/api/save', { write: { 'game.json': '{"title":"B"}', 'dialogues/nuovo.json': '{"id":"nuovo"}' }, remove: ['nodes/x.json'] });
    const out = await res.json() as any;
    expect(res.status).toBe(200); expect(out).toMatchObject({ saved: 2, removed: 1, commit: hub.state.head });
    expect(hub.files()['content/game.json']).toBe('{"title":"B"}\n');
    expect(hub.files()['content/dialogues/nuovo.json']).toBe('{"id":"nuovo"}\n');
    expect(hub.files()['content/nodes/x.json']).toBeUndefined();
    expect(hub.files()['README.md']).toBe('ciao');
    expect(hub.log()).toEqual(['Studio: game.json, dialogues/nuovo.json, nodes/x.json', 'inizio']);
  });

  it('rifiuta percorsi fuori da content/, il manifesto e i JSON rotti: nessun commit', async () => {
    const before = hub.state.head;
    expect((await call('/api/save', { write: { '../package.json': '{}' }, remove: [] })).status).toBe(400);
    expect((await call('/api/save', { write: { 'assets.manifest.json': '{}' }, remove: [] })).status).toBe(400);
    expect((await call('/api/save', { write: {}, remove: ['a/b/c.json'] })).status).toBe(400);
    expect((await call('/api/save', { write: { 'game.json': '{rotto' }, remove: [] })).status).toBe(500);
    expect(hub.state.head).toBe(before);
  });

  it('se qualcun altro ha scritto nel frattempo riparte dalla sua versione', async () => {
    hub.state.failNextRefUpdate = 1;
    const res = await call('/api/save', { write: { 'game.json': '{"title":"C"}' }, remove: [] });
    expect(res.status).toBe(200);
    expect(hub.files()['content/game.json']).toBe('{"title":"C"}\n');
  });

  it('carica un asset: sorgente in inbox, copia per il gioco e voce nel manifesto, in un commit', async () => {
    const data = Buffer.from('png finto').toString('base64');
    const res = await call('/api/import', { from: 'file', id: 'prop.cappello', name: 'Cappello.PNG', data, width: 40, height: 30 });
    const out = await res.json() as any;
    expect(res.status).toBe(200);
    expect(out.asset).toMatchObject({ id: 'prop.cappello', path: 'caricati/prop.cappello.png', kind: 'image', width: 40, height: 30, status: 'da-sistemare' });
    expect(hub.files()['assets/sorgenti-gioco/inbox/prop.cappello.png']).toBe(`b64:${data}`);
    expect(hub.files()['assets/game/caricati/prop.cappello.png']).toBe(`b64:${data}`);
    const saved = JSON.parse(hub.files()['content/assets.manifest.json']);
    expect(Object.keys(saved.assets)).toEqual(['bg.a', 'prop.cappello']);
    expect(hub.log()[0]).toBe('Studio: asset prop.cappello');
    // …e si vede subito, anche se non è ancora tra i file statici (sia dal gioco sia da /studio/).
    for (const p of ['/caricati/prop.cappello.png', '/studio/caricati/prop.cappello.png']) {
      const img = await call(p); expect(img.status).toBe(200); expect(img.headers.get('content-type')).toBe('image/png'); expect(Buffer.from(await img.arrayBuffer()).toString()).toBe('png finto');
    }
  });

  it('rifiuta caricamenti con ID o formato sbagliati', async () => {
    expect((await call('/api/import', { from: 'file', id: 'Cappello', name: 'a.png', data: 'aGk=' })).status).toBe(400);
    expect((await call('/api/import', { from: 'file', id: 'prop.x', name: 'a.exe', data: 'aGk=' })).status).toBe(400);
    expect((await call('/api/import', { from: 'url', id: 'prop.x', url: 'https://x' })).status).toBe(400);
  });

  it('lo Studio in /studio/ ritrova gli asset statici alla radice; il resto è 404', async () => {
    expect(await (await call('/studio/bg/static.webp')).text()).toBe('statico');
    expect((await call('/studio/bg/manca.webp')).status).toBe(404);
    expect((await call('/music/outrun/brano.m4a')).status).toBe(404);
    expect((await call('/package.json')).status).toBe(404);
  });

  it('senza token, o con un token sbagliato, lo dice chiaramente e non scrive', async () => {
    const none = await call('/api/content', undefined, env({ GITHUB_TOKEN: undefined }));
    expect(none.status).toBe(503); expect(((await none.json()) as any).error).toContain('GITHUB_TOKEN');
    const bad = await call('/api/save', { write: { 'game.json': '{}' }, remove: [] }, env({ GITHUB_TOKEN: 'sbagliato' }));
    expect(bad.status).toBe(502); expect(((await bad.json()) as any).error).toContain('token');
  });

  it('con Access configurato, chi scrive senza sessione valida è respinto (leggere resta possibile)', async () => {
    const e = env({ ACCESS_TEAM: 'squadra.cloudflareaccess.com', ACCESS_AUD: 'aud' });
    const before = hub.state.head;
    expect((await call('/api/save', { write: { 'game.json': '{}' }, remove: [] }, e)).status).toBe(403);
    const forged = worker.fetch(new Request('https://x.test/api/save', { method: 'POST', body: '{}', headers: { 'cf-access-jwt-assertion': `${btoa('{"alg":"RS256","kid":"k"}')}.${btoa(JSON.stringify({ aud: ['aud'], exp: 9e9, iss: 'https://squadra.cloudflareaccess.com' }))}.AAAA` } }), e);
    expect((await forged).status).toBe(403);
    expect(hub.state.head).toBe(before);
    expect((await call('/api/content', undefined, e)).status).toBe(200);
  });
});
