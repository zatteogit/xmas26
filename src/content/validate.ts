/** Validazione semantica: riferimenti, grafo, budget. Gli schemi li verifica buildProject. */
import { CAMERA_TARGET, NODE_CONTENT, type Effect, type Project } from '../../schemas';
import { fileOf, type Issue } from './project';
import { nextNodeId, END } from '../engine/graph';

export function validateProject(p: Project): Issue[] {
  const issues: Issue[] = [];
  const err = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const warn = (file: string, message: string) => issues.push({ level: 'warning', file, message });
  if (!p.game) return [{ level: 'error', file: 'game.json', message: 'File mancante o non valido' }];

  /** `used`: l'asset compare davvero in scena, quindi lo stato «da sistemare» merita un avviso. */
  const asset = (file: string, id: string | undefined, what: string, used = true) => {
    if (!id) return;
    const a = p.manifest.assets[id];
    if (!a) err(file, `${what}: asset «${id}» non presente nel manifest`);
    else if (used && a.status === 'da-sistemare') warn(file, `${what}: asset «${id}» è ancora da sistemare`);
  };
  const has = (file: string, coll: keyof Project, id: string | undefined, what: string) => {
    if (id && !(p[coll] as Record<string, unknown>)[id]) err(file, `${what}: «${id}» non esiste in ${coll}`);
  };
  const effects = (file: string, list: Effect[]) => {
    for (const e of list) {
      if (e.type === 'addItem' || e.type === 'removeItem') has(file, 'items', e.item, 'Effetto');
      if (e.type === 'completeMission' && !p.game.missions.some((m) => m.id === e.mission)) err(file, `Effetto: missione «${e.mission}» non definita`);
    }
  };

  has('game.json', 'themes', p.game.theme, 'Tema');
  has('game.json', 'music', p.game.audio.title, 'Musica iniziale');
  has('game.json', 'layouts', p.game.titleLayout, 'Layout iniziale');
  for (const [type, id] of Object.entries(p.game.audio.scenes)) has('game.json', 'music', id, `Musica delle scene «${type}»`);
  for (const n of Object.values(p.nodes)) has(fileOf('nodes', n.id), 'music', n.music, 'Musica');
  for (const m of Object.values(p.music)) asset(fileOf('music', m.id), m.asset, 'File audio');
  const seen = new Set<string>();
  for (const id of p.game.sequence) {
    if (!p.nodes[id]) err('game.json', `Sequenza: scena «${id}» inesistente`);
    if (seen.has(id)) err('game.json', `Sequenza: scena «${id}» ripetuta`);
    seen.add(id);
  }
  for (const n of Object.values(p.nodes)) {
    const f = fileOf('nodes', n.id);
    if (!seen.has(n.id)) warn(f, 'Scena non inserita nella sequenza');
    has(f, 'layouts', n.layout, 'Layout');
    has(f, 'timelines', n.timeline, 'Timeline');
    const coll = NODE_CONTENT[n.type];
    if (coll) { if (!n.content) err(f, `Una scena «${n.type}» richiede un contenuto`); else has(f, coll, n.content, 'Contenuto'); }
    for (const [o, target] of Object.entries(n.outcomes)) if (target !== END && !p.nodes[target]) err(f, `Diramazione «${o}» → «${target}» inesistente`);
    if (n.type === 'cutscene' && !n.timeline) err(f, 'Una cutscene richiede una timeline');
    if (n.timeoutSec !== undefined && n.timeoutSec < n.targetDurationSec) warn(f, 'Timeout inferiore alla durata nominale');
    if (n.mission && !p.game.missions.some((m) => m.id === n.mission)) err(f, `Missione «${n.mission}» non definita`);
    if (n.timeline && p.timelines[n.timeline]) {
      const tl = p.timelines[n.timeline];
      const layout = n.layout ? p.layouts[n.layout] : undefined;
      for (const t of tl.tracks) for (const c of t.clips) {
        if (c.target && c.target !== CAMERA_TARGET && !layout?.elements.some((e) => e.id === c.target))
          err(fileOf('timelines', tl.id), `Clip «${c.id}»: elemento «${c.target}» assente nel layout «${n.layout}»`);
      }
    }
  }
  for (const l of Object.values(p.layouts)) {
    const f = fileOf('layouts', l.id); const ids = new Set<string>();
    for (const e of l.elements) { if (ids.has(e.id)) err(f, `Elemento «${e.id}» duplicato`); ids.add(e.id); if (e.kind === 'image') asset(f, e.assetId, `Elemento «${e.name}»`); }
  }
  for (const tl of Object.values(p.timelines)) {
    const f = fileOf('timelines', tl.id);
    for (const t of tl.tracks) for (const c of t.clips) {
      asset(f, c.assetId, `Clip «${c.id}»`); has(f, 'characters', c.speaker, `Clip «${c.id}»`);
      if (c.startMs + c.durationMs > tl.durationMs) warn(f, `Clip «${c.id}» supera la durata della timeline`);
      if ((c.type === 'show' || c.type === 'tween') && !c.target) err(f, `Clip «${c.id}» senza elemento`);
    }
  }
  for (const d of Object.values(p.dialogues)) for (const l of d.lines) {
    const f = fileOf('dialogues', d.id); has(f, 'characters', l.speaker, `Battuta «${l.id}»`);
    const ch = p.characters[l.speaker];
    if (ch && l.pose && !ch.poses[l.pose]) warn(f, `Battuta «${l.id}»: ${ch.name} non ha la posa «${l.pose}», verrà usata quella predefinita`);
  }
  for (const q of Object.values(p.quizzes)) {
    const f = fileOf('quizzes', q.id);
    if (q.options.filter((o) => o.correct).length !== 1) err(f, 'Serve esattamente una risposta corretta');
    effects(f, q.rewardEffects);
  }
  for (const z of Object.values(p.puzzles)) {
    const f = fileOf('puzzles', z.id); effects(f, z.rewardEffects);
    if (z.kind === 'match' && z.items.some((i) => !i.match)) err(f, 'In un puzzle «match» ogni elemento deve avere il suo abbinamento');
    if (z.kind === 'select' && !z.items.some((i) => i.correct)) err(f, 'In un puzzle «select» serve almeno un elemento da selezionare');
  }
  for (const c of Object.values(p.choices)) { const f = fileOf('choices', c.id); has(f, 'characters', c.speaker, 'Chi chiede'); for (const o of c.options) effects(f, o.effects); }
  for (const g of Object.values(p.galleries)) for (const e of g.entries) asset(fileOf('galleries', g.id), e.image, `Voce «${e.id}»`);
  for (const s of Object.values(p.shops)) { const f = fileOf('shops', s.id); has(f, 'characters', s.keeper, 'Negoziante'); for (const e of s.entries) has(f, 'items', e.item, 'Catalogo'); }
  for (const i of Object.values(p.items)) if (i.kind === 'ricambio' && !i.slot) err(fileOf('items', i.id), 'Ricambio senza posto sull’auto: scrivi dove si monta (Motore, Gomme…)');
  for (const i of Object.values(p.items)) asset(fileOf('items', i.id), i.icon, 'Icona');
  for (const r of Object.values(p.rewards)) { const f = fileOf('rewards', r.id); asset(f, r.image, 'Immagine'); effects(f, r.effects); }
  for (const c of Object.values(p.characters)) {
    const f = fileOf('characters', c.id); asset(f, c.avatar, 'Avatar', false);
    for (const [k, a] of Object.entries(c.poses)) asset(f, a, `Posa «${k}»`, false);
    if (!c.poses[c.defaultPose]) err(f, `Posa predefinita «${c.defaultPose}» inesistente`);
  }
  for (const r of Object.values(p.routes)) {
    const f = fileOf('routes', r.id); asset(f, r.vehicle, 'Veicolo'); asset(f, r.pickupAsset, 'Oggetto');
    if (!p.cities[r.city]) err(f, `Città «${r.city}» inesistente`);
  }
  for (const c of Object.values(p.cities)) { const f = fileOf('cities', c.id); asset(f, c.background, 'Mappa'); for (const l of c.landmarks) if (l.image) asset(f, l.image, `Grafica di «${l.label || l.id}»`); }

  // Grafo: ogni scena deve poter arrivare alla fine, per qualsiasi outcome.
  const start = p.game.sequence[0];
  if (start && p.nodes[start]) {
    const canEnd = new Map<string, boolean>();
    const visit = (id: string, stack: Set<string>): boolean => {
      if (id === END) return true;
      const n = p.nodes[id]; if (!n) return false;
      if (canEnd.has(id)) return canEnd.get(id)!;
      if (stack.has(id)) return false;
      stack.add(id);
      const targets = new Set([nextNodeId(p, id, n.fallback), ...Object.keys(n.outcomes).map((o) => nextNodeId(p, id, o))]);
      const ok = n.type === 'end' || [...targets].some((t) => visit(t, stack));
      stack.delete(id); canEnd.set(id, ok); return ok;
    };
    for (const id of Object.keys(p.nodes)) if (!visit(id, new Set())) err(fileOf('nodes', id), 'Da questa scena non si arriva alla fine (ciclo senza uscita)');

    // Budget: percorso nominale (outcome di fallback) e massimo (timeout).
    let nominal = 0, max = 0, cur = start; const guard = new Set<string>();
    while (cur !== END && p.nodes[cur] && !guard.has(cur)) {
      guard.add(cur); const n = p.nodes[cur];
      nominal += n.targetDurationSec; max += n.timeoutSec ?? n.targetDurationSec;
      cur = nextNodeId(p, cur, n.fallback);
    }
    if (nominal > p.game.budget.nominalSec) err('game.json', `Percorso nominale ${nominal}s oltre il budget di ${p.game.budget.nominalSec}s`);
    if (max > p.game.budget.maxSec) err('game.json', `Percorso massimo ${max}s oltre il limite di ${p.game.budget.maxSec}s`);
  }
  return issues;
}

export function pathDurations(p: Project) {
  let nominal = 0, max = 0, cur = p.game.sequence[0] ?? END; const guard = new Set<string>();
  while (cur !== END && p.nodes[cur] && !guard.has(cur)) {
    guard.add(cur); const n = p.nodes[cur];
    nominal += n.targetDurationSec; max += n.timeoutSec ?? n.targetDurationSec; cur = nextNodeId(p, cur, n.fallback);
  }
  return { nominal, max };
}
