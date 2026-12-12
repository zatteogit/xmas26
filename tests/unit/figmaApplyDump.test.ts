import { describe, expect, it } from 'vitest';
import { COLLECTIONS, Game } from '../../schemas';
import { allEntries, applyDump } from '../../src/figma/applyDump';
import { keyTimes, liveClips, motionOf, warp } from '../../src/figma/motion';
import { poseFields } from '../../src/figma/poses';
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

describe('rientro da Figma: quali campi stanno sulle tavole', () => {
  it('niente schede di testo per i modelli delle schermate né per gli id dei modelli in game.trials.templates', () => {
    const bag = loadBag(), pointers = allEntries(bag).flatMap((x) => x.entries.map((e) => e.pointer)), models = Object.values(bag.game.trials.templates) as string[];
    expect(models.length).toBeGreaterThan(0);
    expect(pointers.filter((p) => models.some((m) => p.startsWith(`@layouts/${m}#`)))).toEqual([]);
    expect(pointers.filter((p) => p.startsWith('@game#trials.templates'))).toEqual([]);
    // le altre scene sì
    expect(pointers).toContain('@layouts/colosseo-quadrato#title');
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

describe('rientro da Figma: l’ordine dei gruppi è l’ordine nel gioco', () => {
  it('riordina le battute, ne duplica una e cambia il testo della copia; le risposte interne seguono le posizioni nuove', () => {
    const bag = loadBag(), lines = bag.dialogues['analytics-incontro'].lines, n = lines.length, [a, b] = [lines[0].text, lines[1].text];
    const answers = lines[0].options?.length ?? 0;
    const r = applyDump(bag, {
      ops: [
        { op: 'order', pointer: '@dialogues/analytics-incontro#lines', order: [1, 0, 0, ...lines.slice(2).map((_: unknown, i: number) => i + 2)], size: n },
        ...(answers > 1 ? [{ op: 'order' as const, pointer: '@dialogues/analytics-incontro#lines.1.options', order: [1, 0, ...Array.from({ length: answers - 2 }, (_, i) => i + 2)], size: answers }] : []),
      ],
      texts: [['@dialogues/analytics-incontro#lines.2.text', 'Battuta copiata e cambiata']],
    }, parse);
    expect(r.problems).toEqual([]);
    expect(lines).toHaveLength(n + 1);
    expect(lines[0].text).toBe(b);
    expect(lines[1].text).toBe(a);
    expect(lines[2].text).toBe('Battuta copiata e cambiata');
    expect(() => parse('dialogues', bag.dialogues['analytics-incontro'])).not.toThrow();
  });

  it('toglie una voce; rifiuta un elenco cambiato nel frattempo', () => {
    const bag = loadBag(), list = bag.trials.bilancio.questions, n = list.length, last = list[n - 1].text;
    const ok = applyDump(bag, { ops: [{ op: 'order', pointer: '@trials/bilancio#questions', order: list.slice(1).map((_: unknown, i: number) => i + 1), size: n }] }, parse);
    expect(ok.problems).toEqual([]);
    expect(list).toHaveLength(n - 1);
    expect(list[n - 2].text).toBe(last);
    const stale = applyDump(bag, { ops: [{ op: 'order', pointer: '@trials/bilancio#questions', order: [0], size: n + 5 }] }, parse);
    expect(stale.problems).toHaveLength(1);
    expect(list).toHaveLength(n - 1);
  });
});

describe('rientro da Figma: pose e immagini scelte con le varianti', () => {
  // gli stessi pacchetti che il plugin ha prodotto sul file Figma cambiando variante a un'istanza
  const poses: [string, string, string?][] = [['@dialogues/analytics-incontro#lines.1.pose', 'rilassata', 'gianni']];
  const scenes: { layout: string; element: string; set: Record<string, number | string> }[] = [
    { layout: 'colosseo-quadrato-chiusura', element: 'timbro', set: { assetId: 'prop.guantoni', width: 260, height: 121 } },
    { layout: 'colosseo-quadrato', element: 'fondale', set: { assetId: 'bg.fungo' } },
    { layout: 'colosseo-quadrato', element: 'riccardo', set: { assetId: 'char.riccardo.pose.saluto', width: 243, height: 470 } },
  ];

  it('ogni campo posa esposto ha un personaggio e una posa che esiste', () => {
    const bag = loadBag(), fields = poseFields(bag);
    expect(fields.length).toBeGreaterThan(20);
    for (const f of fields) expect(bag.characters[f.character].poses[f.pose], f.pointer).toBeTruthy();
    expect(new Set(fields.map((f) => f.pointer)).size).toBe(fields.length);
  });

  it('cambia la posa di una battuta e l’immagine di tre elementi di scena, ed è idempotente', () => {
    const bag = loadBag(), r = applyDump(bag, { poses, scenes }, parse);
    expect(r.problems).toEqual([]);
    expect(bag.dialogues['analytics-incontro'].lines[1].pose).toBe('rilassata');
    const el = (l: string, id: string) => bag.layouts[l].elements.find((e: any) => e.id === id);
    expect(el('colosseo-quadrato', 'riccardo')).toMatchObject({ assetId: 'char.riccardo.pose.saluto', width: 243, height: 470, x: 930 });
    expect(el('colosseo-quadrato', 'fondale').assetId).toBe('bg.fungo');
    expect(el('colosseo-quadrato-chiusura', 'timbro')).toMatchObject({ assetId: 'prop.guantoni', height: 121 });
    for (const c of r.changes) expect(() => parse(c.collection, bag[c.collection][c.id])).not.toThrow();
    expect(applyDump(bag, { poses, scenes }, parse).changes).toEqual([]);
  });

  it('una posa uguale a quella predefinita non scrive nulla; un campo vuoto si riempie', () => {
    const bag = loadBag(), field = poseFields(bag).find((f) => f.pointer === '@shops/analytics-bottega#keeperPose')!;
    expect(bag.shops['analytics-bottega'].keeperPose).toBeUndefined();
    expect(applyDump(bag, { poses: [[field.pointer, field.pose, field.character]] }, parse).changes).toEqual([]);
    const other = Object.keys(bag.characters[field.character].poses).find((p) => p !== field.pose)!;
    expect(applyDump(bag, { poses: [[field.pointer, other, field.character]] }, parse).problems).toEqual([]);
    expect(bag.shops['analytics-bottega'].keeperPose).toBe(other);
  });

  it('rifiuta un altro personaggio dove non si sceglie chi, una posa che non ha e un’immagine su un testo', () => {
    const bag = loadBag(), text = bag.layouts['viale-europa'].elements.find((e: any) => e.kind === 'text');
    const r = applyDump(bag, { poses: [['@choices/social-risposta#pose', 'saluto', 'david'], [poses[0][0], 'inesistente', 'gianni'], ['@dialogues/nessuno#lines.0.pose', 'saluto', 'gianni']], scenes: text ? [{ layout: 'viale-europa', element: text.id, set: { assetId: 'bg.fungo' } }] : [] }, parse);
    expect(r.changes).toEqual([]);
    expect(r.problems).toHaveLength(text ? 4 : 3);
  });
});

describe('rientro da Figma: chi gestisce, chi sfida e i testi collegati', () => {
  it('scambiando l’istanza cambia chi gestisce il negozio e il titolo con «{nome}» lo segue', async () => {
    const { withLinkedNames } = await import('../../src/content/links');
    const bag = loadBag(), david = bag.characters.david, pose = Object.keys(david.poses)[0];
    expect(bag.shops.garage.title).toBe('Garage di {nome}');
    const r = applyDump(bag, { poses: [['@shops/garage#keeperPose', pose, 'david']] }, parse);
    expect(r.problems).toEqual([]);
    expect(bag.shops.garage.keeper).toBe('david');
    expect((withLinkedNames(bag as any) as any).shops.garage.title).toBe(`Garage di ${david.name}`);
  });
  it('chi sfida per strada si scrive col nome; un nome sconosciuto non passa', async () => {
    const bag = loadBag(), ptr = '@routes/eur-copy#quests.0.character';
    expect(applyDump(bag, { texts: [[ptr, 'daniele']] }, parse).problems).toEqual([]);
    expect(bag.routes['eur-copy'].quests[0].character).toBe('daniele');
    const r = applyDump(bag, { texts: [[ptr, 'Nessuno Mai']] }, parse);
    expect(r.problems).toHaveLength(1);
    expect(bag.routes['eur-copy'].quests[0].character).toBe('daniele');
  });
  it('durata della guida e crediti dei percorsi si cambiano da Figma', () => {
    const bag = loadBag();
    expect(applyDump(bag, { texts: [['@routes/eur-copy#durationSec', '21'], ['@routes/eur-copy#pickups.0.credits', '7']] }, parse).problems).toEqual([]);
    expect(bag.routes['eur-copy'].durationSec).toBe(21);
    expect(bag.routes['eur-copy'].pickups[0].credits).toBe(7);
  });
});

describe('rientro da Figma: regia delle battute e chi parla', () => {
  it('le tendine cambiano piano, effetto e lato; «come il gioco» svuota il campo', async () => {
    const { directionFields } = await import('../../src/figma/direction');
    const bag = loadBag(), fields = directionFields(bag);
    expect(fields.find((f) => f.pointer === '@dialogues/analytics-incontro#lines.0.shot')?.label).toBe('campo lungo');
    const r = applyDump(bag, { picks: [
      ['@dialogues/analytics-incontro#lines.0.shot', 'come il gioco'],
      ['@dialogues/analytics-incontro#lines.1.fx', 'velocità'],
      ['@dialogues/analytics-incontro#lines.1.side', 'sinistra'],
      ['@dialogues/analytics-incontro#lines.1.tone', 'boh'],
    ] }, parse);
    const lines = bag.dialogues['analytics-incontro'].lines;
    expect('shot' in lines[0]).toBe(false);
    expect(lines[1].fx).toBe('velocita');
    expect(lines[1].side).toBe('left');
    expect(r.problems).toHaveLength(1);
    expect(() => parse('dialogues', bag.dialogues['analytics-incontro'])).not.toThrow();
  });

  it('la posa di Gigi per ogni scelta, e chi parla si cambia scambiando il personaggio', () => {
    const bag = loadBag(), player = bag.game.player, pose = Object.keys(bag.characters[player].poses)[1];
    expect(poseFields(bag).some((f) => f.pointer === '@dialogues/analytics-incontro#lines.0.options.0.pose' && f.character === player)).toBe(true);
    const other = Object.keys(bag.characters).find((id) => id !== 'gianni' && Object.keys(bag.characters[id].poses ?? {}).length)!, otherPose = Object.keys(bag.characters[other].poses)[0];
    const r = applyDump(bag, { poses: [
      ['@dialogues/analytics-incontro#lines.0.options.0.pose', pose, player],
      ['@dialogues/analytics-incontro#lines.1.pose', otherPose, other],
    ] }, parse);
    expect(r.problems).toEqual([]);
    const lines = bag.dialogues['analytics-incontro'].lines;
    expect(lines[0].options[0].pose).toBe(pose);
    expect(lines[1].speaker).toBe(other);
    expect(lines[1].pose).toBe(otherPose);
  });
});

describe('rientro da Figma: mappa e guida', () => {
  it('sposta un luogo, la partenza, un credito e un incontro; rifiuta ciò che non c’è', () => {
    const bag = loadBag(), route = bag.routes['eur-copy'];
    const r = applyDump(bag, { maps: [{ city: 'eur', landmarks: { fungo: { x: 470.4, y: 1100 }, nessuno: { x: 1, y: 1 } }, routes: { 'eur-copy': { start: { x: 590, y: 300 }, pickups: { c2: { at: 0.25, offset: -3 } }, quests: { sfida: { at: 0.6, offset: 1.1 } } }, 'eur-nessuno': {} } }] }, parse);
    expect(bag.cities.eur.landmarks.find((l: any) => l.id === 'fungo')).toMatchObject({ x: 470, y: 1100 });
    expect(route.points[0]).toEqual({ x: 590, y: 300 });
    expect(route.pickups.find((p: any) => p.id === 'c2')).toMatchObject({ at: 0.25, offset: -1 });
    expect(route.quests[0]).toMatchObject({ at: 0.6, offset: 1.1 });
    expect(r.problems).toHaveLength(2);
    expect(() => parse('routes', route)).not.toThrow();
    expect(applyDump(bag, { maps: [{ city: 'eur', routes: { 'eur-copy': { start: { x: 590, y: 300 } } } }] }, parse).changes).toEqual([]);
  });
});

describe('rientro da Figma: il selettore degli sfidanti', () => {
  it('ogni sfidante del gioco è una scheda in Figma: niente sfidanti aggiunti di nascosto da un gruppo', () => {
    const bag = loadBag();
    for (const id of ['bilancio', 'sfida-social']) {
      const t = bag.trials[id];
      expect(t.rosterGroup ?? '').toBe('');
      expect(t.roster.length).toBeGreaterThan(1);
    }
  });

  it('duplicare una scheda e scambiare il personaggio aggiunge uno sfidante; cancellarla lo toglie', () => {
    const bag = loadBag(), roster = bag.trials.bilancio.roster, n = roster.length;
    const add = applyDump(bag, {
      ops: [{ op: 'order', pointer: '@trials/bilancio#roster', order: [...roster.map((_: unknown, i: number) => i), n - 1], size: n }],
      poses: [[`@trials/bilancio#roster.${n}.pose`, 'saluto', 'david']],
      texts: [[`@trials/bilancio#roster.${n}.intro`, 'Anche io so i numeri']],
    }, parse);
    expect(add.problems).toEqual([]);
    expect(roster).toHaveLength(n + 1);
    expect(roster[n]).toMatchObject({ character: 'david', pose: 'saluto', intro: 'Anche io so i numeri' });
    expect(new Set(roster.map((r: { id: string }) => r.id)).size).toBe(n + 1);
    expect(() => parse('trials', bag.trials.bilancio)).not.toThrow();
    const drop = applyDump(bag, { ops: [{ op: 'order', pointer: '@trials/bilancio#roster', order: roster.slice(1).map((_: unknown, i: number) => i + 1), size: n + 1 }] }, parse);
    expect(drop.problems).toEqual([]);
    expect(roster).toHaveLength(n);
    expect(roster[n - 1].character).toBe('david');
  });
});
