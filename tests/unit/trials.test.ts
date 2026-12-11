import { describe, expect, it } from 'vitest';
import { buildProject } from '../../src/content/project';
import { validateProject } from '../../src/content/validate';
import { detourFits, nextNodeId, nominalFrom, pathDurations } from '../../src/engine/graph';
import { bikeSim } from '../../src/gameplay/trial/Bike';
import { ANSWER, boxSim } from '../../src/gameplay/trial/Boxing';
import { pickQuestions } from '../../src/gameplay/trial/Questions';
import { trialPassed } from '../../src/gameplay/Trial';
import { readContent } from '../helpers';

const { project } = buildProject(readContent());

describe('prove', () => {
  it('ogni domanda ha una sola risposta giusta e le domande di bilancio dichiarano la fonte', () => {
    for (const t of Object.values(project.trials)) for (const q of t.questions) {
      expect(q.options.filter((o) => o.correct), `${t.id}/${q.id}`).toHaveLength(1);
      if (t.topic === 'bilancio') expect(q.source, `${t.id}/${q.id}`).toContain('posteitaliane.it');
    }
    expect(validateProject(project).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('pesca le domande in ordine, oppure a caso ma sempre nello stesso modo per la stessa partita', () => {
    const t = project.trials.fisica;
    expect(pickQuestions(t, 1).map((q) => q.id)).toEqual(t.questions.slice(0, t.ask).map((q) => q.id));
    const mixed = { ...t, shuffle: true };
    expect(pickQuestions(mixed, 5).map((q) => q.id)).toEqual(pickQuestions(mixed, 5).map((q) => q.id));
    expect(new Set(pickQuestions(mixed, 5).map((q) => q.id)).size).toBe(t.ask);
  });
  it('una prova in due fasi si supera vincendone una', () => {
    const t = { ...project.trials['sfida-daniele'], kind: 'bici-pugilato' as const };
    expect(trialPassed(t, [true, false])).toBe(true); expect(trialPassed(t, [false, false])).toBe(false);
    expect(trialPassed({ ...t, guaranteed: true }, [false, false])).toBe(true); // vittoria garantita: il verdetto non dipende dalle fasi
  });
});

describe('sfide di strada', () => {
  it('dopo la sfida si torna alla missione, e il percorso nominale non cambia', () => {
    expect(nextNodeId(project, 'copy-guida', 'sfida')).toBe('strada-lavoro');
    expect(nextNodeId(project, 'strada-lavoro', 'passed')).toBe('copy-garage');
    expect(nextNodeId(project, 'strada-lavoro', 'failed')).toBe('copy-garage');
    const d = pathDurations(project);
    expect(d.nominal).toBeLessThanOrEqual(project.game.budget.nominalSec); expect(d.detours).toBeGreaterThan(d.nominal);
  });
  it('una sfida si offre solo se c’è tempo per finirla entro il limite', () => {
    const start = project.game.budget.nominalSec - nominalFrom(project, 'copy-guida'); // in orario
    expect(detourFits(project, start, 'copy-guida', 'sfida')).toBe(true);
    expect(detourFits(project, start + 55, 'copy-guida', 'sfida')).toBe(false); // in ritardo: niente deviazioni
    expect(detourFits(project, 0, 'copy-guida', 'non-esiste')).toBe(false);
  });
});

describe('bici', () => {
  const cfg = project.trials['sfida-daniele'].bike;
  const run = (strokesPerSec: number, sprint = false) => {
    const m = bikeSim(cfg); let next = 0;
    for (let t = 0; t < 60000 && !m.s.over; t += 16) { if (strokesPerSec && t >= next) { m.stroke(m.s.lastSide === 'l' ? 'r' : 'l'); next = t + 1000 / strokesPerSec; } m.step(16, sprint && m.s.me / cfg.distance > 0.6); }
    return m.s;
  };
  it('finisce sempre: anche senza pedalare la gara si chiude allo scadere', () => {
    const s = run(0); expect(s.over).toBe(true); expect(s.won).toBe(false); expect(s.t).toBeLessThanOrEqual(cfg.durationSec * 1000 + 16);
  });
  it('al ritmo giusto, con lo scatto finale, si vince; frullando a vuoto no', () => {
    expect(run(cfg.cadence, true).won).toBe(true);
    expect(run(cfg.cadence * 2.5).won).toBe(false);
  });
  it('premere due volte lo stesso lato non conta', () => {
    const m = bikeSim(cfg); expect(m.stroke('l')).toBe(true); expect(m.stroke('l')).toBe(false); expect(m.stroke('r')).toBe(true);
  });
});

describe('pugilato', () => {
  const cfg = project.trials['sfida-daniele'].boxing;
  it('chi legge i colpi e contrattacca manda giù l’avversario', () => {
    const m = boxSim(cfg);
    for (let t = 0; t < 60000 && !m.s.over; t += 16) {
      if (m.s.phase === 'windup' && m.s.until - m.s.t < 200 && m.s.t - m.s.guardAt > 400) m.evade(ANSWER[m.s.move]);
      if (m.s.phase === 'open') m.punch(m.s.stars > 0);
      m.step(16);
    }
    expect(m.s.won).toBe(true); expect(m.s.taken).toBe(0); expect(m.s.landed).toBeGreaterThanOrEqual(Math.ceil(cfg.rivalEnergy / 2));
  });
  it('chi non fa niente va al tappeto ma l’incontro finisce lo stesso', () => {
    const m = boxSim(cfg);
    for (let t = 0; t < 60000 && !m.s.over; t += 16) m.step(16);
    expect(m.s.over).toBe(true); expect(m.s.won).toBe(false); expect(m.s.falls).toBeGreaterThan(0);
  });
  it('picchiare a caso viene parato e lascia scoperti', () => {
    const m = boxSim(cfg); m.step(16);
    expect(m.punch()).toBe('blocked'); expect(m.s.energy).toBe(cfg.rivalEnergy);
    m.evade('left'); expect(m.s.guard).toBeUndefined(); // ancora sbilanciato: la schivata non parte
  });
});
