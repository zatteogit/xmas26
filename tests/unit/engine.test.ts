import { describe, expect, it } from 'vitest';
import { buildProject, projectToFiles } from '../../src/content/project';
import { pathDurations, validateProject } from '../../src/content/validate';
import { END, nextNodeId } from '../../src/engine/graph';
import { StoryRunner } from '../../src/engine/runner';
import { applyTx, carMods, carScore, check, initialState } from '../../src/engine/state';
import { discounts, priceOf, unlocked } from '../../src/engine/shop';
import { galleryDurationSec } from '../../src/gameplay/Gallery';
import { isSolved, shuffled } from '../../src/gameplay/Puzzle';
import { poseOnRoute, sampleRoute } from '../../src/gameplay/route';
import { buildCity, groundMask, hitRect, nearestIndex, ROAD, WATER } from '../../src/gameplay/city';
import { evalStage } from '../../src/render/evalStage';
import { readContent } from '../helpers';

const load = () => buildProject(readContent());

describe('contenuti', () => {
  it('rispettano gli schemi e la validazione semantica', () => {
    const { project, issues } = load();
    expect(issues).toEqual([]);
    expect(validateProject(project).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('restano entro il budget', () => {
    const { project } = load(); const d = pathDurations(project);
    expect(d.nominal).toBeLessThanOrEqual(project.game.budget.nominalSec);
    expect(d.max).toBeLessThanOrEqual(project.game.budget.maxSec);
  });
  it('round-trip: Project → file → Project è stabile', () => {
    const { project } = load();
    const files = Object.fromEntries(Object.entries(projectToFiles(project)).map(([k, v]) => [k, JSON.parse(v)]));
    const again = buildProject({ ...files, 'assets.manifest.json': project.manifest });
    expect(again.issues).toEqual([]);
    expect(projectToFiles(again.project)).toEqual(projectToFiles(project));
  });
  it('segnala riferimenti rotti e cicli senza uscita', () => {
    const { project } = load();
    const broken = structuredClone(project);
    broken.nodes['copy-quiz'].content = 'inesistente';
    broken.nodes['copy-shop'].outcomes = { default: 'copy-shop' };
    const msgs = validateProject(broken).filter((i) => i.level === 'error').map((i) => i.message).join('\n');
    expect(msgs).toMatch(/inesistente/); expect(msgs).toMatch(/non si arriva alla fine/);
  });
});

describe('stato ed effetti', () => {
  it('le transazioni sono idempotenti', () => {
    const { project } = load(); const s0 = initialState(project);
    const s1 = applyTx(s0, 'tx', [{ type: 'addCredits', amount: 10 }, { type: 'addItem', item: 'caffe' }]);
    const s2 = applyTx(s1, 'tx', [{ type: 'addCredits', amount: 10 }, { type: 'addItem', item: 'caffe' }]);
    expect(s2).toBe(s1); expect(s1.credits).toBe(s0.credits + 10); expect(s1.inventory.caffe).toBe(1);
    expect(check(s1, { type: 'hasItem', item: 'caffe' }, project)).toBe(true); expect(check(s1, { type: 'creditsGte', amount: 9999 }, project)).toBe(false);
  });
  it('garage: i ricambi montati fanno il punteggio dell’auto, uno per posto, e sbloccano ciò che lo richiede', () => {
    const { project } = load(); let s = initialState(project);
    expect(carScore(project, s)).toBe(0);
    s = applyTx(s, 'a', [{ type: 'installPart', slot: 'Motore', item: 'marmitta' }, { type: 'installPart', slot: 'Tetto', item: 'portapacchi' }]);
    expect(carMods(project, s).topSpeed).toBe(10); expect(carScore(project, s)).toBe(40);
    const casa = project.shops['analytics-bottega'].entries.find((e) => e.item === 'casa-fungo')!;
    expect(unlocked(project, initialState(project), casa)).toBe(false); expect(unlocked(project, s, casa)).toBe(true);
    s = applyTx(s, 'b', [{ type: 'installPart', slot: 'Motore', item: 'gomme' }]); // stesso posto: il ricambio vecchio esce
    expect(Object.values(s.car)).not.toContain('marmitta');
  });
  it('negozio: gli sconti a condizione e quelli degli oggetti posseduti si sommano', () => {
    const { project } = load(); const shop = project.shops['design-bottega'], e = shop.entries.find((x) => x.item === 'marmitta')!; let s = initialState(project);
    expect(priceOf(project, s, shop, e)).toBe(45);
    s = applyTx(s, 'a', [{ type: 'completeMission', mission: 'copy' }, { type: 'addItem', item: 'penna-rossa' }]);
    expect(discounts(project, s, shop).percent).toBe(25); expect(priceOf(project, s, shop, e)).toBe(34);
  });
  it('i crediti non scendono sotto zero', () => {
    const { project } = load();
    expect(applyTx(initialState(project), 'x', [{ type: 'addCredits', amount: -9999 }]).credits).toBe(0);
  });
});

describe('StoryRunner', () => {
  it('percorre la sequenza fino alla fine con gli outcome di fallback', () => {
    const { project } = load(); const r = new StoryRunner(project); const visited: string[] = [];
    for (let i = 0; i < 50 && !r.state.ended; i++) { visited.push(r.node.id); r.complete(); }
    expect(visited).toEqual(project.game.sequence); expect(r.state.ended).toBe(true);
  });
  it('segue le diramazioni esplicite', () => {
    const { project } = load();
    project.nodes['copy-quiz'].outcomes = { wrong: 'copy-premio' };
    expect(project.game.sequence.indexOf('copy-shop')).toBe(project.game.sequence.indexOf('copy-quiz') + 1);
    expect(nextNodeId(project, 'copy-quiz', 'wrong')).toBe('copy-premio');
    expect(nextNodeId(project, 'copy-quiz', 'correct')).toBe('copy-shop');
    expect(nextNodeId(project, 'finale', 'default')).toBe(END);
  });
  it('ricominciare una scena annulla i suoi effetti, i checkpoint ripristinano lo stato', () => {
    const { project } = load(); const r = new StoryRunner(project, { from: 'copy-shop' });
    const before = r.state.game.credits;
    r.apply('buy:caffe:0', [{ type: 'addCredits', amount: -10 }, { type: 'addItem', item: 'caffe' }]);
    r.apply('buy:caffe:0', [{ type: 'addCredits', amount: -10 }, { type: 'addItem', item: 'caffe' }]);
    expect(r.state.game.credits).toBe(before - 10);
    r.restartNode();
    expect(r.state.game.credits).toBe(before); expect(r.state.game.inventory.caffe).toBeUndefined();
    r.complete(); r.complete(undefined, [{ type: 'addXp', amount: 5 }]);
    expect(r.state.game.xp).toBe(5);
    r.goToCheckpoint(0);
    expect(r.node.id).toBe('copy-shop'); expect(r.state.game.xp).toBe(0);
  });
  it('la stazione passa alla guida e torna ai valori del checkpoint', () => {
    const { project } = load();
    const r = new StoryRunner(project, { from: 'autoradio' });
    const first = project.game.audio.radio[0].music;
    const second = project.game.audio.radio[1].music;
    r.setRadio(second);
    r.complete();
    expect(r.state.game.radio).toBe(second);
    expect(r.node.id).toBe('copy-guida');
    r.setRadio(first);
    r.restartNode();
    expect(r.state.game.radio).toBe(second);
    r.goToCheckpoint(0);
    expect(r.state.game.radio).toBeUndefined();
  });
  it('non salta le scene protette', () => {
    const { project } = load(); project.nodes.prologo.skippable = false;
    const r = new StoryRunner(project);
    expect(r.skip()).toBe(false); expect(r.node.id).toBe('prologo');
  });
  it('salta una scena quando le condizioni skipIf sono vere', () => {
    const { project } = load(); project.nodes['copy-guida'].skipIf = [{ type: 'creditsGte', amount: 0 }];
    const r = new StoryRunner(project, { from: 'autoradio' }); r.complete();
    expect(r.node.id).toBe('copy-dialogo');
  });
});

describe('timeline', () => {
  it('lo scrub è una funzione pura del tempo', () => {
    const { project } = load(); const l = project.layouts.prologo, tl = project.timelines.prologo;
    expect(evalStage(l, tl, 5000)).toEqual(evalStage(l, tl, 5000));
    const ids = (t: number) => evalStage(l, tl, t).elements.map((e) => e.id);
    expect(ids(1000)).toContain('paolo'); expect(ids(1000)).not.toContain('luigi');
    expect(ids(55000)).toContain('luigi'); expect(ids(55000)).not.toContain('paolo');
    expect(evalStage(l, tl, 30000).captions[0].speaker).toBe('paolo');
  });
  it('i tween interpolano e mantengono il valore finale', () => {
    const { project } = load(); const l = project.layouts.prologo, tl = project.timelines.prologo;
    const x = (t: number) => evalStage(l, tl, t).elements.find((e) => e.id === 'luigi')!.x;
    expect(x(14000)).toBe(2100); expect(x(15000)).toBeLessThan(2100); expect(x(15000)).toBeGreaterThan(1300); expect(x(30000)).toBe(1300);
  });
});

describe('puzzle', () => {
  it('riconosce la soluzione per ordine, associazione e selezione, e non parte mai già risolto', () => {
    const { project } = load();
    const o = project.puzzles['design-prova']; const ids = o.items.map((i) => i.id);
    expect(isSolved(o, ids, {}, [])).toBe(true); expect(isSolved(o, [...ids].reverse(), {}, [])).toBe(false);
    expect(shuffled(o.items).map((i) => i.id)).not.toEqual(ids);
    const m = project.puzzles['analytics-prova'];
    expect(isSolved(m, [], Object.fromEntries(m.items.map((i) => [i.id, i.id])), [])).toBe(true);
    expect(isSolved(m, [], { visite: 'tempo', tempo: 'visite', rimbalzo: 'rimbalzo', conversione: 'conversione' }, [])).toBe(false);
    const s = project.puzzles['social-prova'];
    expect(isSolved(s, [], {}, ['a', 'c'])).toBe(true); expect(isSolved(s, [], {}, ['a', 'b', 'c'])).toBe(false);
  });
});

describe('tributo', () => {
  it('non si può saltare e dura quanto dichiarato', () => {
    const { project } = load(); const r = new StoryRunner(project, { from: 'tributo' });
    expect(r.skip()).toBe(false); expect(r.node.id).toBe('tributo');
    expect(project.nodes.tributo.timeoutSec).toBeUndefined();
    expect(galleryDurationSec(project.galleries.tributo)).toBe(project.nodes.tributo.targetDurationSec);
  });
  it('il percorso nominale e il massimo rientrano nel budget con la scena dell’autoradio', () => {
    const { project } = load(); expect(pathDurations(project)).toMatchObject({ nominal: 540, max: 600 });
  });
});

describe('percorso guida', () => {
  it('parte e arriva agli estremi, a velocità costante', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }]; const s = sampleRoute(pts, 100);
    expect(poseOnRoute(s, 0)).toMatchObject({ x: 0, y: 0 });
    const end = poseOnRoute(s, 1); expect(end.x).toBeCloseTo(100, 0); expect(end.y).toBeCloseTo(300, 0);
    const steps = s.slice(1).map((p, i) => Math.hypot(p.x - s[i].x, p.y - s[i].y));
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.2);
  });
});

describe('città della guida', () => {
  const project = load().project; const route = project.routes['eur-copy']; const def = project.cities[route.city]; const city = buildCity(route, def, project.game.canvas);
  it('sulla mappa illustrata non genera palazzi; strade e acqua si leggono dai colori', () => {
    expect(def.ground).toBe(true); expect(city.buildings).toEqual([]);
    // Una riga di cinque pixel: prato, strada chiara, prato, prato, acqua.
    const px = [[60, 140, 60], [235, 232, 228], [60, 140, 60], [60, 140, 60], [20, 170, 200]].flatMap((c) => [...c, 255]);
    expect([...groundMask(px, 5, 1, { minLight: 200, maxSpread: 28, tolerance: 1, waterMargin: 60, solid: [] })]).toEqual([ROAD, ROAD, ROAD, 0, WATER]);
  });
  it('genera palazzi che non invadono le strade ed è deterministica', () => {
    const def = { ...project.cities[route.city], ground: false, buildings: true }; const city = buildCity(route, def, project.game.canvas);
    expect(city.buildings.length).toBeGreaterThan(100);
    for (const b of city.buildings) for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]]) expect(city.roadDist(x, y)).toBeGreaterThan(city.roadWidth / 2);
    expect(buildCity(route, def, project.game.canvas).buildings).toEqual(city.buildings);
  });
  it('il percorso GPS è tutto su strada e finisce alla destinazione', () => {
    for (const p of city.main) expect(city.roadDist(p.x, p.y)).toBeLessThan(30);
    const end = route.points.at(-1)!; expect(city.main.at(-1)).toEqual({ x: end.x * def.worldScale, y: end.y * def.worldScale });
    expect(nearestIndex(city.main, city.main[300].x + 5, city.main[300].y, 290).index).toBe(300);
  });
  it('un urto spinge fuori dal palazzo', () => {
    const b = { x: 100, y: 100, w: 200, h: 200, tone: 0 };
    expect(hitRect(50, 200, 40, b)).toBeNull();
    expect(hitRect(80, 200, 40, b)).toMatchObject({ nx: -1, ny: 0, depth: 20 });
    expect(hitRect(200, 200, 40, b)!.depth).toBeGreaterThan(100);
  });
});
