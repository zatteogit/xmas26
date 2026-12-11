/**
 * Contratti dei contenuti. Unica sorgente per runtime, Studio, validazione e form.
 * Regola: ogni campo editabile da un designer sta qui, con titolo e widget.
 * I metadati (.meta) guidano i form generati: title, widget, ref (collezione).
 */
import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const Id = z.string().regex(/^[a-z0-9][a-z0-9._-]*$/, 'ID: minuscole, cifre, punto, trattino').meta({ title: 'ID', readOnly: true });
const title = (t: string) => ({ title: t });
const ref = (collection: string, t: string) => z.string().meta({ title: t, ref: collection });
const asset = (t: string) => z.string().meta({ title: t, widget: 'asset' });
const longText = (t: string) => z.string().meta({ title: t, widget: 'textarea' });
const color = (t: string) => z.string().meta({ title: t, widget: 'color' });

const Pt = z.object({ x: z.number(), y: z.number() });

/* ---------- Effetti e condizioni: whitelist, nessun codice nei contenuti ---------- */
export const Effect = z.discriminatedUnion('type', [
  z.object({ type: z.literal('addCredits'), amount: z.number().int().meta(title('Crediti')) }),
  z.object({ type: z.literal('addXp'), amount: z.number().int().meta(title('XP')) }),
  z.object({ type: z.literal('addItem'), item: ref('items', 'Oggetto') }),
  z.object({ type: z.literal('removeItem'), item: ref('items', 'Oggetto') }),
  z.object({ type: z.literal('setFlag'), flag: z.string().meta(title('Flag')), value: z.boolean().default(true).meta(title('Valore')) }),
  z.object({ type: z.literal('completeMission'), mission: z.string().meta(title('Missione')) }),
  z.object({ type: z.literal('installPart'), slot: z.string().meta(title('Posto sull’auto')), item: ref('items', 'Ricambio') }),
  z.object({ type: z.literal('wear'), slot: z.string().meta(title('Dove si indossa (Outfit, Testa…)')), item: ref('items', 'Capo') }),
  z.object({ type: z.literal('unwear'), slot: z.string().meta(title('Da dove toglierlo')), item: ref('items', 'Capo da togliere') }),
]);
export type Effect = z.infer<typeof Effect>;

export const Condition = z.discriminatedUnion('type', [
  z.object({ type: z.literal('flag'), flag: z.string(), value: z.boolean().default(true) }),
  z.object({ type: z.literal('hasItem'), item: ref('items', 'Oggetto') }),
  z.object({ type: z.literal('creditsGte'), amount: z.number().int() }),
  z.object({ type: z.literal('missionDone'), mission: z.string() }),
  z.object({ type: z.literal('xpGte'), amount: z.number().int() }),
  z.object({ type: z.literal('carScoreGte'), amount: z.number().int() }),
  z.object({ type: z.literal('partInstalled'), item: ref('items', 'Ricambio') }),
  z.object({ type: z.literal('wearing'), item: ref('items', 'Capo') }),
]);
export type Condition = z.infer<typeof Condition>;

/** Prestazioni dell'auto che i ricambi possono cambiare. La somma di tutte è il punteggio dell'auto. */
export const CAR_STATS = ['topSpeed', 'acceleration', 'steering', 'grip', 'suspension', 'style'] as const;
export type CarStat = (typeof CAR_STATS)[number];
const CAR_STAT_TITLES: Record<CarStat, string> = { topSpeed: 'Velocità', acceleration: 'Ripresa', steering: 'Sterzo', grip: 'Tenuta', suspension: 'Sospensioni', style: 'Stile' };

/* ---------- Grafo: nodi ---------- */
export const NODE_TYPES = ['cutscene', 'radio', 'drive', 'dialogue', 'quiz', 'puzzle', 'choice', 'shop', 'reward', 'gallery', 'trial', 'end'] as const;
export type NodeType = (typeof NODE_TYPES)[number];
/** Collezione a cui punta `content` per ciascun tipo di nodo. */
export const NODE_CONTENT: Partial<Record<NodeType, CollectionName>> = {
  drive: 'routes', dialogue: 'dialogues', quiz: 'quizzes', puzzle: 'puzzles', choice: 'choices', shop: 'shops', reward: 'rewards', gallery: 'galleries', trial: 'trials',
};

export const Node = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  type: z.enum(NODE_TYPES).meta(title('Tipo')),
  mission: z.string().optional().meta(title('Missione')),
  layout: ref('layouts', 'Layout').optional(),
  timeline: ref('timelines', 'Timeline').optional(),
  content: z.string().optional().meta(title('Contenuto')),
  targetDurationSec: z.number().min(0).meta(title('Durata nominale (s)')),
  timeoutSec: z.number().min(0).optional().meta(title('Timeout (s)')),
  skippable: z.boolean().default(true).meta(title('Saltabile')),
  fallback: z.string().default('default').meta(title('Outcome di fallback')),
  outcomes: z.record(z.string(), z.string()).default({}).meta(title('Diramazioni (outcome → scena)')),
  next: ref('nodes', 'Poi vai a (per le scene fuori sequenza, come le sfide di strada)').optional(),
  skipIf: z.array(Condition).default([]).meta(title('Salta se')),
  music: ref('music', 'Musica (vuoto = quella prevista per il tipo di scena)').optional(),
});
export type Node = z.infer<typeof Node>;

/* ---------- Layout ---------- */
export const MARKS = ['dialogo-sinistra', 'dialogo-destra'] as const;
export const Element = z.object({
  id: Id,
  name: z.string().meta(title('Nome')),
  kind: z.enum(['image', 'text', 'rect']).meta(title('Tipo')),
  assetId: asset('Asset').optional(),
  text: longText('Testo').optional(),
  x: z.number().meta(title('X')),
  y: z.number().meta(title('Y')),
  width: z.number().min(1).meta(title('Larghezza')),
  height: z.number().min(1).meta(title('Altezza')),
  rotation: z.number().default(0).meta(title('Rotazione °')),
  opacity: z.number().min(0).max(1).default(1).meta({ title: 'Opacità', step: 0.05 }),
  blur: z.number().min(0).max(60).default(0).meta({ title: 'Sfocatura (px): profondità di campo', step: 0.5 }),
  flipX: z.boolean().default(false).meta(title('Specchia')),
  anchorX: z.number().min(0).max(1).default(0.5).meta({ title: 'Anchor X', step: 0.05 }),
  anchorY: z.number().min(0).max(1).default(0.5).meta({ title: 'Anchor Y', step: 0.05 }),
  visible: z.boolean().default(true).meta(title('Visibile')),
  locked: z.boolean().default(false).meta(title('Bloccato')),
  role: z.enum(MARKS).optional().meta(title('Posto nel dialogo: chi parla da quel lato si mette qui, con i piedi e l’altezza di questa figura (in gioco la figura segnaposto non si vede)')),
  color: color('Colore (token o #hex)').optional(),
  fontSize: z.number().optional().meta(title('Corpo testo')),
  fontToken: z.string().optional().meta(title('Font (display = titoli · heading = intestazioni · body = testo)')),
  align: z.enum(['left', 'center', 'right']).optional().meta(title('Allineamento')),
  radius: z.number().optional().meta(title('Raggio')),
});
export type Element = z.infer<typeof Element>;

export const Layout = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  background: color('Sfondo (token o #hex)').default('token:bg'),
  elements: z.array(Element).default([]),
});
export type Layout = z.infer<typeof Layout>;

/* ---------- Timeline ---------- */
export const TRACK_KINDS = ['fondali', 'personaggi', 'oggetti', 'camera', 'dialoghi', 'musica', 'voci', 'sfx', 'effetti', 'trigger'] as const;
export const EASES = ['linear', 'in', 'out', 'inOut', 'back'] as const;
export const CAMERA_TARGET = '@camera';

const Props = z.object({
  x: z.number().optional(), y: z.number().optional(), scale: z.number().optional(),
  opacity: z.number().optional(), rotation: z.number().optional(), blur: z.number().optional(),
});
export type Props = z.infer<typeof Props>;

export const Clip = z.object({
  id: Id,
  type: z.enum(['show', 'tween', 'caption', 'audio']).meta(title('Tipo')),
  target: z.string().optional().meta({ title: 'Elemento', widget: 'element' }),
  startMs: z.number().min(0).meta(title('Inizio (ms)')),
  durationMs: z.number().min(1).meta(title('Durata (ms)')),
  assetId: asset('Asset (cambio posa / audio)').optional(),
  speaker: ref('characters', 'Chi parla').optional(),
  text: longText('Testo').optional(),
  from: Props.optional().meta(title('Da')),
  to: Props.optional().meta(title('A')),
  ease: z.enum(EASES).default('inOut').meta(title('Curva')),
  fadeInMs: z.number().min(0).default(0).meta(title('Fade in (ms)')),
  fadeOutMs: z.number().min(0).default(0).meta(title('Fade out (ms)')),
  volume: z.number().min(0).max(1).default(1).meta({ title: 'Volume', step: 0.05 }),
});
export type Clip = z.infer<typeof Clip>;

export const Track = z.object({
  id: Id,
  name: z.string(),
  kind: z.enum(TRACK_KINDS),
  volume: z.number().min(0).max(1).default(1),
  muted: z.boolean().default(false),
  clips: z.array(Clip).default([]),
});
export type Track = z.infer<typeof Track>;

export const Timeline = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  durationMs: z.number().min(1).meta(title('Durata (ms)')),
  tracks: z.array(Track).default([]),
});
export type Timeline = z.infer<typeof Timeline>;

/* ---------- Contenuti ---------- */
/** Regia dei dialoghi, come nelle graphic novel e nei giochi di ruolo: ogni battuta può avere il suo piano. */
export const SHOTS = ['campo-lungo', 'a-due', 'primo-piano', 'dettaglio', 'confronto'] as const;
export const ENTERS = ['scatto', 'dissolvenza', 'salto', 'scossa', 'zoom', 'taglio'] as const;
export const FXS = ['nessuno', 'linee', 'velocita', 'shock', 'cupo', 'brillio'] as const;
export const EMOTES = ['nessuna', 'sorpresa', 'dubbio', 'silenzio', 'rabbia', 'sudore', 'idea', 'musica'] as const;
export const TONES = ['normale', 'urlo', 'sussurro', 'pensiero'] as const;

export const DialogueOption = z.object({
  id: Id,
  text: z.string().meta(title('Scelta')),
  reply: z.string().default('').meta(title('Risposta di chi ha chiesto (facoltativa)')),
  replyPose: z.string().optional().meta({ title: 'Posa nella risposta', widget: 'pose' }),
  goto: z.string().optional().meta(title('Poi salta alla battuta (ID; vuoto = la successiva)')),
  effects: z.array(Effect).default([]).meta(title('Effetti')),
});
export const DialogueLine = z.object({
  id: Id,
  speaker: ref('characters', 'Chi parla'),
  pose: z.string().optional().meta({ title: 'Posa', widget: 'pose' }),
  side: z.enum(['left', 'right']).default('left').meta(title('Lato')),
  text: longText('Battuta (*enfasi*, _sottovoce_, ~tremolante~)'),
  durationMs: z.number().min(200).default(3500).meta(title('Durata in Autoplay (ms)')),
  shot: z.enum(SHOTS).optional().meta(title('Piano (vuoto = quello del gioco): campo lungo, a due, primo piano, dettaglio sul viso, confronto')),
  enter: z.enum(ENTERS).optional().meta(title('Cambio di posa (vuoto = quello del gioco)')),
  fx: z.enum(FXS).default('nessuno').meta(title('Effetto di fondo: linee di tensione, velocità, shock, cupo, brillio')),
  emote: z.enum(EMOTES).default('nessuna').meta(title('Simbolo sopra la testa')),
  tone: z.enum(TONES).default('normale').meta(title('Tono del riquadro')),
  options: z.array(DialogueOption).default([]).meta(title('Scelte del giocatore (vuoto = battuta normale)')),
  next: z.string().optional().meta(title('Poi salta alla battuta (ID; vuoto = la successiva)')),
});
export type DialogueLine = z.infer<typeof DialogueLine>;
export const Dialogue = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  lines: z.array(DialogueLine).default([]).meta(title('Battute')),
});
export type Dialogue = z.infer<typeof Dialogue>;

/** Argomenti delle prove: servono a ritrovarle tutte insieme nello Studio, scheda «Prove». */
export const TOPICS = ['lavoro', 'fisica', 'bilancio', 'sport', 'altro'] as const;
export type Topic = (typeof TOPICS)[number];
const TOPIC_TITLES: Record<Topic, string> = { lavoro: 'Il nostro lavoro', fisica: 'Fisica', bilancio: 'Bilancio di Poste', sport: 'Prova fisica', altro: 'Altro' };
const topic = (d: Topic) => z.enum(TOPICS).default(d).meta(title('Argomento'));

export const Quiz = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  topic: topic('lavoro'),
  question: longText('Domanda'),
  options: z.array(z.object({
    id: Id,
    text: z.string().meta(title('Risposta')),
    correct: z.boolean().default(false).meta(title('Corretta')),
    feedback: z.string().default('').meta(title('Feedback')),
  })).min(2).meta(title('Risposte')),
  rewardEffects: z.array(Effect).default([]).meta(title('Premio se corretta')),
});
export type Quiz = z.infer<typeof Quiz>;

/* ---------- Prove: giri di domande e sfide fisiche ---------- */
export const Question = z.object({
  id: Id,
  text: longText('Domanda'),
  options: z.array(z.object({
    id: Id,
    text: z.string().meta(title('Risposta')),
    correct: z.boolean().default(false).meta(title('Corretta')),
  })).min(2).max(4).meta(title('Risposte (da 2 a 4: una sola corretta)')),
  explain: longText('Spiegazione mostrata dopo la risposta').default(''),
  source: z.string().default('').meta(title('Fonte (non si vede in gioco: serve a chi verifica)')),
});
export type Question = z.infer<typeof Question>;

export const BOX_MOVES = ['sinistro', 'destro', 'montante'] as const;
export type BoxMove = (typeof BOX_MOVES)[number];

export const Trial = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  topic: topic('altro'),
  kind: z.enum(['domande', 'bici', 'pugilato', 'bici-pugilato', 'gran-premio']).default('domande').meta(title('Tipo (domande · bici · pugilato · prima bici poi pugilato · gran premio in auto)')),
  live: z.boolean().default(true).meta(title('Sfida dal vivo: qualcuno in sala può prendere il posto dell’avversario (secondo joypad o tastiera). Vale per domande, bici e gran premio')),
  challenger: ref('characters', 'Chi sfida').optional(),
  challengerPose: z.string().optional().meta(title('Posa di chi sfida')),
  player: ref('characters', 'Chi viene sfidato').optional(),
  intro: longText('Battuta di sfida').default(''),
  questions: z.array(Question).default([]).meta(title('Domande (solo per il tipo «domande»)')),
  ask: z.number().int().min(1).default(3).meta(title('Quante domande fare per partita')),
  shuffle: z.boolean().default(false).meta(title('Pesca a caso tra le domande (altrimenti in ordine)')),
  secondsPerQuestion: z.number().min(3).default(8).meta(title('Secondi per rispondere')),
  passAt: z.number().int().min(0).default(2).meta(title('Risposte giuste per superare la prova')),
  bike: z.object({
    distance: z.number().min(50).default(400).meta(title('Lunghezza della gara (m)')),
    durationSec: z.number().min(5).default(16).meta(title('Tempo massimo (s): allo scadere vince chi è davanti')),
    rivalSpeed: z.number().min(1).default(22).meta(title('Velocità dell’avversario (m/s)')),
    surges: z.array(z.object({ at: z.number().min(0).max(1).meta({ title: 'Quando (0–1 della gara)', step: 0.05 }), boost: z.number().default(1.3).meta({ title: 'Moltiplicatore', step: 0.05 }), line: z.string().default('').meta(title('Battuta')) })).default([]).meta(title('Scatti dell’avversario')),
    cadence: z.number().min(1).default(4).meta({ title: 'Pedalate al secondo ideali', step: 0.5 }),
    hills: z.array(z.object({ from: z.number().min(0).max(1).meta({ title: 'Da (0–1)', step: 0.05 }), to: z.number().min(0).max(1).meta({ title: 'A (0–1)', step: 0.05 }) })).default([]).meta(title('Salite (si va più piano: conviene la scia)')),
    background: asset('Fondale (facoltativo)').optional(),
    playerSprite: asset('Chi gioca in bici, di profilo verso destra (facoltativo)').optional(),
    rivalSprite: asset('Avversario in bici, di profilo verso destra (facoltativo)').optional(),
  }).prefault({}).meta(title('Gara in bici')),
  boxing: z.object({
    durationSec: z.number().min(5).default(18).meta(title('Durata della ripresa (s)')),
    rivalEnergy: z.number().int().min(1).default(8).meta(title('Colpi per mandare giù l’avversario')),
    hearts: z.number().int().min(1).default(3).meta(title('Cuori di chi gioca')),
    windupMs: z.number().min(200).default(750).meta(title('Preavviso prima di ogni colpo (ms)')),
    openMs: z.number().min(200).default(1100).meta(title('Finestra per il contrattacco dopo una schivata (ms)')),
    restMs: z.number().min(0).default(500).meta(title('Pausa tra un colpo e l’altro (ms)')),
    pattern: z.array(z.enum(BOX_MOVES)).min(1).default(['sinistro', 'destro', 'sinistro', 'montante']).meta(title('Sequenza dei colpi (si ripete)')),
    taunts: z.array(z.string()).default([]).meta(title('Battute dell’avversario')),
    background: asset('Fondale (facoltativo)').optional(),
    sprites: z.object({
      guardia: asset('In guardia').optional(), sinistro: asset('Carica il sinistro').optional(), destro: asset('Carica il destro').optional(), montante: asset('Carica il montante').optional(),
      colpo: asset('Colpo sferrato').optional(), scoperto: asset('Scoperto dopo la schivata').optional(), colpito: asset('Colpito').optional(), tappeto: asset('Al tappeto').optional(),
    }).prefault({}).meta(title('Figure dell’avversario (facoltative: senza, si usa la posa del personaggio)')),
    gloves: asset('Guantoni di chi gioca, visti da dietro (facoltativo)').optional(),
  }).prefault({}).meta(title('Incontro di pugilato')),
  race: z.object({
    title: z.string().default('').meta(title('Scritta sul traguardo')),
    track: z.array(Pt).min(4).default([{ x: 300, y: 250 }, { x: 960, y: 170 }, { x: 1620, y: 250 }, { x: 1700, y: 560 }, { x: 1380, y: 850 }, { x: 960, y: 700 }, { x: 540, y: 850 }, { x: 220, y: 560 }]).meta(title('Circuito: punti in ordine di marcia, su un foglio 1920×1080 (si chiude da solo)')),
    laps: z.number().int().min(1).max(5).default(2).meta(title('Giri')),
    durationSec: z.number().min(10).default(34).meta(title('Tempo massimo (s): allo scadere conta la posizione')),
    topSpeed: z.number().min(100).default(520).meta(title('Velocità massima di chi gioca (px al secondo)')),
    night: z.boolean().default(true).meta(title('Gara in notturna: fari, lampioni e bagliori')),
    rivals: z.array(z.object({
      id: Id,
      character: ref('characters', 'Chi guida').optional(),
      name: z.string().default('').meta(title('Nome sul cartellino (vuoto = quello del personaggio)')),
      color: color('Colore dell’auto').default('#ff3d81'),
      sprite: asset('Auto vista dall’alto col muso a destra (facoltativa: senza, la disegna il gioco col suo colore)').optional(),
      pace: z.number().min(0.5).max(1.2).default(0.9).meta({ title: 'Passo (1 = veloce quanto chi gioca al massimo)', step: 0.01 }),
    })).min(1).max(5).default([{ id: 'r1', name: 'Rivale', color: '#ff3d81', pace: 0.9 }]).meta(title('Avversari (il primo è quello che si può guidare dal vivo)')),
    challenges: z.array(z.object({
      id: Id,
      at: z.number().min(0.05).max(0.95).meta({ title: 'Dove (0–1 del giro)', step: 0.01 }),
      lap: z.number().int().min(1).default(1).meta(title('In quale giro')),
      kind: z.enum(['chicane', 'pit', 'domanda']).default('chicane').meta(title('Prova: chicane (frecce a tempo) · pit stop (quattro tasti in ordine) · domanda al volo')),
      label: z.string().default('').meta(title('Cartello')),
      steps: z.number().int().min(2).max(8).default(4).meta(title('Chicane: quante frecce')),
      question: Question.optional().meta(title('Domanda al volo (solo per «domanda»)')),
    })).default([]).meta(title('Prove lungo il circuito')),
    lines: z.object({
      start: z.string().default(''), falseStart: z.string().default(''), rocket: z.string().default(''), wide: z.array(z.string()).default([]), overtake: z.array(z.string()).default([]), overtaken: z.array(z.string()).default([]), lastLap: z.string().default(''),
    }).prefault({}).meta(title('Battute del telecronista')),
    vehicle: asset('Auto di chi gioca, vista dall’alto col muso in su').default('vehicle.auto'),
    background: asset('Fondale sotto il circuito (facoltativo)').optional(),
  }).prefault({}).meta(title('Gran premio')),
  successFeedback: z.string().default('').meta(title('Feedback se riesce')),
  failFeedback: z.string().default('').meta(title('Feedback se non riesce')),
  rewardEffects: z.array(Effect).default([]).meta(title('Premio se riesce')),
  consolationEffects: z.array(Effect).default([]).meta(title('Premio di consolazione')),
});
export type Trial = z.infer<typeof Trial>;

/** Tre giochi in uno schema: ordinare, associare, selezionare. */
export const Puzzle = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  topic: topic('lavoro'),
  kind: z.enum(['order', 'match', 'select']).meta(title('Tipo (ordina / associa / seleziona)')),
  prompt: longText('Consegna'),
  items: z.array(z.object({
    id: Id,
    text: z.string().meta(title('Testo')),
    match: z.string().optional().meta(title('Associa a (solo «match»)')),
    correct: z.boolean().default(false).meta(title('Da selezionare (solo «select»)')),
  })).min(2).meta(title('Elementi (per «order»: nell’ordine giusto)')),
  successFeedback: z.string().default('').meta(title('Feedback se riesce')),
  failFeedback: z.string().default('').meta(title('Feedback se sbaglia')),
  rewardEffects: z.array(Effect).default([]).meta(title('Premio se riesce')),
});
export type Puzzle = z.infer<typeof Puzzle>;

export const Choice = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  speaker: ref('characters', 'Chi chiede').optional(),
  pose: z.string().optional().meta({ title: 'Posa di chi chiede', widget: 'pose' }),
  shot: z.enum(SHOTS).optional().meta(title('Piano (vuoto = quello del gioco)')),
  prompt: longText('Domanda'),
  options: z.array(z.object({
    id: Id,
    text: z.string().meta(title('Scelta')),
    reply: z.string().default('').meta(title('Reazione')),
    effects: z.array(Effect).default([]).meta(title('Effetti')),
  })).min(2).meta(title('Scelte (l’ID è l’outcome)')),
});
export type Choice = z.infer<typeof Choice>;

export const Gallery = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  intro: longText('Introduzione').default(''),
  outro: longText('Chiusura').default(''),
  secondsPerEntry: z.number().min(1).default(8).meta(title('Secondi per voce')),
  entries: z.array(z.object({
    id: Id,
    year: z.string().default('').meta(title('Anno')),
    title: z.string().default('').meta(title('Titolo')),
    caption: longText('Didascalia').default(''),
    image: asset('Immagine'),
  })).default([]).meta(title('Voci')),
});
export type Gallery = z.infer<typeof Gallery>;

export const Shop = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  keeper: ref('characters', 'Negoziante').optional(),
  keeperPose: z.string().optional().meta(title('Posa del negoziante')),
  sign: z.string().default('').meta(title('Scritta piccola sopra l’insegna (es. «Dal 1962»)')),
  greeting: longText('Saluto').default(''),
  kind: z.enum(['negozio', 'garage', 'boutique']).default('negozio').meta(title('Tipo: negozio · garage (mostra l’auto, i posti e le prestazioni) · boutique (mostra chi gioca con gli abiti addosso)')),
  model: ref('characters', 'Boutique: chi prova gli abiti').optional(),
  required: z.array(ref('items', 'Capo')).default([]).meta(title('Capi da ritirare prima di uscire')),
  requiredText: z.string().default('').meta(title('Cosa dice il negoziante a chi prova a uscire senza')),
  vehicle: asset('Auto mostrata nel garage').optional(),
  entries: z.array(z.object({
    item: ref('items', 'Oggetto'),
    price: z.number().int().min(0).meta(title('Prezzo')),
    stock: z.number().int().min(0).default(1).meta(title('Disponibilità')),
    requires: z.array(Condition).default([]).meta(title('Si sblocca solo se (tutte vere)')),
    lockedText: z.string().default('').meta(title('Cosa dice il negoziante finché è bloccato')),
  })).default([]).meta(title('Catalogo')),
  offers: z.array(z.object({
    id: Id,
    label: z.string().meta(title('Nome dello sconto')),
    percent: z.number().min(1).max(90).meta(title('Sconto (%)')),
    when: z.array(Condition).default([]).meta(title('Vale solo se (tutte vere)')),
  })).default([]).meta(title('Sconti a condizione')),
  buyback: z.number().min(0).max(100).default(0).meta(title('Ricompra l’usato a questa percentuale del prezzo (0 = non ricompra)')),
  lines: z.object({
    buy: z.array(z.string()).default([]).meta(title('Dopo un acquisto')),
    poor: z.array(z.string()).default([]).meta(title('Se i crediti non bastano')),
    sell: z.array(z.string()).default([]).meta(title('Quando ricompra l’usato')),
    install: z.array(z.string()).default([]).meta(title('Quando monta un ricambio o fa indossare un capo')),
  }).prefault({}).meta(title('Battute del negoziante')),
});
export type Shop = z.infer<typeof Shop>;

/** Testa in una figura: frazioni dell'immagine (x = centro, y = sommità, w = larghezza). La calcola `npm run teste`. */
export const Head = z.object({ x: z.number().min(0).max(1).meta({ title: 'Centro (0–1)', step: 0.005 }), y: z.number().min(0).max(1).meta({ title: 'Sommità (0–1)', step: 0.005 }), w: z.number().min(0).max(1).meta({ title: 'Larghezza (0–1)', step: 0.005 }) });
export type Head = z.infer<typeof Head>;

export const Item = z.object({
  id: Id,
  name: z.string().meta(title('Nome')),
  description: longText('Descrizione').default(''),
  icon: asset('Icona'),
  kind: z.enum(['oggetto', 'ricambio', 'casa', 'vestito']).default('oggetto').meta(title('Tipo: oggetto, ricambio per l’auto, casa, vestito')),
  slot: z.string().optional().meta(title('Ricambi: posto sull’auto (Motore, Gomme…). Vestiti: dove si indossa (Outfit, Testa…). Uno solo per posto')),
  aisle: z.string().optional().meta(title('Reparto del negozio in cui compare (vuoto = automatico)')),
  look: asset('Vestiti: la figura intera con l’abito addosso (sostituisce le pose di chi lo indossa)').optional(),
  walkLook: z.object({
    top: z.string().regex(/^#[0-9a-fA-F]{6}$/).meta(title('Colore della parte superiore')),
    trousers: z.string().regex(/^#[0-9a-fA-F]{6}$/).meta(title('Colore dei pantaloni')),
    trim: z.string().regex(/^#[0-9a-fA-F]{6}$/).meta(title('Colore dei dettagli')),
    pattern: z.enum(['plain', 'floral', 'stripe', 'camo', 'check', 'baroque']).default('plain'),
    shorts: z.boolean().default(false), glasses: z.boolean().default(false),
  }).optional().meta(title('Outfit in pianta')),
  walkHat: z.enum(['santa', 'cap']).optional().meta(title('Cappello in pianta')),
  overlay: asset('Vestiti: grafica da appoggiare sulla testa (cappelli)').optional(),
  head: Head.optional().meta(title('Vestiti: dove sta la testa nella figura intera')),
  fit: z.object({
    scale: z.number().min(0.3).max(4).default(1.55).meta({ title: 'Larghezza rispetto alla testa', step: 0.05 }),
    lift: z.number().min(0).max(1).default(0.62).meta({ title: 'Quanta parte del cappello sta sopra la testa (0–1)', step: 0.02 }),
    shift: z.number().min(-1).max(1).default(0).meta({ title: 'Spostamento laterale (in larghezze di testa)', step: 0.02 }),
  }).prefault({}).meta(title('Cappelli: come si appoggia sulla testa')),
  mods: z.object(Object.fromEntries(CAR_STATS.map((k) => [k, z.number().min(-100).max(100).default(0).meta(title(CAR_STAT_TITLES[k]))])) as Record<CarStat, z.ZodDefault<z.ZodNumber>>).prefault({}).meta(title('Ricambi: quanto cambia l’auto (punti percentuali)')),
  paint: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().meta(title('Ricambi: colore della carrozzeria (#hex)')),
  discount: z.number().min(0).max(90).default(0).meta(title('Finché lo possiedi: sconto in tutti i negozi (%)')),
  pickupBonus: z.number().min(0).max(300).default(0).meta(title('Finché lo possiedi: crediti in più raccolti alla guida (%)')),
  consumable: z.boolean().default(false).meta(title('Si consuma subito (non finisce nello zaino)')),
  onBuy: z.array(Effect).default([]).meta(title('Effetti all’acquisto')),
});
export type Item = z.infer<typeof Item>;

export const Reward = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  text: longText('Testo').default(''),
  image: asset('Immagine').optional(),
  effects: z.array(Effect).default([]).meta(title('Effetti')),
});
export type Reward = z.infer<typeof Reward>;

export const Character = z.object({
  id: Id,
  name: z.string().meta(title('Nome')),
  role: z.string().default('').meta(title('Ruolo')),
  avatar: asset('Avatar'),
  poses: z.record(z.string(), asset('Posa')).default({}).meta(title('Pose')),
  defaultPose: z.string().meta(title('Posa predefinita')),
  heads: z.record(z.string(), Head).default({}).meta(title('Dove sta la testa in ogni posa (serve ai cappelli)')),
  color: color('Colore (alone e nome nei dialoghi)').optional(),
  voice: z.number().min(60).max(600).optional().meta(title('Voce: altezza in Hz (vuoto = automatica)')),
  face: z.number().min(0).max(0.6).default(0.1).meta({ title: 'Dove sta il viso nella posa (0 = in cima, 0.5 = a metà): serve ai dettagli', step: 0.01 }),
});
export type Character = z.infer<typeof Character>;

/** La città in cui si guida: definita una volta, condivisa da tutti i percorsi. Coordinate in unità mappa (il canvas). */
export const City = z.object({
  id: Id,
  title: z.string().meta(title('Nome')),
  background: asset('Mappa (anteprima nello Studio)'),
  width: z.number().min(100).default(1920).meta(title('Larghezza della mappa')),
  height: z.number().min(100).default(1080).meta(title('Altezza della mappa')),
  laneWidth: z.number().min(8).default(56).meta(title('Larghezza strada')),
  worldScale: z.number().min(1).max(10).default(5).meta({ title: 'Ingrandimento della città', step: 0.5 }),
  streets: z.array(z.object({ id: Id, points: z.array(Pt).min(2).meta(title('Punti')) })).default([]).meta(title('Strade')),
  landmarks: z.array(z.object({
    id: Id,
    label: z.string().default('').meta(title('Nome')),
    shape: z.enum(['rect', 'circle', 'water']).default('rect').meta(title('Forma')),
    x: z.number().meta(title('Centro X')), y: z.number().meta(title('Centro Y')),
    w: z.number().min(4).meta(title('Larghezza')), h: z.number().min(4).meta(title('Altezza')),
    color: color('Colore (token o #hex)').default('token:landmark'),
    image: asset('Grafica (facoltativa)').optional(),
    featured: z.boolean().default(false).meta(title('In risalto (segnaposto grande, anche sul radar)')),
  })).default([]).meta(title('Luoghi riconoscibili')),
  areas: z.array(z.object({
    id: Id,
    label: z.string().default('').meta(title('Nome')),
    kind: z.enum(['water', 'park', 'plaza']).default('park').meta(title('Tipo')),
    points: z.array(Pt).min(3).meta(title('Contorno')),
  })).default([]).meta(title('Acqua, parchi e piazze')),
  ground: z.boolean().default(false).meta(title('Guida sulla mappa illustrata (niente strade e palazzi generati)')),
  detect: z.object({
    minLight: z.number().min(0).max(255).default(200).meta(title('Strada: luminosità minima (0–255)')),
    maxSpread: z.number().min(0).max(255).default(28).meta(title('Strada: quanto può essere colorata (0 = solo grigi)')),
    tolerance: z.number().int().min(0).max(8).default(2).meta(title('Strada: margine ai bordi (px della mappa)')),
    waterMargin: z.number().min(0).max(255).default(60).meta(title('Acqua: quanto il blu supera il rosso (0 = non si riconosce)')),
    solid: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).default([]).meta(title('Colori degli edifici: contro questi si urta (#hex)')),
  }).default({ minLight: 200, maxSpread: 28, tolerance: 2, waterMargin: 60, solid: [] }).meta(title('Riconoscimento di strade e acqua dai colori della mappa')),
  vehicleScale: z.number().min(0.1).max(2).default(1).meta({ title: 'Grandezza di auto e oggetti rispetto alla mappa', step: 0.02 }),
  speedScale: z.number().min(0.5).max(6).default(1).meta({ title: 'Velocità rispetto alla grandezza dell’auto (alzala se rimpicciolisci l’auto)', step: 0.1 }),
  look: z.object({
    tint: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffffff').meta(title('Luce sulla mappa (#hex; bianco = nessuna)')),
    shadow: z.number().min(0).max(20).default(0).meta(title('Lunghezza delle ombre dei palazzi (px della mappa; 0 = nessuna)')),
    shadowOpacity: z.number().min(0).max(1).default(0.35).meta({ title: 'Intensità delle ombre', step: 0.05 }),
    zoom: z.number().min(0.5).max(6).default(1).meta({ title: 'Vicinanza della camera (1 = normale)', step: 0.05 }),
    headlights: z.boolean().default(false).meta(title('Fari accesi')),
    vignette: z.number().min(0).max(1).default(0).meta({ title: 'Bordi scuri dello schermo', step: 0.05 }),
    lamps: z.number().min(0).max(400).default(0).meta(title('Lampioni lungo le strade: distanza tra uno e l’altro (px della mappa; 0 = nessuno)')),
    lampColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffc56b').meta(title('Colore dei lampioni (#hex)')),
    glow: z.number().min(0).max(1).default(0).meta({ title: 'Bagliore di fari, lampioni e insegne (0 = spento)', step: 0.05 }),
    relief: z.number().min(0).max(1).default(0).meta({ title: 'Rilievo e riflessi sull’asfalto (0 = spento)', step: 0.05 }),
    vectorMap: z.boolean().default(false).meta(title('Mappa vettoriale EUR')),
  }).prefault({}).meta(title('Aspetto della guida')),
  handling: z.object({
    topSpeed: z.number().min(0.3).max(2).default(0.85).meta({ title: 'Velocità massima (1 = normale)', step: 0.05 }),
    acceleration: z.number().min(0.3).max(2).default(1).meta({ title: 'Ripresa', step: 0.05 }),
    steering: z.number().min(0.3).max(2).default(1).meta({ title: 'Sterzo', step: 0.05 }),
    grip: z.number().min(0.2).max(2).default(1).meta({ title: 'Aderenza (meno = più sbandate)', step: 0.05 }),
    offroad: z.number().min(0.2).max(1).default(0.65).meta({ title: 'Velocità fuori strada (1 = come su strada)', step: 0.05 }),
    assist: z.number().min(0).max(1).default(0.5).meta({ title: 'Aiuto a tenere la strada del GPS (0 = nessuno)', step: 0.05 }),
  }).default({ topSpeed: 0.85, acceleration: 1, steering: 1, grip: 1, offroad: 0.65, assist: 0.5 }).meta(title('Guida')),
  splashLines: z.array(z.string()).default([]).meta(title('Battute quando si finisce in acqua')),
  street: z.object({
    onFoot: z.boolean().default(true).meta(title('Si può scendere dall’auto e camminare')),
    carjack: z.boolean().default(true).meta(title('Si possono prendere le auto degli altri')),
    walkSpeed: z.number().min(0.3).max(3).default(1).meta({ title: 'Passo a piedi (1 = normale)', step: 0.1 }),
    scooters: z.number().int().min(0).max(40).default(0).meta(title('Motorini che zigzagano')),
    buses: z.number().int().min(0).max(12).default(0).meta(title('Autobus (lenti e ingombranti)')),
    doubleParked: z.number().int().min(0).max(30).default(0).meta(title('Auto in doppia fila lungo il percorso')),
    potholes: z.number().int().min(0).max(40).default(0).meta(title('Buche lungo il percorso')),
    wardens: z.number().int().min(0).max(10).default(0).meta(title('Vigili lungo il percorso')),
    pedestrians: z.number().int().min(0).max(30).default(0).meta(title('Pedoni lungo il percorso')),
    hints: z.object({
      exit: z.string().default('Scendi').meta(title('Tasto: scendere')),
      enter: z.string().default('Sali').meta(title('Tasto: risalire')),
      steal: z.string().default('Prendi in prestito').meta(title('Tasto: prendere l’auto di un altro')),
      horn: z.string().default('Clacson').meta(title('Tasto: clacson')),
      talk: z.string().default('Parla').meta(title('Tasto: parlare con un pedone')),
    }).prefault({}).meta(title('Scritte dei tasti')),
    cameos: z.array(z.object({
      character: ref('characters', 'Avatar'),
      line: z.string().min(1).meta(title('Battuta in romanesco')),
    })).default([]).meta(title('Reazioni degli avatar nel traffico')),
    lines: z.object({
      pothole: z.array(z.string()).default([]).meta(title('Quando si prende una buca')),
      doubleParked: z.array(z.string()).default([]).meta(title('Quando si urta un’auto in doppia fila')),
      scooter: z.array(z.string()).default([]).meta(title('Quando si urta un motorino')),
      bus: z.array(z.string()).default([]).meta(title('Quando si urta un autobus')),
      warden: z.array(z.string()).default([]).meta(title('Quando un vigile fischia')),
      traffic: z.array(z.string()).default([]).meta(title('Quando un automobilista protesta')),
      carjack: z.array(z.string()).default([]).meta(title('Cosa grida chi resta a piedi')),
      horn: z.array(z.string()).default([]).meta(title('Clacson')),
      exit: z.array(z.string()).default([]).meta(title('Quando si scende')),
      arrive: z.array(z.string()).default([]).meta(title('All’arrivo')),
      pedestrian: z.array(z.string()).default([]).meta(title('Risposte dei pedoni')),
    }).prefault({}).meta(title('Battute di strada')),
  }).prefault({}).meta(title('Vita di strada: a piedi, auto degli altri, traffico')),
  buildings: z.boolean().default(true).meta(title('Genera i palazzi attorno alle strade')),
  seed: z.number().int().default(1).meta(title('Variante dei palazzi')),
  traffic: z.number().int().min(0).max(40).default(10).meta(title('Auto nel traffico')),
  bumpLines: z.array(z.string()).default([]).meta(title('Battute quando si urta qualcosa')),
  towMessage: z.string().default('').meta(title('Messaggio quando il GPS prende il volante')),
  objective: z.string().default('').meta(title('Obiettivo in alto ({luogo} = destinazione)')),
  credit: z.string().default('').meta(title('Crediti della mappa (mostrati sotto il radar)')),
  wantedLines: z.array(z.string()).default([]).meta(title('Battute delle stelle, una per ogni urto in più')),
});
export type City = z.infer<typeof City>;

export const Route = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  city: ref('cities', 'Città'),
  vehicle: asset('Veicolo'),
  pickupAsset: asset('Oggetto da raccogliere'),
  durationSec: z.number().min(5).meta(title('Durata (s)')),
  points: z.array(Pt).min(2).meta(title('Percorso GPS (dalla partenza alla destinazione)')),
  destinationLabel: z.string().default('').meta(title('Nome della destinazione')),
  walkIn: z.object({
    label: z.string().min(1).meta(title('Dove andare a piedi')),
    toward: Pt.meta(title('Punto di riferimento verso cui andare')),
  }).optional().meta(title('Ultimo tratto a piedi')),
  pickups: z.array(z.object({
    id: Id,
    at: z.number().min(0).max(1).meta({ title: 'Posizione (0–1)', step: 0.01 }),
    offset: z.number().min(-1).max(1).meta({ title: 'Lato (−1…1)', step: 0.1 }),
    credits: z.number().int().default(10).meta(title('Crediti')),
  })).default([]).meta(title('Oggetti sul percorso')),
  quests: z.array(z.object({
    id: Id,
    at: z.number().min(0).max(1).meta({ title: 'Posizione (0–1)', step: 0.01 }),
    offset: z.number().min(-2).max(2).default(1.2).meta({ title: 'Lato (−2…2: oltre 1 è sul marciapiede)', step: 0.1 }),
    character: ref('characters', 'Chi aspetta a bordo strada'),
    label: z.string().default('').meta(title('Scritta sopra la testa')),
    outcome: z.string().meta(title('Outcome della scena di guida (da collegare in «Diramazioni»)')),
  })).default([]).meta(title('Sfide di strada (facoltative)')),
});
export type Route = z.infer<typeof Route>;

export const Theme = z.object({
  id: Id,
  name: z.string().meta(title('Nome')),
  colors: z.record(z.string(), color('Colore')).meta(title('Colori')),
  fonts: z.record(z.string(), z.string()).meta(title('Font (display = solo titoli e logo · heading = intestazioni, numeri e cartelli · body = testi)')),
  sizes: z.record(z.string(), z.number()).meta(title('Misure')),
});
export type Theme = z.infer<typeof Theme>;

/* ---------- File singoli ---------- */
export const Game = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: Id,
  title: z.string().meta(title('Titolo')),
  subtitle: z.string().default('').meta(title('Sottotitolo')),
  titleLayout: ref('layouts', 'Layout della schermata iniziale').optional(),
  canvas: z.object({ width: z.number(), height: z.number() }),
  theme: ref('themes', 'Tema'),
  sequence: z.array(z.string()).meta(title('Ordine delle scene')),
  start: z.object({ credits: z.number().int().default(0), xp: z.number().int().default(0) }),
  player: ref('characters', 'Chi gioca: è lui a indossare abiti e cappelli comprati').optional(),
  budget: z.object({ nominalSec: z.number(), maxSec: z.number() }),
  shot: z.object({
    blur: z.number().min(0).max(40).default(7).meta({ title: 'Sfocatura dello sfondo (px)', step: 0.5 }),
    zoom: z.number().min(1).max(2).default(1.14).meta({ title: 'Ingrandimento dello sfondo', step: 0.01 }),
    dim: z.number().min(0).max(1).default(0.18).meta({ title: 'Scurimento dello sfondo', step: 0.02 }),
    actorHeight: z.number().min(400).max(2400).default(1500).meta(title('Altezza dei personaggi (px)')),
    actorDrop: z.number().min(0).max(1600).default(540).meta(title('Quanto escono dal basso (px): 0 = figura intera')),
    pan: z.number().min(0).max(120).default(26).meta(title('Spostamento di camera verso chi parla (px)')),
    panelBlur: z.number().min(0).max(40).default(5).meta({ title: 'Sfocatura dietro quiz, negozio e premi (px)', step: 0.5 }),
  }).prefault({}).meta(title('Inquadratura dei dialoghi')),
  dialogue: z.object({
    shot: z.enum(SHOTS).default('a-due').meta(title('Piano di partenza')),
    enter: z.enum(ENTERS).default('scatto').meta(title('Cambio di posa di partenza')),
    speed: z.number().min(10).max(200).default(48).meta(title('Velocità del testo (lettere al secondo)')),
    pauseMs: z.number().min(0).max(1000).default(220).meta(title('Pausa su punto, punto esclamativo e interrogativo (ms)')),
    choiceHint: z.string().default('↑ ↓ per scegliere · Invio per confermare').meta(title('Suggerimento sotto le scelte')),
  }).prefault({}).meta(title('Dialoghi: regia e testo')),
  garage: z.object({
    stats: z.object(Object.fromEntries(CAR_STATS.map((k) => [k, z.string().default(CAR_STAT_TITLES[k])])) as Record<CarStat, z.ZodDefault<z.ZodString>>).prefault({}).meta(title('Nomi delle prestazioni')),
    score: z.string().default('Punti auto').meta(title('Nome del punteggio dell’auto')),
    counter: z.string().default('Banco').meta(title('Nome del reparto con gli oggetti che non sono ricambi')),
    parts: z.string().default('Ricambi').meta(title('Nome del reparto dei ricambi (quando sono pochi stanno tutti insieme)')),
    labels: z.object({
      buy: z.string().default('Compra'), fit: z.string().default('Monta'), buyFit: z.string().default('Compra e monta'), fitted: z.string().default('Montato'),
      owned: z.string().default('Ne hai'), soldOut: z.string().default('Esaurito'), locked: z.string().default('Bloccato'), sell: z.string().default('Vendi'), exit: z.string().default('Esci'), aisle: z.string().default('Reparto'), wallet: z.string().default('Portafoglio'), fittedNow: z.string().default('Montato adesso'), empty: z.string().default('Posto libero'), price: z.string().default('Prezzo'), free: z.string().default('Gratis'), wear: z.string().default('Indossa'), unwear: z.string().default('Togli'), buyWear: z.string().default('Compra e indossa'), worn: z.string().default('Addosso'), wornNow: z.string().default('Addosso adesso'), must: z.string().default('Da indossare'), nothing: z.string().default('Niente'), credits: z.string().default('crediti'), discount: z.string().default('sui prezzi'), pickup: z.string().default('crediti alla guida'),
    }).prefault({}).meta(title('Scritte dei tasti')),
  }).prefault({}).meta(title('Negozi e garage: nomi e scritte')),
  trials: z.object({
    topics: z.object(Object.fromEntries(TOPICS.map((k) => [k, z.string().default(TOPIC_TITLES[k])])) as Record<Topic, z.ZodDefault<z.ZodString>>).prefault({}).meta(title('Nomi degli argomenti')),
    labels: z.object({
      versus: z.string().default('VS'), accept: z.string().default('Accetta la sfida'), start: z.string().default('Via!'), next: z.string().default('Avanti'),
      question: z.string().default('Domanda'), timeUp: z.string().default('Tempo scaduto!'), streak: z.string().default('di fila'), right: z.string().default('Giusta!'), wrong: z.string().default('Sbagliata'),
      score: z.string().default('giuste'), passed: z.string().default('Prova superata'), failed: z.string().default('Prova non superata'),
      pedal: z.string().default('Pedala alternando'), sprint: z.string().default('Scatto'), draft: z.string().default('In scia: recuperi fiato'), breath: z.string().default('Fiato'), cadence: z.string().default('Cadenza'), finish: z.string().default('Arrivo'), hill: z.string().default('Salita'),
      dodge: z.string().default('Schiva'), block: z.string().default('Para'), punch: z.string().default('Colpisci'), power: z.string().default('Colpo speciale'), open: z.string().default('Adesso!'), down: z.string().default('Al tappeto… e di nuovo in piedi'), round: z.string().default('Ripresa'), stars: z.string().default('Stelle'),
      questHint: z.string().default('Accetta la sfida'),
      liveJoin: z.string().default('Sfidante in sala? Premi un tasto sul secondo joypad'), liveKey: z.string().default('oppure K sulla tastiera'), liveOn: z.string().default('Dal vivo'), liveP1: z.string().default('Giocatore 1'), liveP2: z.string().default('Giocatore 2'), tie: z.string().default('Pari'),
      lights: z.string().default('Pronti…'), go: z.string().default('VIA!'), gas: z.string().default('Gas'), brake: z.string().default('Freno'), lane: z.string().default('Cambia corsia'), slip: z.string().default('Scia'), lap: z.string().default('Giro'), place: z.string().default('Posizione'), lastLap: z.string().default('Ultimo giro'),
      chicane: z.string().default('Chicane!'), pit: z.string().default('Pit stop!'), pitDone: z.string().default('Via dai box'), tooFast: z.string().default('Lungo!'), first: z.string().default('Primo!'), notFirst: z.string().default('Non primo'),
    }).prefault({}).meta(title('Scritte')),
  }).prefault({}).meta(title('Prove: nomi e scritte')),
  audio: z.object({
    musicVolume: z.number().min(0).max(1).default(0.5).meta(title('Volume musica')),
    sfxVolume: z.number().min(0).max(1).default(1).meta(title('Volume effetti')),
    voices: z.boolean().default(true).meta(title('Voce dei personaggi nei dialoghi')),
    title: ref('music', 'Musica della schermata iniziale').optional(),
    radio: z.array(z.object({
      label: z.string().min(1).meta(title('Nome della stazione')),
      frequency: z.string().optional().meta(title('Frequenza mostrata sul display')),
      music: ref('music', 'Brano della stazione'),
    })).default([]).meta(title('Stazioni della radio di bordo')),
    tuner: z.object({
      title: z.string().default('Sintonizza la 500').meta(title('Titolo della scena')),
      start: z.string().default('Metti in moto').meta(title('Pulsante di conferma')),
    }).prefault({}).meta(title('Scena dell’autoradio')),
    scenes: z.record(z.string(), z.string()).default({}).meta(title('Musica per tipo di scena (tipo → musica)')),
  }).prefault({}).meta(title('Audio')),
  missions: z.array(z.object({ id: Id, title: z.string().meta(title('Titolo')), subtitle: z.string().default('').meta(title('Sottotitolo')), place: z.string().default('').meta(title('Luogo')) })).default([]).meta(title('Missioni')),
});
export type Game = z.infer<typeof Game>;

export const ASSET_STATUS = ['approvato', 'da-sistemare', 'placeholder'] as const;
/* ---------- Musica: base a passi, 16 per battuta ---------- */
const steps = (t: string) => z.string().default('').meta(title(t));
export const Music = z.object({
  id: Id,
  name: z.string().meta(title('Nome')),
  asset: asset('File audio (se c’è, suona quello al posto della base)').optional(),
  volume: z.number().min(0).max(1).default(0.7).meta(title('Volume')),
  bpm: z.number().min(40).max(200).default(100).meta(title('Velocità (bpm)')),
  swing: z.number().min(0).max(0.5).default(0).meta(title('Swing')),
  root: z.number().int().min(24).max(72).default(45).meta(title('Tonica (nota MIDI)')),
  scale: z.array(z.number().int()).default([0, 2, 3, 5, 7, 8, 10]).meta(title('Scala (semitoni dalla tonica)')),
  kick: steps('Cassa (x forte, o piano, . pausa)'),
  snare: steps('Rullante'),
  hat: steps('Charleston'),
  bass: steps('Basso (grado della scala 0-9 a-z, - tiene, . pausa)'),
  lead: steps('Melodia'),
  leadWave: z.enum(['sine', 'triangle', 'square', 'sawtooth']).default('triangle').meta(title('Timbro della melodia')),
  chords: z.array(z.string()).default([]).meta(title('Accordi, uno per battuta (gradi separati da spazio)')),
  chordRhythm: steps('Ritmo degli accordi'),
});
export type Music = z.infer<typeof Music>;

export const Asset = z.object({
  id: z.string(),
  path: z.string(),
  /** Asset caricato nello Studio online: indirizzo nell'archivio condiviso, al posto del file in assets/game. */
  url: z.string().optional(),
  kind: z.enum(['image', 'audio']),
  width: z.number().default(0),
  height: z.number().default(0),
  anchor: z.object({ x: z.number(), y: z.number() }).default({ x: 0.5, y: 0.5 }),
  status: z.enum(ASSET_STATUS),
  source: z.object({
    type: z.enum(['figma', 'local', 'generated']),
    fileKey: z.string().optional(), nodeId: z.string().optional(), origin: z.string().optional(), hash: z.string().optional(),
  }),
  sha256: z.string().default(''),
});
export type Asset = z.infer<typeof Asset>;
export const Manifest = z.object({ schemaVersion: z.literal(SCHEMA_VERSION), assets: z.record(z.string(), Asset) });
export type Manifest = z.infer<typeof Manifest>;

/* ---------- Registro collezioni: una riga = una cartella in content/ ---------- */
export const COLLECTIONS = {
  nodes: { schema: Node, label: 'Scene' },
  layouts: { schema: Layout, label: 'Layout' },
  timelines: { schema: Timeline, label: 'Timeline' },
  dialogues: { schema: Dialogue, label: 'Dialoghi' },
  quizzes: { schema: Quiz, label: 'Quiz' },
  puzzles: { schema: Puzzle, label: 'Puzzle' },
  trials: { schema: Trial, label: 'Prove' },
  choices: { schema: Choice, label: 'Scelte' },
  galleries: { schema: Gallery, label: 'Gallerie' },
  shops: { schema: Shop, label: 'Negozi' },
  items: { schema: Item, label: 'Oggetti' },
  rewards: { schema: Reward, label: 'Ricompense' },
  characters: { schema: Character, label: 'Personaggi' },
  routes: { schema: Route, label: 'Percorsi' },
  cities: { schema: City, label: 'Città' },
  themes: { schema: Theme, label: 'Temi' },
  music: { schema: Music, label: 'Musiche' },
} as const;
export type CollectionName = keyof typeof COLLECTIONS;
export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as CollectionName[];

export type Project = {
  game: Game;
  manifest: Manifest;
  nodes: Record<string, Node>;
  layouts: Record<string, Layout>;
  timelines: Record<string, Timeline>;
  dialogues: Record<string, Dialogue>;
  quizzes: Record<string, Quiz>;
  puzzles: Record<string, Puzzle>;
  trials: Record<string, Trial>;
  choices: Record<string, Choice>;
  galleries: Record<string, Gallery>;
  shops: Record<string, Shop>;
  items: Record<string, Item>;
  rewards: Record<string, Reward>;
  characters: Record<string, Character>;
  routes: Record<string, Route>;
  cities: Record<string, City>;
  themes: Record<string, Theme>;
  music: Record<string, Music>;
};
