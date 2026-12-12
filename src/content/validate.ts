/** Validazione semantica: riferimenti, grafo, budget. Gli schemi li verifica buildProject. */
import { nameProblems } from './links';
import { missingSlots, SLOTS, type TemplateKind } from './templates';
import { CAMERA_TARGET, NODE_CONTENT, type Effect, type Project } from '../../schemas';
import { fileOf, type Issue } from './project';
import { exitsOf, pathDurations, END } from '../engine/graph';
import { questionsOf, rosterOf } from '../engine/trial';
import { parsePost } from '../gameplay/trial/spraySim';
export { pathDurations };

export function validateProject(p: Project): Issue[] {
  const issues: Issue[] = [];
  const err = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const warn = (file: string, message: string) => issues.push({ level: 'warning', file, message });
  if (!p.game) return [{ level: 'error', file: 'game.json', message: 'File mancante o non valido' }];
  for (const n of nameProblems(p)) err(n.file, n.message);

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
  for (const kind of Object.keys(SLOTS) as TemplateKind[]) {
    has('game.json', 'layouts', p.game.trials.templates[kind], 'Modello della schermata');
    const missing = missingSlots(p, kind);
    if (missing.length) err(fileOf('layouts', p.game.trials.templates[kind]!), `Modello: mancano i posti ${missing.map((m) => '«' + m + '»').join(', ')} (ID degli elementi)`);
  }
  for (const [type, id] of Object.entries(p.game.audio.scenes)) has('game.json', 'music', id, `Musica delle scene «${type}»`);
  for (const station of p.game.audio.radio) has('game.json', 'music', station.music, `Musica di «${station.label}»`);
  for (const city of Object.values(p.cities)) {
    for (const cameo of city.street.cameos) has(fileOf('cities', city.id), 'characters', cameo.character, 'Avatar nel traffico');
  }
  for (const n of Object.values(p.nodes)) has(fileOf('nodes', n.id), 'music', n.music, 'Musica');
  for (const m of Object.values(p.music)) {
    const f = fileOf('music', m.id); asset(f, m.asset, 'File audio'); has(f, 'music', m.fallback, 'Musica di riserva');
    if (m.fallback === m.id) err(f, 'La musica di riserva non può essere sé stessa');
    if (m.localOnly && !m.fallback) warn(f, 'File «solo in sala» senza musica di riserva: nelle copie pubbliche qui ci sarà silenzio');
  }
  const seen = new Set<string>();
  for (const id of p.game.sequence) {
    if (!p.nodes[id]) err('game.json', `Sequenza: scena «${id}» inesistente`);
    if (seen.has(id)) err('game.json', `Sequenza: scena «${id}» ripetuta`);
    seen.add(id);
  }
  const reached = new Set(Object.values(p.nodes).flatMap((n) => [...Object.values(n.outcomes), n.next ?? '', n.orElse ?? '']));
  for (const n of Object.values(p.nodes)) {
    const f = fileOf('nodes', n.id);
    if (!seen.has(n.id) && !reached.has(n.id)) warn(f, 'Scena non inserita nella sequenza e non raggiunta da nessuna diramazione');
    if (!seen.has(n.id) && !n.next && n.type !== 'end') warn(f, 'Scena fuori sequenza senza «Poi vai a»: dopo questa il gioco finisce');
    has(f, 'nodes', n.next, 'Poi vai a'); has(f, 'nodes', n.orElse, 'Varco: altrimenti vai a');
    if (n.requires.length && !n.orElse) warn(f, 'Varco con requisiti ma senza scena di recupero: i requisiti non hanno effetto');
    if (n.orElse && !n.requires.length) warn(f, 'Scena di recupero indicata ma nessun requisito: il varco è sempre aperto');
    if (n.orElse === n.id) err(f, 'La scena di recupero del varco non può essere la scena stessa');
    for (const c of [...n.requires, ...n.skipIf]) if (c.type === 'missionDone' && !p.game.missions.some((m) => m.id === c.mission)) err(f, `Condizione: missione «${c.mission}» non definita`);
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
    const pc = p.characters[p.game.player ?? ''];
    for (const o of l.options) if (pc && o.pose && !pc.poses[o.pose]) warn(f, `Battuta «${l.id}», scelta «${o.id}»: ${pc.name} non ha la posa «${o.pose}», verrà usata quella predefinita`);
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
  for (const t of Object.values(p.trials)) {
    const f = fileOf('trials', t.id); effects(f, t.rewardEffects); effects(f, t.consolationEffects);
    has(f, 'characters', t.challenger, 'Chi sfida'); has(f, 'characters', t.player, 'Chi viene sfidato');
    const ch = t.challenger ? p.characters[t.challenger] : undefined;
    if (ch && t.challengerPose && !ch.poses[t.challengerPose]) warn(f, `${ch.name} non ha la posa «${t.challengerPose}», verrà usata quella predefinita`);
    has(f, 'trials', t.questionsFrom, 'Domande prese da');
    if (t.questionsFrom === t.id) err(f, 'Una prova non può prendere le domande da sé stessa');
    for (const r of t.roster) {
      has(f, 'characters', r.character, `Sfidante «${r.id}»`); has(f, 'trials', r.from, `Sfidante «${r.id}»: domande`);
      const rc = p.characters[r.character]; if (rc && r.pose && !rc.poses[r.pose]) warn(f, `Sfidante «${r.id}»: ${rc.name} non ha la posa «${r.pose}», verrà usata quella predefinita`);
    }
    if (t.rosterGroup && !p.game.missions.some((m) => m.id === t.rosterGroup)) err(f, `Gruppo degli sfidanti «${t.rosterGroup}» non definito tra le missioni`);
    if (t.rosterGroup && rosterOf(p, t).length < 2) warn(f, 'Sfidanti a scelta: nel gruppo c’è meno di due persone, non c’è niente da scegliere');
    if (t.kind === 'spray') {
      const posts = t.spray.posts.map((x) => ({ x, errors: parsePost(x.text).filter((w) => w.fix).length }));
      if (!posts.some((x) => x.errors > 0)) err(f, 'La bomboletta ha bisogno di almeno un post con una parola da correggere: [sbagliata|giusta]');
      for (const x of posts) if (!x.errors) warn(f, `Post «${x.x.id}»: nessuna parola da correggere, non verrà usato`);
      const most = Math.max(0, ...posts.map((x) => x.errors));
      if (most * t.spray.holdMs / 1000 > t.spray.paint) err(f, 'La vernice non basta per coprire tutti gli errori di un post: la prova non si può superare');
      if (most * t.spray.holdMs / 1000 > t.spray.durationSec) err(f, 'Il tempo non basta per coprire tutti gli errori di un post: la prova non si può superare');
      asset(f, t.spray.background, 'Fondale'); asset(f, t.spray.can, 'Bomboletta');
    }
    if (t.kind === 'domande') {
      const questions = questionsOf(p, t);
      if (!questions.length) err(f, 'Una prova a domande ha bisogno di almeno una domanda (sue o prese da un’altra prova)');
      if (questions.length < t.ask) warn(f, `Chiede ${t.ask} domande ma ne ha ${questions.length}: le farà tutte`);
      if (t.passAt > Math.min(t.ask, questions.length)) err(f, 'Le risposte giuste richieste sono più delle domande fatte: la prova non si può superare');
      const ids = new Set<string>();
      for (const q of t.questions) {
        if (ids.has(q.id)) err(f, `Domanda «${q.id}» duplicata`); ids.add(q.id);
        if (q.options.filter((o) => o.correct).length !== 1) err(f, `Domanda «${q.id}»: serve esattamente una risposta corretta`);
        if (t.topic === 'bilancio' && !q.source) warn(f, `Domanda «${q.id}»: manca la fonte del dato`);
      }
    }
    if (t.kind === 'gran-premio') {
      const r = t.race;
      if (!r) err(f, 'Un gran premio ha bisogno del circuito: aggiungi la sezione «race»');
      else {
        if (r.track.length < 4) err(f, 'Il circuito ha bisogno di almeno 4 punti');
        if (!r.rivals.length) warn(f, 'Nessun avversario in pista: così il primo posto è regalato');
        for (const v of r.rivals) has(f, 'characters', v.character, `Avversario «${v.name || v.id}»`);
        for (const c of r.challenges) {
          if (c.lap > r.laps) err(f, `Prova «${c.id}»: è al giro ${c.lap} ma i giri sono ${r.laps}`);
          if (c.kind === 'domanda' && (!c.question || c.question.options.filter((o) => o.correct).length !== 1)) err(f, `Prova «${c.id}»: la domanda deve avere esattamente una risposta corretta`);
        }
      }
    }
  }
  for (const c of Object.values(p.choices)) { const f = fileOf('choices', c.id); has(f, 'characters', c.speaker, 'Chi chiede'); for (const o of c.options) effects(f, o.effects); }
  for (const g of Object.values(p.galleries)) for (const e of g.entries) asset(fileOf('galleries', g.id), e.image, `Voce «${e.id}»`);
  for (const s of Object.values(p.shops)) { const f = fileOf('shops', s.id); has(f, 'characters', s.keeper, 'Negoziante'); for (const e of s.entries) has(f, 'items', e.item, 'Catalogo');
    has(f, 'characters', s.model, 'Chi prova i vestiti');
    for (const r of s.required) if (!s.entries.some((e) => e.item === r)) err(f, `«${r}» è obbligatorio ma non è in catalogo: da qui non si uscirebbe più`);
  }
  for (const i of Object.values(p.items)) if (i.kind === 'vestito') {
    const f = fileOf('items', i.id);
    if (!i.slot) err(f, 'Vestito senza posto: scrivi dove si indossa (Outfit, Testa…)');
    if (!i.look && !i.overlay) err(f, 'Vestito senza grafica: serve la figura intera («look») o il capo da sovrapporre («overlay»)');
    asset(f, i.look, 'Figura vestita'); asset(f, i.overlay, 'Capo sovrapposto');
  }
  for (const i of Object.values(p.items)) if (i.kind === 'ricambio' && !i.slot) err(fileOf('items', i.id), 'Ricambio senza posto sull’auto: scrivi dove si monta (Motore, Gomme…)');
  for (const i of Object.values(p.items)) asset(fileOf('items', i.id), i.icon, 'Icona');
  for (const r of Object.values(p.rewards)) { const f = fileOf('rewards', r.id); asset(f, r.image, 'Immagine'); effects(f, r.effects); }
  for (const c of Object.values(p.characters)) {
    const f = fileOf('characters', c.id); asset(f, c.avatar, 'Avatar', false);
    if (c.group && !p.game.missions.some((m) => m.id === c.group)) err(f, `Gruppo «${c.group}» non definito tra le missioni`);
    for (const [k, a] of Object.entries(c.poses)) asset(f, a, `Posa «${k}»`, false);
    if (!c.poses[c.defaultPose]) err(f, `Posa predefinita «${c.defaultPose}» inesistente`);
  }
  for (const r of Object.values(p.routes)) {
    const f = fileOf('routes', r.id); asset(f, r.vehicle, 'Veicolo'); asset(f, r.pickupAsset, 'Oggetto');
    if (!p.cities[r.city]) err(f, `Città «${r.city}» inesistente`);
    for (const q of r.quests) {
      has(f, 'characters', q.character, `Sfida «${q.id}»`);
      const users = Object.values(p.nodes).filter((n) => n.type === 'drive' && n.content === r.id);
      if (users.some((n) => !n.outcomes[q.outcome])) warn(f, `Sfida «${q.id}»: una scena di guida che usa questo percorso non ha la diramazione «${q.outcome}»`);
    }
  }
  for (const c of Object.values(p.cities)) { const f = fileOf('cities', c.id); asset(f, c.background, 'Mappa'); for (const l of c.landmarks) if (l.image) asset(f, l.image, `Grafica di «${l.label || l.id}»`);
    for (const [k, v] of Object.entries({ ...c.sounds, ...c.textures })) if (typeof v === 'string') asset(f, v, `Guida · ${k}`, false);
  }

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
      const targets = exitsOf(p, id);
      const ok = n.type === 'end' || targets.some((t) => visit(t, stack));
      stack.delete(id); canEnd.set(id, ok); return ok;
    };
    for (const id of Object.keys(p.nodes)) if (!visit(id, new Set())) err(fileOf('nodes', id), 'Da questa scena non si arriva alla fine (ciclo senza uscita)');

    // Budget: percorso nominale (outcome di fallback) e massimo (ogni timeout). Le deviazioni facoltative non contano:
    // il gioco le offre solo quando c'è ancora tempo (vedi detourFits).
    const { nominal, max } = pathDurations(p);
    if (nominal > p.game.budget.nominalSec) err('game.json', `Percorso nominale ${nominal}s oltre il budget di ${p.game.budget.nominalSec}s`);
    if (max > p.game.budget.maxSec) err('game.json', `Percorso massimo ${max}s oltre il limite di ${p.game.budget.maxSec}s`);
  }
  return issues;
}

