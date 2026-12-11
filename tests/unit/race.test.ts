import { describe, expect, it } from 'vitest';
import { buildProject } from '../../src/content/project';
import { readContent } from '../helpers';
import { raceSim } from '../../src/gameplay/trial/Race';

const { project } = buildProject(readContent());
const cfg = project.trials['gran-premio-due-giri'].race!; // la versione lunga, senza vittoria garantita: qui si prova l'equilibrio della gara
const short = project.trials['gran-premio-lundquist'];
type Sim = ReturnType<typeof raceSim>;
function run(m: Sim, pilot: (m: Sim) => { gas: boolean; brake: boolean; key?: string }) {
  let n = 0;
  while (m.s.phase !== 'over' && n++ < 20000) { const b = pilot(m); if (b.key) m.press(b.key as never); m.step(16, b.gas, b.brake); }
  return { place: m.s.place, won: m.s.won, t: (m.s.t - m.lightsOut) / 1000, wide: m.s.wide };
}

describe('Gran Premio', () => {
  it('finisce sempre entro il tempo previsto, anche a mani ferme', () => {
    const r = run(raceSim(cfg, 3), () => ({ gas: false, brake: false }));
    expect(r.t).toBeLessThanOrEqual(cfg.durationSec + 0.1); expect(r.won).toBe(false);
  });
  it('in Autoplay si arriva primi, con qualsiasi sorteggio', () => {
    for (const seed of [1, 2, 3, 7, 11, 42]) { const m = raceSim(cfg, seed); const r = run(m, (x) => x.bot()); console.log('bot', seed, r); expect(r.won).toBe(true); }
  });
  it('vittoria garantita: nella gara della scaletta si arriva primi comunque, anche a mani ferme, e sempre entro il tempo', () => {
    expect(short.guaranteed).toBe(true);
    for (const pilot of [(x: Sim) => x.bot(), () => ({ gas: true, brake: false }), () => ({ gas: false, brake: false })]) for (const seed of [1, 4, 9]) {
      const r = run(raceSim(short.race, seed, undefined, false, true), pilot);
      expect(r.won).toBe(true); expect(r.place).toBe(1); expect(r.t).toBeLessThanOrEqual(short.race.durationSec + 0.1);
    }
    // senza la garanzia la stessa gara corta non si vince a mani ferme: la differenza la fa solo quel campo
    expect(run(raceSim(short.race, 3), () => ({ gas: false, brake: false })).won).toBe(false);
  });
  it('a tavoletta senza frenare e senza fare le prove non si vince: conta solo il primo posto', () => {
    for (const seed of [1, 5, 9]) { const r = run(raceSim(cfg, seed), () => ({ gas: true, brake: false })); console.log('flat', seed, r); expect(r.won).toBe(false); }
  });
  it('un pilota normale (frena tardi, prove fatte con calma) può vincere', () => {
    let wins = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = raceSim(cfg, seed);
      const r = run(m, (x) => { const b = x.bot(); const c = x.s.ch; let key = b.key;
        if (c && !c.done && x.s.t - Math.max(c.t0, c.flash) < (c.def.kind === 'domanda' ? 2200 : 480)) key = undefined;
        const lim = x.track.limit(x.me.d + x.me.speed * 0.16); return { gas: x.me.speed < lim * 1.04, brake: x.me.speed > lim * 1.12, key }; });
      console.log('human', seed, r); if (r.won) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });
});

import { applyEffect, check, initialState } from '../../src/engine/state';
import { figureOf } from '../../src/render/look';
import { duelWon } from '../../src/gameplay/trial/Questions';
import { bikeSim } from '../../src/gameplay/trial/Bike';
import { validateProject } from '../../src/content/validate';

describe('Guardaroba', () => {
  it('il cappello si indossa, la condizione lo vede, e un altro capo nello stesso posto lo sostituisce', () => {
    let s = initialState(project);
    expect(check(s, { type: 'wearing', item: 'cappello-natale' }, project)).toBe(false);
    s = applyEffect(s, { type: 'wear', slot: 'Testa', item: 'cappello-natale' });
    s = applyEffect(s, { type: 'wear', slot: 'Outfit', item: 'outfit-03' });
    expect(check(s, { type: 'wearing', item: 'cappello-natale' }, project)).toBe(true);
    expect(s.wear).toEqual({ Testa: 'cappello-natale', Outfit: 'outfit-03' });
    s = applyEffect(s, { type: 'wear', slot: 'Outfit', item: 'outfit-05' });
    expect(s.wear.Outfit).toBe('outfit-05');
  });
  it('abito e cappello valgono solo per chi gioca; il cappello resta dentro la figura, sopra la testa', () => {
    const wear = { Testa: 'cappello-natale', Outfit: 'outfit-03' }, luigi = project.characters.luigi;
    const f = figureOf(project, wear, luigi);
    expect(f.asset).toBe('outfit.luigi.pose.03.senza-cappello'); expect(f.hat).toBeDefined();
    for (const pose of Object.keys(luigi.poses)) { const g = figureOf(project, { Testa: 'cappello-natale' }, luigi, pose); expect(g.hat, pose).toBeDefined(); expect(parseFloat(String(g.hat!.style.top))).toBeLessThan(12); }
    const other = figureOf(project, wear, project.characters.gianni);
    expect(other.hat).toBeUndefined(); expect(other.asset).toBe(project.characters.gianni.poses[project.characters.gianni.defaultPose]);
  });
  it('la boutique non lascia uscire senza cappello, e la validazione protegge da un obbligo fuori catalogo', () => {
    const shop = project.shops.boutique;
    expect(shop.required).toContain('cappello-natale');
    const broken = { ...project, shops: { ...project.shops, boutique: { ...shop, required: ['non-esiste'] } } };
    expect(validateProject(broken).some((i) => i.level === 'error' && i.message.includes('obbligatorio'))).toBe(true);
  });
});

describe('Sfide dal vivo', () => {
  it('a domande vince chi ne sa di più; a pari merito vale la soglia', () => {
    expect(duelWon(2, 1, 2)).toBe(true); expect(duelWon(1, 2, 1)).toBe(false); expect(duelWon(2, 2, 2)).toBe(true); expect(duelWon(1, 1, 2)).toBe(false);
  });
  it('in bici lo sfidante in sala va avanti solo se pedala lui', () => {
    const cfg = project.trials['sfida-daniele'].bike;
    const still = bikeSim(cfg, true); for (let t = 0; t < 3000; t += 16) still.step(16, false, false);
    expect(still.s.rival).toBe(0);
    const m = bikeSim(cfg, true); let side: 'l' | 'r' = 'l';
    for (let t = 0; t < 3000; t += 16) { if (t % 160 === 0) { m.stroke(side, 1); side = side === 'l' ? 'r' : 'l'; } m.step(16, false, false); }
    expect(m.s.rival).toBeGreaterThan(0); expect(m.s.me).toBe(0);
  });
});
