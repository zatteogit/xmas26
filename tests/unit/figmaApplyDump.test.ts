import { describe, expect, it } from 'vitest';
import { COLLECTIONS, Game } from '../../schemas';
import { applyDump } from '../../src/figma/applyDump';
import { keyTimes, liveClips, motionOf, warp } from '../../src/figma/motion';
import { loadBag } from '../../scripts/figma/lib';

const parse = (c: string, d: unknown) => (c === 'game' ? Game : (COLLECTIONS as Record<string, { schema: { parse: (d: unknown) => any } }>)[c].schema).parse(d);

describe('rientro da Figma: scene e filmati', () => {
  it('un pacchetto vuoto non cambia nulla', () => {
    const r = applyDump(loadBag(), {}, parse);
    expect(r.changes).toEqual([]);
    expect(r.problems).toEqual([]);
  });

  it('riporta posizione e opacità di un elemento, ed è idempotente', () => {
    const bag = loadBag(), dump = { scenes: [{ layout: 'viale-europa', element: 'luigi', set: { x: 600, opacity: 0.5 } }] };
    const r = applyDump(bag, dump, parse), el = bag.layouts['viale-europa'].elements.find((e: any) => e.id === 'luigi');
    expect(el.x).toBe(600);
    expect(el.opacity).toBe(0.5);
    expect(r.changes.map((c) => c.collection + '/' + c.id)).toEqual(['layouts/viale-europa']);
    expect(() => parse('layouts', bag.layouts['viale-europa'])).not.toThrow();
    expect(applyDump(bag, dump, parse).changes).toEqual([]);
  });

  it('segnala elementi che non esistono e campi che non si riportano', () => {
    const r = applyDump(loadBag(), { scenes: [{ layout: 'viale-europa', element: 'nessuno', set: { x: 1 } }, { layout: 'viale-europa', element: 'luigi', set: { src: 'x' } }] }, parse);
    expect(r.changes).toEqual([]);
    expect(r.problems).toHaveLength(2);
  });

  it('i tempi di Figma uguali a quelli del gioco non producono modifiche', () => {
    const bag = loadBag();
    for (const tl of Object.values(bag.timelines) as any[]) {
      const scene = Object.values(bag.nodes).find((n: any) => n.timeline === tl.id) as any;
      if (!scene) continue;
      const m = motionOf(parse('layouts', bag.layouts[scene.layout]), parse('timelines', tl));
      const nodes = Object.fromEntries(Object.entries(m.tracks).map(([k, f]) => [k, keyTimes(f as any)]));
      const caps = liveClips(tl).filter((c) => c.type === 'caption').map((c) => [c.startMs / 1000, (c.startMs + c.durationMs) / 1000, c.text ?? '']);
      const r = applyDump(bag, { motions: [{ title: tl.title, d: tl.durationMs / 1000, nodes, captions: caps as any }] }, parse);
      expect(r.changes, tl.id).toEqual([]);
    }
  });

  it('un fotogramma chiave spostato sposta il clip', () => {
    const bag = loadBag(), tl = bag.timelines['intro-varco'], scene = Object.values(bag.nodes).find((n: any) => n.timeline === tl.id) as any;
    const m = motionOf(parse('layouts', bag.layouts[scene.layout]), parse('timelines', tl));
    const nodes = Object.fromEntries(Object.entries(m.tracks).map(([k, f]) => [k, keyTimes(f as any)]));
    const name = 'Varco · riga piccola', before = [...nodes[name]];
    nodes[name] = before.map((t, i) => (i === 1 || i === 2 ? t + 1 : t));
    const clip = liveClips(tl).find((c: any) => c.id === 'nota-show'), start = clip.startMs;
    const caps = liveClips(tl).filter((c) => c.type === 'caption').map((c) => [c.startMs / 1000, (c.startMs + c.durationMs) / 1000, c.text ?? '']);
    const r = applyDump(bag, { motions: [{ title: tl.title, d: tl.durationMs / 1000, nodes, captions: caps as any }] }, parse);
    expect(clip.startMs).toBe(start + 1000);
    expect(r.problems).toEqual([]);
    expect(() => parse('timelines', tl)).not.toThrow();
  });

  it('warp interpola tra i fotogrammi chiave', () => {
    const w = warp([0, 2, 4], [0, 3, 4]);
    expect(w(2)).toBeCloseTo(3);
    expect(w(1)).toBeCloseTo(1.5);
    expect(w(3)).toBeCloseTo(3.5);
  });
});

describe('rientro da Figma: voci aggiunte e tolte', () => {
  it('aggiunge una domanda copiandone una, ne cambia il testo, ne toglie un’altra', () => {
    const bag = loadBag(), list = bag.trials.bilancio.questions, n = list.length, second = list[1].text, third = list[2].text;
    const r = applyDump(bag, { ops: [{ op: 'add', pointer: '@trials/bilancio#questions', from: 0, to: n }, { op: 'remove', pointer: '@trials/bilancio#questions', at: 1 }], texts: [[`@trials/bilancio#questions.${n}.text`, 'Domanda nuova?']] }, parse);
    expect(r.problems).toEqual([]);
    expect(list).toHaveLength(n);
    expect(list.some((q: any) => q.text === second)).toBe(false);
    expect(list[1].text).toBe(third);
    expect(list[n - 1].text).toBe('Domanda nuova?');
    expect(new Set(list.map((q: any) => q.id ?? q.text)).size).toBe(n);
    expect(() => parse('trials', bag.trials.bilancio)).not.toThrow();
  });

  it('rifiuta un’aggiunta che non è in fondo all’elenco e un elenco che non esiste', () => {
    const bag = loadBag(), n = bag.trials.bilancio.questions.length;
    const r = applyDump(bag, { ops: [{ op: 'add', pointer: '@trials/bilancio#questions', from: 0, to: n + 3 }, { op: 'remove', pointer: '@trials/bilancio#niente', at: 0 }] }, parse);
    expect(r.changes).toEqual([]);
    expect(r.problems).toHaveLength(2);
    expect(bag.trials.bilancio.questions).toHaveLength(n);
  });
});
