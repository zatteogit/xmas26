import { describe, expect, it } from 'vitest';
import { buildProject } from '../../src/content/project';
import { validateProject } from '../../src/content/validate';
import { musicOf } from '../../src/engine/radio';
import { questionsOf, rosterOf, withOpponent } from '../../src/engine/trial';
import { parsePost, pickPosts, spraySim } from '../../src/gameplay/trial/spraySim';
import { blocksOf, moveBlock } from '../../src/editor/scaletta';
import { readContent } from '../helpers';

const { project } = buildProject(readContent());
const errors = (p: typeof project) => validateProject(p).filter((i) => i.level === 'error').map((i) => i.message).join('\n');

describe('scaletta', () => {
  it('apertura, quattro tappe da 75 secondi nell’ordine delle missioni, finale col tributo', () => {
    const blocks = blocksOf(project);
    expect(blocks.map((b) => b.mission ?? b.key)).toEqual(['@apertura', ...project.game.missions.map((m) => m.id), '@finale']);
    expect(blocks.map((b) => b.sec)).toEqual([67, 75, 75, 75, 75, 180]);
    expect(project.game.missions.map((m) => m.id)).toEqual(['analytics', 'copy', 'design', 'social']);
  });
  it('spostare una tappa sposta tutte le sue scene e l’ordine delle missioni, senza rompere nulla', () => {
    const moved = moveBlock(project, 1, 1); // Analisi dopo Copy
    expect(blocksOf(moved).map((b) => b.mission ?? b.key)).toEqual(['@apertura', 'copy', 'analytics', 'design', 'social', '@finale']);
    expect(moved.game.missions.map((m) => m.id)).toEqual(['copy', 'analytics', 'design', 'social']);
    expect([...moved.game.sequence].sort()).toEqual([...project.game.sequence].sort());
    expect(errors(moved)).toBe('');
    expect(moveBlock(moved, 2, -1).game.sequence).toEqual(project.game.sequence); // e ritorno
    expect(moveBlock(project, 0, -1)).toBe(project); // oltre il bordo non succede niente
  });
});

describe('sfidanti a scelta', () => {
  it('si sceglie tra quelli elencati e il resto del gruppo; chi gioca non sfida sé stesso', () => {
    const t = project.trials.bilancio, roster = rosterOf(project, t);
    expect(roster.map((r) => r.character)).toEqual(['gianni', 'riccardo', 'serena']);
    for (const r of roster) expect(project.characters[r.character].group).toBe('analytics');
    expect(rosterOf({ ...project, characters: { ...project.characters, luigi: { ...project.characters.luigi, group: 'analytics' } } }, t).map((r) => r.character)).not.toContain('luigi');
  });
  it('lo sfidante scelto porta la sua battuta e, se indicato, le sue domande', () => {
    const t = project.trials['sfida-social'], roster = rosterOf(project, t);
    expect(questionsOf(project, t)).toBe(project.trials.lavoro.questions); // le domande arrivano dall’elenco «lavoro»
    const fabio = withOpponent(project, t, roster.find((r) => r.character === 'fabio'));
    expect(fabio.challenger).toBe('fabio'); expect(fabio.questions).toBe(project.trials.lavoro.questions);
    for (const r of roster) expect(project.characters[r.character].group).toBe('social');
    // Uno sfidante può portare le domande di un'altra prova (qui: quelle di fisica).
    const guest = withOpponent(project, t, { id: 'ospite', character: 'gianluca', intro: 'Vediamo.', from: 'fisica' } as (typeof roster)[number]);
    expect(guest.challenger).toBe('gianluca'); expect(guest.questions).toBe(project.trials.fisica.questions); expect(guest.topic).toBe('fisica');
  });
  it('la validazione ferma gruppi inesistenti e prove senza domande', () => {
    expect(errors({ ...project, trials: { ...project.trials, bilancio: { ...project.trials.bilancio, rosterGroup: 'boh' } } })).toMatch(/Gruppo degli sfidanti/);
    expect(errors({ ...project, trials: { ...project.trials, 'sfida-social': { ...project.trials['sfida-social'], questionsFrom: undefined } } })).toMatch(/almeno una domanda/);
  });
});

describe('bomboletta spray', () => {
  const cfg = project.trials['spray-metro'].spray;
  const play = (m: ReturnType<typeof spraySim>, act: (m: ReturnType<typeof spraySim>) => { move: -1 | 0 | 1; spray: boolean }) => {
    for (let n = 0; n < 4000 && !m.s.over; n++) { const a = act(m); if (a.move) m.move(a.move); m.step(16, a.spray); }
    return m.s;
  };
  it('legge le parole da correggere e lascia attaccata la punteggiatura', () => {
    expect(parsePost('Buon [Nattale|Natale] a «[tuti|tutti]»! Ciao')).toEqual([{ text: 'Buon' }, { text: 'Nattale', fix: 'Natale' }, { text: 'a' }, { text: '«tuti»!', fix: '«tutti»!' }, { text: 'Ciao' }]);
    expect(parsePost('[l’hanno|l’anno] prossimo')[0]).toEqual({ text: 'l’hanno', fix: 'l’anno' });
  });
  it('ogni post della scaletta ha errori da correggere e si può finire con la vernice e il tempo dati', () => {
    for (const p of cfg.posts) { const n = parsePost(p.text).filter((w) => w.fix).length; expect(n, p.id).toBeGreaterThan(0); expect(n * cfg.holdMs / 1000, p.id).toBeLessThan(Math.min(cfg.paint, cfg.durationSec)); }
    expect(pickPosts(cfg, 1)).toHaveLength(cfg.ask); expect(pickPosts(cfg, 1)[0].id).not.toBe(pickPosts(cfg, 2)[0].id);
  });
  it('in Autoplay corregge tutto e vince, con qualsiasi post', () => {
    for (const seed of [0, 1, 2]) { const m = spraySim(cfg, seed); const s = play(m, (x) => x.bot()); expect(s.won, String(seed)).toBe(true); expect(s.fixed).toBe(m.total); expect(s.wasted).toBe(0); expect(s.t).toBeLessThan(cfg.durationSec * 1000); }
  });
  it('a mani ferme finisce lo stesso allo scadere, senza vittoria: non blocca', () => {
    const s = play(spraySim(cfg, 1), () => ({ move: 0, spray: false }));
    expect(s.over).toBe(true); expect(s.won).toBe(false); expect(s.t).toBeGreaterThanOrEqual(cfg.durationSec * 1000);
  });
  it('coprire una parola giusta fa perdere tempo e vernice; spruzzare tutto finisce la bomboletta', () => {
    const m = spraySim(cfg, 1); const t0 = m.s.t;
    for (let n = 0; n < 200 && !m.s.wasted; n++) m.step(16, true); // la prima parola del post è giusta
    expect(m.s.wasted).toBe(1); expect(m.s.fixed).toBe(0); expect(m.s.t - t0).toBeGreaterThan(cfg.wastePenaltySec * 1000); expect(m.s.paint).toBeLessThan(cfg.paint);
    const all = play(spraySim({ ...cfg, paint: 1 }, 1), (x) => ({ move: x.s.state[x.s.cursor] === 'da-fare' ? 0 : 1, spray: true }));
    expect(all.over).toBe(true); expect(all.won).toBe(false); expect(all.paint).toBe(0);
  });
  it('la validazione ferma una prova che non si può superare', () => {
    const t = project.trials['spray-metro'];
    expect(errors({ ...project, trials: { ...project.trials, [t.id]: { ...t, spray: { ...cfg, paint: 0.5 } } } })).toMatch(/vernice non basta/);
    expect(errors({ ...project, trials: { ...project.trials, [t.id]: { ...t, spray: { ...cfg, posts: [{ id: 'a', author: '', text: 'Tutto giusto' }] } } } })).toMatch(/almeno un post/);
  });
});

describe('musica di riserva', () => {
  it('nelle copie pubbliche i file «solo in sala» lasciano il posto alla riserva; in sala suona il file', () => {
    const only = Object.values(project.music).filter((m) => m.localOnly);
    expect(only.length).toBeGreaterThan(0);
    for (const m of only) {
      expect(musicOf(project, m.id, false)?.id).toBe(m.id);
      const pub = musicOf(project, m.id, true)!;
      expect(pub.id).toBe(m.fallback); expect(pub.localOnly).toBe(false);
    }
    // ogni musica che il gioco può chiedere ha qualcosa da suonare anche in una copia pubblica
    for (const id of [...Object.values(project.game.audio.scenes), ...project.game.audio.radio.map((r) => r.music)]) expect(musicOf(project, id, true), id).toBeDefined();
  });
  it('se il file manca dal manifest suona la riserva, o la base a passi della stessa musica', () => {
    const m = Object.values(project.music).find((x) => x.localOnly)!;
    const without = { ...project, manifest: { ...project.manifest, assets: Object.fromEntries(Object.entries(project.manifest.assets).filter(([k]) => k !== m.asset)) } };
    expect(musicOf(without, m.id, false)?.id).toBe(m.fallback);
    const alone = { ...without, music: { ...without.music, [m.id]: { ...m, fallback: undefined } } };
    expect(musicOf(alone, m.id, false)).toMatchObject({ id: m.id, asset: undefined });
  });
});
