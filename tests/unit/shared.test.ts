import { describe, expect, it } from 'vitest';
import { mergeShared } from '../../src/editor/backend';

const base = { 'game.json': { title: 'A' }, 'nodes/x.json': { id: 'x' }, 'assets.manifest.json': { schemaVersion: 1, assets: { 'bg.a': { id: 'bg.a', path: 'bg/a.webp' } } } };

describe('Studio online: contenuti condivisi', () => {
  it('ciò che è stato salvato sostituisce i contenuti di partenza, i file eliminati spariscono', () => {
    const out = mergeShared(base, [{ path: 'game.json', text: '{"title":"B"}' }, { path: 'nodes/x.json', text: '', removed: true }, { path: 'nodes/y.json', text: '{"id":"y"}' }], []);
    expect(out['game.json']).toEqual({ title: 'B' }); expect(out['nodes/x.json']).toBeUndefined(); expect(out['nodes/y.json']).toEqual({ id: 'y' });
  });
  it('un documento rovinato non blocca gli altri e il manifest non si sovrascrive dai file', () => {
    const out = mergeShared(base, [{ path: 'game.json', text: '{rotto' }, { path: 'assets.manifest.json', text: '{}' }], []);
    expect(out['game.json']).toEqual({ title: 'A' }); expect((out['assets.manifest.json'] as any).assets['bg.a']).toBeTruthy();
  });
  it('gli asset caricati entrano nel manifest solo se puntano all’archivio della pagina', () => {
    const ok = { id: 'bg.nuovo', path: '', url: '/_blob/abc', kind: 'image' }, bad = { id: 'bg.cattivo', path: '', url: 'https://altrove.example/x.png', kind: 'image' };
    const out = mergeShared(base, [], [{ entry: JSON.stringify(ok) }, { entry: JSON.stringify(bad) }, { entry: 'x' }]) as any;
    expect(Object.keys(out['assets.manifest.json'].assets).sort()).toEqual(['bg.a', 'bg.nuovo']);
    expect((base['assets.manifest.json'] as any).assets['bg.nuovo']).toBeUndefined(); // l'originale non si tocca
  });
});
