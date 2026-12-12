import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../../worker/index';
import { codeOf } from '../../worker/figma';
import { fakeGithub } from '../helpers/fakeGithub';

// I contenuti veri del gioco, così come stanno su GitHub.
const start = () => {
  const files: Record<string, string> = {};
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json')) files[p.replaceAll('\\', '/')] = readFileSync(p, 'utf8'); } };
  walk('content'); return files;
};
let hub: ReturnType<typeof fakeGithub>;
const env: Env = { ASSETS: { fetch: async () => new Response('no', { status: 404 }) }, GITHUB_REPO: 'tizio/gioco', GITHUB_BRANCH: 'main', GITHUB_TOKEN: 'buono' };
const post = (body: unknown) => worker.fetch(new Request('https://x.test/api/figma', { method: 'POST', body: JSON.stringify(body) }), env);
const get = (p: string) => worker.fetch(new Request(`https://x.test${p}`), env);
const ID = 'abcdef012345', move = { scenes: [{ layout: 'viale-europa', element: 'luigi', set: { x: 612 } }] };

beforeEach(() => {
  hub = fakeGithub(start());
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => hub.handle(init?.method ?? 'GET', String(url), init?.body as string | undefined, new Headers(init?.headers).get('authorization')));
});
afterEach(() => vi.unstubAllGlobals());

describe('Worker online: le modifiche di Figma entrano nel gioco', () => {
  it('applica il pacchetto con un commit, una volta sola, e ne dà l’esito', async () => {
    expect(await (await get(`/api/figma/esito?id=${ID}`)).json()).toEqual({ applied: false, commit: null });
    const res = await post({ id: ID, dump: move }), out = await res.json() as any;
    expect(res.status).toBe(200);
    expect(out).toMatchObject({ ok: true, commit: hub.state.head, code: codeOf(ID), changes: [{ file: 'layouts/viale-europa.json' }] });
    expect(JSON.parse(hub.files()['content/layouts/viale-europa.json']).elements.find((e: any) => e.id === 'luigi').x).toBe(612);
    expect(hub.log()[0]).toContain(`Figma-Package: ${ID}`);
    const esito = await get(`/api/figma/esito?id=${ID}`);
    expect(await esito.json()).toEqual({ applied: true, commit: hub.state.head.slice(0, 7) });
    expect(esito.headers.get('access-control-allow-origin')).toBe('*');
    // lo stesso pacchetto, rimandato, non fa un secondo commit
    const again = await (await post({ id: ID, dump: move })).json() as any;
    expect(again).toMatchObject({ ok: true, already: true, code: codeOf(ID) });
    expect(hub.log()).toHaveLength(2);
  });

  it('aggiunge e toglie voci di un elenco', async () => {
    const before = JSON.parse(hub.files()['content/trials/bilancio.json']).questions.length;
    const res = await post({ id: ID, dump: { ops: [{ op: 'add', pointer: '@trials/bilancio#questions', from: 0, to: before }, { op: 'remove', pointer: '@trials/bilancio#questions', at: 1 }] } });
    expect(res.status).toBe(200);
    expect(JSON.parse(hub.files()['content/trials/bilancio.json']).questions).toHaveLength(before);
  });

  it('cambia una posa e l’immagine di un elemento; un’immagine che il gioco non ha viene rifiutata', async () => {
    const res = await post({ id: ID, dump: { poses: [['@dialogues/analytics-incontro#lines.1.pose', 'rilassata', 'gianni']], scenes: [{ layout: 'colosseo-quadrato', element: 'riccardo', set: { assetId: 'char.riccardo.pose.saluto', width: 243 } }] } });
    expect(res.status).toBe(200);
    expect(JSON.parse(hub.files()['content/dialogues/analytics-incontro.json']).lines[1].pose).toBe('rilassata');
    expect(JSON.parse(hub.files()['content/layouts/colosseo-quadrato.json']).elements.find((e: any) => e.id === 'riccardo').assetId).toBe('char.riccardo.pose.saluto');
    const commits = hub.log().length;
    const bad = await post({ id: ID + 'x', dump: { scenes: [{ layout: 'colosseo-quadrato', element: 'riccardo', set: { assetId: 'char.nessuno.pose.x' } }] } });
    expect(bad.status).toBe(422);
    expect(hub.log()).toHaveLength(commits);
  });

  it('tutto o niente: una sola modifica inaccettabile e non si scrive nulla', async () => {
    const res = await post({ id: ID, dump: { scenes: [...move.scenes, { layout: 'viale-europa', element: 'nessuno', set: { x: 1 } }] } }), out = await res.json() as any;
    expect(res.status).toBe(422);
    expect(out.problems).toHaveLength(1);
    expect(hub.log()).toEqual(['inizio']);
  });

  it('rifiuta ciò che non è un pacchetto e serve la pagina di invio', async () => {
    expect((await post({ id: 'x', dump: move })).status).toBe(400);
    expect((await post({ id: ID })).status).toBe(400);
    expect((await get('/api/figma/esito?id=../x')).status).toBe(400);
    const page = await get('/invia');
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await page.text()).toContain('/api/figma');
  });
});
