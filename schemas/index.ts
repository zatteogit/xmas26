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
  z.object({ type: z.literal('completeMission'), mission: z.string().meta({ title: 'Missione', widget: 'mission' }) }),
  z.object({ type: z.literal('installPart'), slot: z.string().meta(title('Posto sull’auto')), item: ref('items', 'Ricambio') }),
  z.object({ type: z.literal('wear'), slot: z.string().meta(title('Dove si indossa (Outfit, Testa…)')), item: ref('items', 'Capo') }),
  z.object({ type: z.literal('unwear'), slot: z.string().meta(title('Da dove toglierlo')), item: ref('items', 'Capo da togliere') }),
]);
export type Effect = z.infer<typeof Effect>;

export const Condition = z.discriminatedUnion('type', [
  z.object({ type: z.literal('flag'), flag: z.string(), value: z.boolean().default(true) }),
  z.object({ type: z.literal('hasItem'), item: ref('items', 'Oggetto') }),
  z.object({ type: z.literal('creditsGte'), amount: z.number().int() }),
  z.object({ type: z.literal('missionDone'), mission: z.string().meta({ title: 'Missione', widget: 'mission' }) }),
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
  mission: z.string().optional().meta({ title: 'Missione (tappa)', widget: 'mission' }),
  layout: ref('layouts', 'Layout').optional(),
  timeline: ref('timelines', 'Timeline').optional(),
  content: z.string().optional().meta(title('Contenuto')),
  targetDurationSec: z.number().min(0).meta(title('Durata prevista (s)')),
  timeoutSec: z.number().min(0).optional().meta(title('Tempo massimo (s) (allo scadere la scena si chiude da sola; vuoto = nessun limite)')),
  skippable: z.boolean().default(true).meta(title('Si può saltare')),
  fallback: z.string().default('default').meta(title('Esito se viene saltata (il nome dell’esito con cui la scena si chiude quando la si salta o scade il tempo: di solito «default»)')),
  outcomes: z.record(z.string(), z.string()).default({}).meta(title('Diramazioni (a sinistra l’esito, a destra la scena dove si va; senza diramazioni si prosegue con la scena successiva)')),
  next: ref('nodes', 'Poi vai a (per le scene fuori sequenza, come le sfide di strada)').optional(),
  skipIf: z.array(Condition).default([]).meta(title('Salta se')),
  requires: z.array(Condition).default([]).meta(title('Varco: si entra solo se (tutte vere)')),
  orElse: ref('nodes', 'Varco: altrimenti vai a (scena di recupero: deve poi riportare qui o proseguire)').optional(),
  music: ref('music', 'Musica (vuoto = quella prevista per il tipo di scena)').optional(),
  hideHud: z.boolean().optional().meta(title('Riproduci senza indicatori di gioco')),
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
  anchorX: z.number().min(0).max(1).default(0.5).meta({ title: 'Aggancio X (il punto dell’elemento che sta alle coordinate: 0 = bordo sinistro, 1 = destro)', step: 0.05 }),
  anchorY: z.number().min(0).max(1).default(0.5).meta({ title: 'Aggancio Y (0 = bordo alto, 1 = basso: per i personaggi 1, così poggiano i piedi)', step: 0.05 }),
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
  pose: z.string().optional().meta({ title: 'Posa di chi gioca mentre sceglie', widget: 'pose' }),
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

export const TRIAL_KINDS = ['domande', 'bici', 'pugilato', 'bici-pugilato', 'gran-premio', 'spray'] as const;
export const Trial = z.object({
  id: Id,
  title: z.string().meta(title('Titolo')),
  topic: topic('altro'),
  kind: z.enum(TRIAL_KINDS).default('domande').meta(title('Tipo (domande · bici · pugilato · prima bici poi pugilato · gran premio in auto · bomboletta spray)')),
  guaranteed: z.boolean().default(false).meta(title('Vittoria garantita: comunque vada, il verdetto è «superata» (in gran premio gli avversari mollano sul rettilineo finale)')),
  roster: z.array(z.object({
    id: Id,
    character: ref('characters', 'Chi si può sfidare'),
    pose: z.string().optional().meta({ title: 'Posa', widget: 'pose' }),
    intro: longText('Battuta di sfida (vuota = quella della prova)').default(''),
    from: ref('trials', 'Domande prese da un’altra prova (vuoto = quelle di questa)').optional(),
  })).default([]).meta(title('Sfidanti a scelta: se ce n’è almeno uno, chi gioca sceglie chi sfidare nella schermata di presentazione')),
  rosterGroup: z.string().default('').meta({ title: 'Sfidanti a scelta: tutti i personaggi di questo gruppo (il gruppo si assegna nella scheda del personaggio)', widget: 'mission' }),
  live: z.boolean().default(true).meta(title('Sfida dal vivo: qualcuno in sala può prendere il posto dell’avversario (secondo joypad o tastiera). Vale per domande, bici e gran premio')),
  challenger: ref('characters', 'Chi sfida').optional(),
  challengerPose: z.string().optional().meta(title('Posa di chi sfida')),
  player: ref('characters', 'Chi viene sfidato').optional(),
  intro: longText('Battuta di sfida').default(''),
  questions: z.array(Question).default([]).meta(title('Domande (solo per il tipo «domande»)')),
  questionsFrom: ref('trials', 'Domande prese da un’altra prova (se indicata, valgono quelle: così ogni argomento ha un solo elenco)').optional(),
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
  spray: z.object({
    durationSec: z.number().min(5).default(14).meta(title('Tempo a disposizione (s)')),
    posts: z.array(z.object({
      id: Id,
      author: z.string().default('').meta(title('Chi ha pubblicato (nome sul post)')),
      text: longText('Frase. Le parole da correggere si scrivono così: [sbagliata|giusta]. Esempio: Buon [Nattale|Natale] a tutti'),
    })).default([]).meta(title('Post da correggere')),
    ask: z.number().int().min(1).default(1).meta(title('Quanti post per partita')),
    holdMs: z.number().min(150).default(550).meta(title('Quanto bisogna spruzzare per coprire una parola (ms)')),
    paint: z.number().min(1).default(6).meta({ title: 'Vernice nella bomboletta (secondi di spruzzo)', step: 0.5 }),
    wastePenaltySec: z.number().min(0).default(1).meta({ title: 'Secondi persi se si copre una parola giusta', step: 0.5 }),
    passAt: z.number().min(0).max(1).default(1).meta({ title: 'Quota di errori da correggere per superare la prova (1 = tutti)', step: 0.05 }),
    color: color('Colore della vernice').default('#ff3d81'),
    wallColor: color('Colore del muro (se non c’è un fondale)').default('#2c3140'),
    inkColor: color('Colore della scritta').default('#f4efe4'),
    background: asset('Fondale: il muro (facoltativo)').optional(),
    can: asset('Bomboletta (facoltativa: senza, la disegna il gioco)').optional(),
    labels: z.object({
      hint: z.string().default('Scegli la parola e tieni premuto per spruzzare'),
      errors: z.string().default('Errori corretti'),
      paint: z.string().default('Vernice'),
      time: z.string().default('Tempo'),
      wasted: z.array(z.string()).default(['Quella era giusta!', 'Vernice sprecata.', 'No, lì andava bene.']),
      fixed: z.array(z.string()).default(['Corretto!', 'Così va meglio.', 'Pulito.']),
      empty: z.string().default('Bomboletta finita!'),
      summary: z.string().default('{fatti}/{totale} errori corretti'),
    }).prefault({}).meta(title('Scritte della prova')),
  }).prefault({}).meta(title('Bomboletta spray: correggere una frase finita sui social')),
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
    pose: z.string().optional().meta({ title: 'Posa di chi gioca mentre sceglie', widget: 'pose' }),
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
  exitLabel: z.string().default('').meta(title('Pulsante per uscire, in evidenza (es. «Inizia a correre»; vuoto = «Esci» piccolo)')),
  welcomeTitle: z.string().default('').meta(title('Benvenuto: titolo grande prima di entrare (vuoto = niente benvenuto)')),
  welcomeText: longText('Benvenuto: testo sotto il titolo').default(''),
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
  group: z.string().default('').meta({ title: 'Gruppo (la gang di cui fa parte: decide chi si può sfidare nelle prove «a scelta»)', widget: 'mission' }),
  avatar: asset('Avatar'),
  poses: z.record(z.string(), asset('Posa')).default({}).meta(title('Pose')),
  defaultPose: z.string().meta(title('Posa predefinita')),
  heads: z.record(z.string(), Head).default({}).meta(title('Dove sta la testa in ogni posa (serve ai cappelli)')),
  color: color('Colore (alone e nome nei dialoghi)').optional(),
  voice: z.number().min(60).max(600).optional().meta(title('Voce: altezza in Hz (vuoto = automatica)')),
  face: z.number().min(0).max(0.6).default(0.1).meta({ title: 'Dove sta il viso nella posa (0 = in cima, 0.5 = a metà): serve ai dettagli', step: 0.01 }),
});
export type Character = z.infer<typeof Character>;

/* ---------- Guida in città: scritte, colori, regia. I valori predefiniti riproducono la scena così com'è. ---------- */
const hex = (t: string, d: string) => color(t).default(d);
const tones = (t: string, d: string[]) => z.array(color('Colore')).min(1).default(d).meta(title(t));
const txt = (t: string, d: string) => z.string().default(d).meta(title(t));
const num = (t: string, d: number, min: number, max: number, step?: number) => z.number().min(min).max(max).default(d).meta(step ? { title: t, step } : title(t));
const int = (t: string, d: number, min: number, max: number) => z.number().int().min(min).max(max).default(d).meta(title(t));
const size = (t: string, length: number, width: number) => z.object({
  length: num('Lunghezza (m)', length, 0.2, 30, 0.01),
  width: num('Larghezza (m)', width, 0.2, 10, 0.01),
}).prefault({}).meta(title(t));
const outfit = (t: string, coat: string, skin: string, hair: string) => z.object({
  coat: hex('Abito', coat), skin: hex('Pelle', skin), hair: hex('Capelli', hair),
}).prefault({}).meta(title(t));

/** Scritte della guida: tutto ciò che si legge sullo schermo o arriva agli screen reader. */
const CityUi = z.object({
  hud: z.object({
    credits: txt('Crediti raccolti ({crediti} = totale)', '+{crediti} crediti'),
    pickup: txt('Scritta che sale quando si raccoglie ({crediti} = guadagno)', '+{crediti}'),
    combo: txt('Serie di raccolte ({serie} = moltiplicatore)', 'Serie ×{serie}'),
    star: txt('Simbolo delle stelle', '★'),
    stars: txt('Stelle per gli screen reader ({stelle}, {massimo})', '{stelle} su {massimo}'),
    police: txt('Avviso di inseguimento', 'Polizia in inseguimento'),
    speedUnit: txt('Unità della velocità', 'km/h'),
    distance: txt('Distanza ({metri})', '{metri} m'),
    destination: txt('Sopra il nome della destinazione, in auto', 'Destinazione'),
    onFoot: txt('Sopra il nome della destinazione, a piedi', 'A piedi'),
    quest: txt('Invito a una sfida di strada ({invito}, {nome})', '{invito} · {nome}'),
  }).prefault({}).meta(title('Contatori e obiettivo')),
  notices: z.object({
    symbol: txt('Simbolo', '!'),
    impact: txt('Titolo: urto', 'Urto'),
    pothole: txt('Titolo: buca', 'Buca'),
    warden: txt('Titolo: vigile', 'Vigile'),
  }).prefault({}).meta(title('Avvisi di strada')),
  guidance: z.object({
    rejoin: txt('Fuori strada', 'Rientra in carreggiata'),
    finish: txt('Vicino all’arrivo', 'Zona di arrivo'),
    boundary: txt('Al bordo della mappa', 'Fine della zona · Torna verso l’EUR'),
    park: txt('Arrivo con ultimo tratto a piedi', 'Fermati e scendi'),
    parkHint: txt('Sotto «fermati e scendi»', 'Poi prosegui a piedi'),
    wrongWay: txt('Contromano', 'Contromano'),
    oneway: txt('Contromano in un senso unico', 'Rientra nel senso consentito'),
    opposing: txt('Contromano nella corsia opposta', 'Tieni la destra'),
    turnLeft: txt('Curva a sinistra', 'Curva a sinistra'),
    turnRight: txt('Curva a destra', 'Curva a destra'),
    brake: txt('Curva da prendere piano ({distanza})', '{distanza} · Frena'),
    here: txt('Quando mancano pochi metri', 'Qui'),
    arrowSymbol: txt('Simbolo: direzione', '↑'),
    leftSymbol: txt('Simbolo: curva a sinistra', '↰'),
    rightSymbol: txt('Simbolo: curva a destra', '↱'),
    parkSymbol: txt('Simbolo: sosta', 'P'),
    warningSymbol: txt('Simbolo: contromano', '!'),
  }).prefault({}).meta(title('Indicazioni del navigatore')),
  light: z.object({
    label: txt('Pulsante giorno/notte, per gli screen reader', 'Modalità diurna'),
    day: txt('Giorno', 'Giorno'),
    night: txt('Notte', 'Notte'),
    daySymbol: txt('Simbolo del giorno', '☀'),
    nightSymbol: txt('Simbolo della notte', '☾'),
  }).prefault({}).meta(title('Giorno e notte')),
  radio: z.object({
    name: txt('Nome dell’autoradio (anche per gli screen reader)', 'Radio di bordo'),
    short: txt('Etichetta sopra la stazione', 'Radio'),
    off: txt('Radio spenta', 'Spenta'),
    previous: txt('Stazione precedente, per gli screen reader', 'Stazione precedente'),
    next: txt('Stazione successiva, per gli screen reader', 'Stazione successiva'),
    previousSymbol: txt('Simbolo: precedente', '‹'),
    nextSymbol: txt('Simbolo: successiva', '›'),
  }).prefault({}).meta(title('Autoradio')),
  controls: z.object({
    help: txt('Pulsante dei controlli, per gli screen reader', 'Mostra i controlli di guida'),
    helpSymbol: txt('Simbolo del pulsante dei controlli', '?'),
    left: txt('Sinistra, per gli screen reader', 'Sinistra'),
    right: txt('Destra, per gli screen reader', 'Destra'),
    gas: txt('Acceleratore, per gli screen reader', 'Accelera'),
    brake: txt('Freno, per gli screen reader', 'Frena'),
    leftSymbol: txt('Simbolo: sinistra', '◀'),
    rightSymbol: txt('Simbolo: destra', '▶'),
    gasSymbol: txt('Simbolo: acceleratore', '▲'),
    brakeSymbol: txt('Simbolo: freno', '▼'),
  }).prefault({}).meta(title('Pulsanti a schermo')),
  keys: z.object({
    action: txt('Scendere, salire, parlare', 'E'),
    horn: txt('Clacson', 'C'),
    hat: txt('Cappello', 'U'),
    radio: txt('Cambio stazione (tastiera)', 'V'),
    radioPad: txt('Cambio stazione (joypad)', 'R3'),
  }).prefault({}).meta(title('Nomi dei tasti mostrati (i tasti veri restano quelli)')),
  coach: z.object({
    gas: txt('Primo passo: titolo', 'Accelera'),
    gasKeyboard: txt('Primo passo: tastiera', '↑ oppure W'),
    gasPad: txt('Primo passo: joypad', 'A oppure RT'),
    gasTouch: txt('Primo passo: schermo tattile', 'Tieni premuto ▲'),
    steer: txt('Secondo passo: titolo', 'Sterza'),
    steerKeyboard: txt('Secondo passo: tastiera', '← / → oppure A / D'),
    steerPad: txt('Secondo passo: joypad', 'Levetta sinistra'),
    steerTouch: txt('Secondo passo: schermo tattile', 'Tieni premuto ◀ o ▶'),
    brake: txt('Terzo passo: titolo', 'Frena'),
    brakeKeyboard: txt('Terzo passo: tastiera', '↓ oppure S'),
    brakePad: txt('Terzo passo: joypad', 'B oppure LT'),
    brakeTouch: txt('Terzo passo: schermo tattile', 'Tieni premuto ▼'),
    minSec: num('Ogni passo resta almeno (s)', 1.65, 0, 30, 0.05),
    maxSec: num('Ogni passo resta al massimo, anche senza provarlo (s)', 7, 1, 60, 0.5),
  }).prefault({}).meta(title('Istruzioni di guida all’inizio')),
});

/** Colori della guida. Ogni voce accetta #hex oppure token:nome (colore del tema). */
const CityPalette = z.object({
  map: z.object({
    base: hex('Fondo', '#27323a'),
    park: hex('Parchi e prati', '#273b34'),
    wood: hex('Boschi', '#233d35'),
    water: hex('Acqua', '#1d4855'),
    waterEdge: hex('Sponda dell’acqua', '#526862'),
    plaza: hex('Piazze', '#545053'),
    footpath: hex('Vialetti pedonali', '#5c635f'),
    asphaltNight: hex('Asfalto di notte', '#34404b'),
    asphaltDay: hex('Asfalto di giorno', '#666967'),
    curbNight: hex('Cordoli di notte', '#565e66'),
    curbDay: hex('Cordoli di giorno', '#9d9b8e'),
    paintDay: hex('Segnaletica di giorno (corsie, frecce, strisce)', '#f2eed9'),
    laneNight: hex('Linee di corsia di notte', '#a2a9ae'),
    arrowNight: hex('Frecce di senso unico di notte', '#b9c0c2'),
    zebraNight: hex('Strisce pedonali di notte', '#c3c8c8'),
    tree: hex('Chiome degli alberi', '#29483b'),
    treeLight: hex('Chiome: lato in luce', '#476550'),
    treeShadow: hex('Ombra degli alberi', '#141d23'),
    roofShadowFar: hex('Ombra dei palazzi: alone', '#13181f'),
    roofShadowNear: hex('Ombra dei palazzi: nucleo', '#12151c'),
    edgeFade: hex('Sfumatura ai confini della mappa', '#131b24'),
    pothole: hex('Buche', '#1c1626'),
    potholeRim: hex('Bordo delle buche', '#000000'),
  }).prefault({}).meta(title('Mappa: terreno, strade e segnaletica (di giorno i colori del terreno schiariscono da soli)')),
  buildings: z.object({
    roofs: tones('Tetti: sei stili (1–2 a falde, 3–5 piani, 6 vetro e acciaio)', ['#91786b', '#8e8073', '#766f71', '#7d817b', '#989086', '#6a747a']),
    walls: tones('Facciate: una per stile di tetto', ['#b2937d', '#c3ac91', '#aea49a', '#96948a', '#c8b89d', '#969ca3']),
    floorLine: hex('Marcapiani', '#e8dbc4'),
    windowDay: hex('Finestre di giorno', '#3b5155'),
    windowNight: hex('Finestre di notte', '#233440'),
    windowLit: hex('Finestre accese', '#f3bd79'),
    sillDay: hex('Davanzali di giorno', '#c6bac0'),
    sillNight: hex('Davanzali di notte', '#919aa1'),
    edgeLight: hex('Bordo del tetto in luce', '#f5dfbd'),
    edgeDark: hex('Bordo del tetto in ombra', '#4c494d'),
    skylight: hex('Lucernari', '#b7aca1'),
    skylightGlass: hex('Lucernari dei tetti in vetro', '#637984'),
    skylightShadow: hex('Ombra dei lucernari', '#384653'),
    slopeTile: hex('Falda in luce dei tetti del primo stile', '#a28473'),
    slopeSlate: hex('Falda in luce dei tetti del secondo stile', '#9b8a7a'),
    ridgeDay: hex('Colmo dei tetti di giorno', '#e9c9ae'),
    ridgeNight: hex('Colmo dei tetti di notte', '#a68e85'),
    materialTile: hex('Grana dei tetti: coppi', '#9a654b'),
    materialGravel: hex('Grana dei tetti: ghiaia', '#797979'),
    materialMetal: hex('Grana dei tetti: lamiera', '#627983'),
    speckLight: hex('Ghiaia: granelli chiari', '#f3e5d9'),
    speckDark: hex('Ghiaia: granelli scuri', '#2c2929'),
    seamDark: hex('Giunti dei tetti: ombra', '#322b2f'),
    seamLight: hex('Giunti dei tetti: luce', '#ffedd1'),
    tileJoint: hex('Giunti verticali dei coppi', '#52312b'),
  }).prefault({}).meta(title('Palazzi e tetti')),
  monuments: z.object({
    stoneDay: hex('Travertino di giorno', '#efdec2'),
    stoneNight: hex('Travertino di notte', '#ac9d91'),
    concreteDay: hex('Cemento di giorno', '#c7baa8'),
    concreteNight: hex('Cemento di notte', '#848586'),
    metalDay: hex('Metallo di giorno', '#9baca8'),
    metalNight: hex('Metallo di notte', '#667c89'),
    glassDay: hex('Vetro di giorno', '#5b8993'),
    glassNight: hex('Vetro di notte', '#446979'),
    recessDay: hex('Rientranze di giorno', '#454241'),
    recessNight: hex('Rientranze di notte', '#292b35'),
    floorLine: hex('Marcapiani', '#2a2326'),
    cornice: hex('Cornicione in luce', '#fff5d9'),
    seam: hex('Giunti delle coperture', '#2f2c2b'),
    archLight: hex('Profilo degli archi', '#fff5e0'),
    courtLine: hex('Righe del cortile in copertura', '#d7c6a5'),
    rib: hex('Nervature di volta e ombrello', '#30383e'),
    domeRib: hex('Nervature della cupola', '#405259'),
    shadowDay: hex('Ombra a terra di giorno', '#34333b'),
    shadowNight: hex('Ombra a terra di notte', '#081420'),
  }).prefault({}).meta(title('Monumenti')),
  vehicles: z.object({
    bodies: tones('Carrozzerie delle auto nel traffico', ['#c36e60', '#688e9d', '#9da876', '#766b92']),
    police: hex('Pattuglia', '#b9dbe9'),
    scooter: hex('Motorini', '#c14944'),
    bus: hex('Autobus', '#235b82'),
    car: z.object({
      tyre: hex('Gomme', '#151c25'),
      underbody: hex('Contorno', '#232a37'),
      bodyLight: hex('Carrozzeria: riflesso', '#eff2ef'),
      bodyShade: hex('Carrozzeria: ombra', '#243449'),
      glassLight: hex('Vetri: riflesso', '#aac5d4'),
      glass: hex('Vetri', '#2e4a5d'),
      glassShade: hex('Vetri: ombra', '#273148'),
      roofLight: hex('Tetto: riflesso', '#e3e7e5'),
      roofShade: hex('Tetto: ombra', '#567381'),
      glint: hex('Riflesso del parabrezza', '#b4d7e4'),
      mirror: hex('Specchietti', '#2d4556'),
      hoodLine: hex('Linea del cofano', '#dde3de'),
      headlightRim: hex('Fari: cornice', '#e1c49b'),
      headlight: hex('Fari', '#fff6da'),
      tailRim: hex('Luci posteriori: cornice', '#842342'),
      tail: hex('Luci posteriori', '#f77476'),
      grille: hex('Calandra', '#283039'),
      plate: hex('Targa', '#c2c6c7'),
    }).prefault({}).meta(title('Dettagli di auto, pattuglia e autobus')),
    busParts: z.object({
      pillar: hex('Montanti dei finestrini', '#243444'),
      roofPanel: hex('Pannello del tetto', '#c9d0d5'),
      hatch: hex('Botola', '#8e9da8'),
      hatchInner: hex('Botola: interno', '#acb8c2'),
    }).prefault({}).meta(title('Dettagli dell’autobus')),
    policeMarks: z.object({
      stripe: hex('Scritta sul tetto', '#103b70'),
      lightbar: hex('Barra dei lampeggianti', '#edf5ff'),
      blue: hex('Lampeggiante', '#399fff'),
      blueDeep: hex('Lampeggiante: secondo tono', '#2885f5'),
    }).prefault({}).meta(title('Dettagli della pattuglia')),
    scooterParts: z.object({
      tyre: hex('Gomme', '#151921'),
      bodyLight: hex('Carena: riflesso', '#e9e9ea'),
      bodyShade: hex('Carena: ombra', '#0f2635'),
      seat: hex('Sella', '#252830'),
      handlebar: hex('Manubrio', '#293844'),
      helmet: hex('Casco', '#e2d5a5'),
      headlight: hex('Faro', '#fff0c1'),
      tail: hex('Luce posteriore', '#f35250'),
    }).prefault({}).meta(title('Dettagli dei motorini')),
    cinquecento: z.object({
      enamelLight: hex('Carrozzeria: riflesso', '#fdf5db'),
      enamel: hex('Carrozzeria', '#efdfb9'),
      enamelShade: hex('Carrozzeria: ombra', '#a9987c'),
      outline: hex('Contorno', '#665f55'),
      roof: hex('Tetto', '#f4e3bf'),
      sunroof: hex('Capote', '#42454a'),
      sunroofBar: hex('Capote: stecca', '#64666a'),
      glass: hex('Vetri', '#2e434e'),
      windscreen: hex('Parabrezza', '#7496a0'),
      rearWindow: hex('Lunotto', '#68828d'),
      engineLid: hex('Cofano motore', '#c7b695'),
      louvre: hex('Feritoie del cofano', '#827767'),
      frontBumper: hex('Paraurti anteriore', '#d7e5df'),
      rearBumper: hex('Paraurti posteriore', '#bcc0b9'),
      plate: hex('Targa', '#bebbb0'),
      headlightRim: hex('Fari: cornice', '#b9c9c4'),
      headlight: hex('Fari', '#fff6db'),
      tail: hex('Luci posteriori', '#b13f40'),
      tyre: hex('Gomme', '#22272e'),
    }).prefault({}).meta(title('La 500 di Luigi')),
  }).prefault({}).meta(title('Veicoli')),
  people: z.object({
    driver: outfit('Chi scende da un’auto', '#376eb1', '#d2a17e', '#352922'),
    warden: outfit('Vigile', '#263e5c', '#c79573', '#e3ecec'),
    rose: outfit('Passante in rosa', '#b7516b', '#ba845c', '#3d2c28'),
    sand: outfit('Passante in sabbia', '#c1945e', '#d9af91', '#57473a'),
    mint: outfit('Passante in verde', '#438a7e', '#946444', '#222833'),
    shadow: hex('Ombra a terra', '#121722'),
    shoes: hex('Scarpe', '#25272c'),
    outline: hex('Contorno del corpo', '#222932'),
    headOutline: hex('Contorno della testa', '#332920'),
    wardenCap: hex('Berretto del vigile', '#e6eeee'),
    wardenCapBand: hex('Berretto del vigile: fascia', '#a4bcc4'),
    luigi: z.object({
      top: hex('Maglia senza outfit', '#243554'),
      trousers: hex('Pantaloni senza outfit', '#b7aa91'),
      trim: hex('Colletto senza outfit', '#f5ecde'),
      shadow: hex('Ombra a terra', '#15141c'),
      legs: hex('Gambe con i pantaloni corti', '#d2a27b'),
      hand: hex('Mani', '#c8946e'),
      shoe: hex('Scarpe', '#eee8df'),
      sole: hex('Suole', '#33313b'),
      laces: hex('Lacci', '#655b55'),
      outline: hex('Contorno del busto', '#1d222b'),
      fabricShade: hex('Tessuto in ombra', '#2b2930'),
      patternAccent: hex('Fantasia: secondo colore', '#ece0b9'),
      checkLine: hex('Quadretti: righe verticali', '#dbd1c5'),
      highlight: hex('Riflesso sulle spalle', '#ffffff'),
      headOutline: hex('Testa di riserva: contorno', '#754c39'),
      face: hex('Testa di riserva: viso', '#d7a076'),
      nose: hex('Testa di riserva: naso', '#d9a377'),
      cheek: hex('Testa di riserva: fronte', '#e5b28a'),
      brows: hex('Testa di riserva: sopracciglia', '#36251f'),
      glasses: hex('Occhiali: montatura', '#232329'),
      lenses: hex('Occhiali: lenti', '#29282d'),
      santaLight: hex('Cappello di Natale: luce', '#f34c49'),
      santaDark: hex('Cappello di Natale: ombra', '#8e1733'),
      santaTrim: hex('Cappello di Natale: pelliccia', '#fff5df'),
      cap: hex('Cappellino', '#273347'),
      capPeak: hex('Cappellino: visiera', '#171e2b'),
      capSeam: hex('Cappellino: cuciture', '#697d91'),
    }).prefault({}).meta(title('Luigi a piedi')),
  }).prefault({}).meta(title('Persone')),
  lights: z.object({
    lampBulb: hex('Lampioni: lampadina', '#fff4d6'),
    headlightGlow: hex('Alone dei fari', '#fff0c0'),
    beamCore: hex('Fascio dei fari: centro', '#fff3ce'),
    beam: hex('Fascio dei fari', '#ffdba8'),
    brake: hex('Luci di stop', '#ff3654'),
    policeBeacon: hex('Lampeggiante della pattuglia', '#398cff'),
    hazard: hex('Quattro frecce delle auto in doppia fila', '#ffa320'),
  }).prefault({}).meta(title('Luci')),
  effects: z.object({
    tyreMarks: hex('Segni delle gomme', '#121820'),
    tyreSmoke: hex('Fumo delle gomme', '#dce6e9'),
    dust: hex('Polvere fuori strada', '#cdb48a'),
    carShadow: hex('Ombra dell’auto', '#1a0f30'),
  }).prefault({}).meta(title('Gomme, fumo e ombre')),
  hud: z.object({
    gps: hex('Traccia del navigatore', '#ff76ad'),
    rejoin: hex('Rientro in carreggiata', '#ffc56b'),
    footGoal: hex('Meta a piedi: cerchio', '#78dedf'),
    footPath: hex('Meta a piedi: bordo e puntini', '#9be8ec'),
    footDot: hex('Meta a piedi: centro', '#b5faf2'),
    destination: hex('Arrivo: piazzola e faro', 'token:accent2'),
    arriveFlash: hex('Lampo all’arrivo', '#fff0c8'),
    pickupRing: hex('Anello degli oggetti raccolti', 'token:accent2'),
    quest: hex('Sfide di strada', 'token:accent'),
    markerOutline: hex('Segnaposto dei luoghi: bordo', 'token:bg'),
    markerShadow: hex('Segnaposto dei luoghi: ombra', '#000000'),
    radarGround: hex('Radar: fondo', '#303e43'),
    radarRoads: hex('Radar: strade', '#7d9299'),
    text: hex('Scritte sulla mappa', 'token:text'),
    textOutline: hex('Scritte sulla mappa: contorno', 'token:bg'),
    textHighlight: hex('Scritte in evidenza: luoghi, sfide e crediti raccolti', 'token:accent2'),
    textAlert: hex('Scritte di urti e multe', 'token:ko'),
    backdrop: hex('Fondo dietro la mappa', 'token:bg'),
  }).prefault({}).meta(title('Navigatore, segnaposto e radar')),
  classic: z.object({
    grass: hex('Prato', 'token:grass'),
    water: hex('Acqua', 'token:water'),
    park: hex('Parchi', 'token:park'),
    plaza: hex('Piazze', 'token:sidewalk'),
    sidewalk: hex('Marciapiedi', 'token:sidewalk'),
    road: hex('Asfalto', 'token:road'),
    roadLine: hex('Mezzeria', 'token:roadLine'),
    buildings: tones('Palazzi', ['token:building', 'token:buildingAlt', 'token:buildingShade', 'token:buildingWarm']),
    tree: hex('Alberi', 'token:tree'),
    landmark: hex('Luoghi riconoscibili: colore di riserva', '#f4efe2'),
    carPaints: tones('Carrozzerie del traffico', ['token:ok', 'token:muted', 'token:ko', 'token:text']),
    bus: hex('Autobus', 'token:ko'),
    vehicleGlass: hex('Vetri dei veicoli', '#222233'),
    helmet: hex('Casco dei motorini', '#f2f2f2'),
    walker: hex('Persone a piedi', '#ffffff'),
    walkerHair: hex('Capelli', '#3a2a20'),
    warden: hex('Divisa del vigile', '#24345c'),
    wardenCap: hex('Berretto del vigile', '#ffffff'),
    wardenPaddle: hex('Paletta del vigile', '#d22b2b'),
    gps: hex('Traccia del navigatore', 'token:accent'),
    gpsCasing: hex('Traccia del navigatore: bordo', 'token:bg'),
    shade: hex('Ombre', '#000000'),
    highlight: hex('Riflessi', '#ffffff'),
    mapShadow: hex('Ombre sulla mappa illustrata', '#1e003c'),
  }).prefault({}).meta(title('Città disegnata dal gioco o mappa illustrata (senza mappa vettoriale)')),
});

/** Forme di monumento che il gioco sa disegnare. */
export const MONUMENT_MODELS = ['civilta', 'congressi', 'sport', 'fungo', 'obelisco'] as const;
const CityMonument = z.object({
  id: Id,
  name: z.string().default('').meta(title('Nome (per riconoscerlo qui: la scritta sulla mappa è quella del luogo riconoscibile con lo stesso ID)')),
  model: z.enum(MONUMENT_MODELS).meta(title('Forma')),
  x: z.number().optional().meta(title('Centro X (vuoto = dove sta nella pianta della mappa)')),
  y: z.number().optional().meta(title('Centro Y (vuoto = dove sta nella pianta della mappa)')),
  rotation: z.number().min(-180).max(180).optional().meta({ title: 'Rotazione ° (vuoto = allineato alla pianta)', step: 1 }),
  scale: z.number().min(0.2).max(4).default(1).meta({ title: 'Scala', step: 0.05 }),
});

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
    dayShadowScale: z.number().min(0).max(4).default(1.5).meta({ title: 'Di giorno: quanto si allungano le ombre (1 = come di notte)', step: 0.05 }),
    dayShadowOpacity: z.number().min(0).max(1).default(0.43).meta({ title: 'Di giorno: intensità delle ombre', step: 0.01 }),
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
      handbrake: z.string().default('Freno a mano').meta(title('Tasto: freno a mano')),
      hatOn: z.string().default('Metti cappello').meta(title('Tasto: mettere il cappello')),
      hatOff: z.string().default('Togli cappello').meta(title('Tasto: togliere il cappello')),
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
  ui: CityUi.prefault({}).meta(title('Scritte della guida')),
  palette: CityPalette.prefault({}).meta(title('Colori della guida')),
  monuments: z.array(CityMonument).prefault([
    { id: 'civilta', name: 'Palazzo della Civiltà Italiana', model: 'civilta' },
    { id: 'congressi', name: 'Palazzo dei Congressi', model: 'congressi' },
    { id: 'sport', name: 'Palazzo dello Sport', model: 'sport', x: 652.07, y: 1050.63, rotation: 0 },
    { id: 'fungo', name: 'Il Fungo', model: 'fungo', x: 464, y: 1112, rotation: 0 },
    { id: 'obelisco', name: 'Obelisco di Marconi', model: 'obelisco', x: 873, y: 481, rotation: (-0.28 * 180) / Math.PI },
  ]).meta(title('Monumenti in rilievo sulla mappa vettoriale (spostarli non sposta l’ingombro contro cui si urta)')),
  camera: z.object({
    closeZoom: num('Auto ferma: ingrandimento (× «Vicinanza della camera»)', 2.04, 0.3, 8, 0.01),
    farZoom: num('Auto veloce: ingrandimento', 1.12, 0.3, 8, 0.01),
    footZoom: num('A piedi: ingrandimento', 4.55, 0.3, 12, 0.05),
    arriveZoom: num('All’arrivo: ingrandimento minimo', 1.35, 0.3, 8, 0.05),
    openFromKmh: num('La vista comincia ad allargarsi da (km/h)', 5, 0, 200, 1),
    openFullKmh: num('Vista tutta aperta a (km/h)', 69, 1, 300, 1),
    turnOpening: num('Apertura minima prima di una svolta (0–1)', 0.29, 0, 1, 0.01),
    turnAheadM: num('Distanza della svolta che allarga la vista (m)', 20, 0, 200, 1),
    turnLook: num('Quanto lo sguardo anticipa l’uscita della curva (0–1)', 0.2, 0, 1, 0.05),
    openRate: num('Rapidità con cui allarga', 3.2, 0.1, 20, 0.1),
    closeRate: num('Rapidità con cui stringe', 1.7, 0.1, 20, 0.1),
    leadSec: num('Sguardo in avanti in auto (s)', 0.85, 0, 3, 0.05),
    footLeadSec: num('Sguardo in avanti a piedi (s)', 0.32, 0, 3, 0.05),
    leadLimit: num('Spostamento massimo dello sguardo (frazione dello schermo)', 0.21, 0, 0.5, 0.01),
    dayVignette: num('Bordi scuri dello schermo di giorno', 0.14, 0, 1, 0.01),
  }).prefault({}).meta(title('Camera sulla mappa vettoriale')),
  trafficTuning: z.object({
    speedKmh: num('Andatura minima delle auto (km/h)', 31, 5, 130, 1),
    speedSpreadKmh: num('Quanto possono andare più forte (km/h in più, a caso)', 19, 0, 100, 1),
    scooterPace: num('Motorini: andatura rispetto alle auto', 0.86, 0.2, 3, 0.01),
    busPace: num('Autobus: andatura rispetto alle auto', 0.55, 0.2, 3, 0.01),
    pedestrianPace: num('Pedoni: passo minimo (m/s)', 1.1, 0.2, 5, 0.05),
    pedestrianPaceSpread: num('Pedoni: quanto possono andare più svelti (m/s in più, a caso)', 0.35, 0, 3, 0.05),
    blockedSec: num('Dopo quanto protesta chi resta bloccato dietro (s)', 0.65, 0, 10, 0.05),
    honkEverySec: num('Pausa tra due proteste dello stesso veicolo (s)', 4.5, 0, 60, 0.1),
    lineSec: num('Durata di una battuta (s)', 2.1, 0.5, 15, 0.05),
    lineGapSec: num('Pausa prima della battuta successiva (s)', 2.3, 0.5, 30, 0.05),
    cameoSec: num('Durata della battuta di un avatar (s)', 3.35, 0.5, 15, 0.05),
    cameoGapSec: num('Pausa dopo la battuta di un avatar (s)', 3.55, 0.5, 30, 0.05),
    cameoEvery: int('Un avatar ogni quante proteste', 3, 1, 20),
    hornScareSec: num('Per quanto il clacson fa spostare gli altri (s)', 1.6, 0, 10, 0.1),
    chatSec: num('Durata della risposta di un pedone (s)', 3.1, 0.5, 15, 0.1),
    chatEverySec: num('Pausa prima di poter riparlare con lo stesso pedone (s)', 4.4, 0.5, 60, 0.1),
  }).prefault({}).meta(title('Traffico e pedoni sulla mappa vettoriale')),
  sizes: z.object({
    player: size('La 500 di Luigi', 2.97, 1.32),
    car: size('Auto', 4.25, 1.78),
    police: size('Pattuglia', 4.45, 1.82),
    bus: size('Autobus', 10.8, 2.55),
    scooter: size('Motorini', 1.95, 0.82),
    person: size('Pedoni e vigili', 0.86, 0.69),
    walker: size('Luigi a piedi', 1.31, 1.04),
  }).prefault({}).meta(title('Dimensioni sulla mappa vettoriale')),
  police: z.object({
    wantedStars: int('Stelle da cui parte l’inseguimento', 2, 1, 10),
    maxStars: int('Stelle al massimo', 5, 1, 10),
    starDecaySec: num('Una stella si spegne dopo (s di guida pulita)', 9, 1, 120, 0.5),
    bumpStarSec: num('Pausa minima tra due stelle per urto (s)', 2, 0, 30, 0.1),
    patrolKmh: num('Pattuglia: andatura di partenza (km/h)', 38, 5, 200, 1),
    pursuitKmh: num('Pattuglia: andatura di crociera (km/h)', 52, 5, 200, 1),
    pursuitBoost: num('In inseguimento va più forte di (×)', 1.66, 1, 4, 0.01),
    dispatchSec: num('Ogni quanto può ripartire da fuori schermo (s)', 2.8, 0.5, 60, 0.1),
    sirenEverySec: num('Sirena: ogni quanto suona (s)', 2.2, 0.5, 30, 0.1),
    sirenRange: num('Sirena: fin dove si sente (unità mappa)', 225, 10, 3000, 5),
    wrongWayKmh: num('Contromano: conta sopra questa velocità (km/h)', 8, 0, 100, 1),
    wrongWayWarnSec: num('Contromano: avviso dopo (s)', 0.55, 0, 10, 0.05),
    wrongWayFineSec: num('Contromano: prima stella dopo (s)', 3, 0, 60, 0.5),
    wrongWayFineEverySec: num('Contromano: attesa in più per ogni stella successiva (s)', 4.5, 0, 60, 0.5),
    wrongWayFines: int('Contromano: stelle al massimo', 2, 0, 10),
    wardenSpeed: num('Vigile: fischia sopra questa frazione della velocità massima', 0.6, 0, 1, 0.05),
    wardenEverySec: num('Vigile: pausa tra due fischi (s)', 5, 0, 60, 0.5),
  }).prefault({}).meta(title('Stelle, pattuglia e vigili')),
  guidance: z.object({
    deadline: num('Il GPS prende il volante oltre questa frazione della durata prevista', 1.2, 1, 3, 0.05),
    arriveRadius: num('Zona d’arrivo: raggio (× larghezza della strada)', 1.28, 0.3, 6, 0.01),
    finishFrom: num('Avviso «zona di arrivo» da questo punto del percorso (0–1)', 0.91, 0, 1, 0.01),
    turnWarnSec: num('Curve: avviso con questo anticipo (s)', 3.35, 0, 20, 0.05),
    turnWarnMinM: num('Curve: avviso almeno da (m)', 10, 0, 500, 1),
    turnWarnMaxM: num('Curve: avviso al massimo da (m)', 48, 0, 500, 1),
    brakeKmh: num('Curve: invito a frenare sopra (km/h)', 51, 0, 200, 1),
    sharpBrakeKmh: num('Curve strette: invito a frenare sopra (km/h)', 39, 0, 200, 1),
    offRoadSec: num('Fuori strada: avviso dopo (s)', 0.2, 0, 10, 0.05),
    boundary: num('Fascia di confine in cui l’auto rallenta e torna indietro (unità mappa)', 44, 4, 400, 1),
    hereM: num('Sotto questa distanza l’avviso dice «qui» (m)', 4, 0, 100, 1),
    walkArriveM: num('A piedi: si è arrivati entro (m)', 1.45, 0.2, 20, 0.05),
    exitMaxKmh: num('Si può scendere sotto questa velocità (km/h)', 8, 0, 100, 1),
    reachM: num('Distanza per salire su un veicolo (m)', 3.05, 0.5, 20, 0.05),
    talkM: num('Distanza per parlare con un pedone (m)', 2.45, 0.5, 20, 0.05),
    noticeSec: num('Durata degli avvisi di urto, buca e vigile (s)', 2.1, 0.5, 15, 0.1),
  }).prefault({}).meta(title('Navigatore e arrivo')),
  roads: z.object({
    majorScale: num('Strade principali: larghezza rispetto alla cartografia (×)', 1.09, 0.5, 3, 0.01),
    majorMin: num('Strade principali: larghezza minima (unità mappa)', 10.8, 1, 60, 0.1),
    minorScale: num('Strade locali: larghezza rispetto alla cartografia (×)', 1.15, 0.5, 3, 0.01),
    minorMin: num('Strade locali: larghezza minima (unità mappa)', 5.9, 1, 60, 0.1),
    curb: num('Cordolo attorno alla carreggiata (unità mappa)', 1.15, 0, 10, 0.05),
  }).prefault({}).meta(title('Carreggiate della mappa vettoriale')),
  tyreMarks: z.object({
    seconds: num('Restano sull’asfalto per (s)', 14, 1, 120, 1),
    fadeSec: num('Sbiadiscono negli ultimi (s)', 5, 0.1, 120, 0.5),
    width: num('Larghezza', 3.5, 0.5, 20, 0.1),
  }).prefault({}).meta(title('Segni delle gomme')),
  sounds: z.object({
    engine: asset('Motore (ciclo continuo)').default('eur.engine'),
    skid: asset('Stridio delle gomme (ciclo continuo)').default('eur.skid'),
    horn: asset('Clacson').default('eur.horn'),
    impact: asset('Urto').default('eur.impact'),
    engineVolume: num('Motore: volume al minimo', 0.08, 0, 1, 0.01),
    engineRevVolume: num('Motore: volume in più alla massima velocità', 0.12, 0, 1, 0.01),
    skidVolume: num('Stridio: volume', 0.16, 0, 1, 0.01),
    hornVolume: num('Clacson: volume', 0.26, 0, 1, 0.01),
    impactVolume: num('Urto: volume', 0.34, 0, 1, 0.01),
  }).prefault({}).meta(title('Suoni della guida sulla mappa vettoriale')),
  textures: z.object({
    asphalt: asset('Grana dell’asfalto').default('eur.asphalt'),
    asphaltOpacity: num('Asfalto: intensità della grana', 0.42, 0, 1, 0.01),
    asphaltRepeat: num('Asfalto: grandezza del motivo (unità mappa)', 30, 1, 400, 1),
    grass: asset('Grana dell’erba').default('eur.grass'),
    grassOpacity: num('Erba: intensità della grana', 0.37, 0, 1, 0.01),
    grassRepeat: num('Erba: grandezza del motivo (unità mappa)', 38, 1, 400, 1),
    stone: asset('Grana di tetti e monumenti').default('eur.stone'),
    stoneOpacity: num('Tetti: intensità della grana', 0.34, 0, 1, 0.01),
    stoneRepeat: num('Tetti: grandezza del motivo (unità mappa)', 9, 1, 400, 1),
    walkHead: asset('Testa di Luigi in pianta').default('char.luigi.walk-head'),
  }).prefault({}).meta(title('Materiali e immagini della mappa vettoriale')),
});
export type City = z.infer<typeof City>;
/** Una città con tutti i valori predefiniti: serve ai moduli della guida usati senza contenuti (test, Studio). */
export const CITY_DEFAULTS = City.parse({ id: 'predefinita', title: '', background: '' });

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
/** Una scritta dell'interfaccia: il testo di partenza e, nello Studio, a cosa serve. Tra graffe i segnaposto ({n}, {nome}…). */
const label = (text: string, t: string) => z.string().default(text).meta(title(t));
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
      owned: z.string().default('Ne hai'), soldOut: z.string().default('Esaurito'), locked: z.string().default('Bloccato'), sell: z.string().default('Vendi'), exit: z.string().default('Esci'), enter: z.string().default('Entra'), aisle: z.string().default('Reparto'), wallet: z.string().default('Portafoglio'), fittedNow: z.string().default('Montato adesso'), empty: z.string().default('Posto libero'), price: z.string().default('Prezzo'), free: z.string().default('Gratis'), wear: z.string().default('Indossa'), unwear: z.string().default('Togli'), buyWear: z.string().default('Compra e indossa'), worn: z.string().default('Addosso'), wornNow: z.string().default('Addosso adesso'), must: z.string().default('Da indossare'), nothing: z.string().default('Niente'), credits: z.string().default('crediti'), discount: z.string().default('sui prezzi'), pickup: z.string().default('crediti alla guida'),
      offer: label('−{n}% {nome}', 'Sconto attivo, accanto al portafoglio ({n} = percentuale, {nome} = chi lo dà)'),
      discountChip: label('−{n}% {testo}', 'Etichetta «sconto» di un oggetto ({n} = percentuale, {testo} = «sui prezzi»)'),
      pickupChip: label('+{n}% {testo}', 'Etichetta «bonus raccolta» di un oggetto ({n} = percentuale, {testo} = «crediti alla guida»)'),
      scoreAfter: label('▸ {n}', 'Punteggio dell’auto dopo il montaggio ({n} = punti)'),
      zero: label('·', 'Segno per una prestazione a zero'),
      done: label('✓ {testo}', 'Oggetto già montato o indossato ({testo} = «Montato» o «Addosso»)'),
      stamp: label('✓', 'Timbro che compare dopo un acquisto'),
      lockedTag: label('🔒 {testo}', 'Tasto di un oggetto bloccato ({testo} = «Bloccato»)'),
      lock: label('🔒', 'Simbolo sull’immagine di un oggetto bloccato'),
      sellFor: label('{testo} +{n}', 'Tasto di vendita ({testo} = «Vendi», {n} = crediti restituiti)'),
      keySell: label('X', 'Nome mostrato del tasto per vendere (tastiera)'),
    }).prefault({}).meta(title('Scritte dei tasti')),
  }).prefault({}).meta(title('Negozi e garage: nomi e scritte')),
  trials: z.object({
    templates: z.object({
      versus: ref('layouts', 'Modello della presentazione (VS): scena con i posti di figure, nomi, titolo, VS, frase, scelta, pulsante').optional(),
      questions: ref('layouts', 'Modello delle domande: scena con i posti di intestazione, tempo, domanda, risposte, verdetto').optional(),
      interface: ref('layouts', 'Modello dell’interfaccia: dove stanno barra in alto, fumetto del dialogo, pannello del premio e sottotitoli').optional(),
      shop: ref('layouts', 'Modello del negozio: dove stanno insegna, portafoglio, vetrina, scaffale, scheda, comandi e uscita').optional(),
      radio: ref('layouts', 'Modello dell’autoradio: dove stanno la console e la riga dei comandi').optional(),
      gallery: ref('layouts', 'Modello del tributo: dove stanno la scheda dell’avatar, le frecce e la barra di avanzamento').optional(),
      title: ref('layouts', 'Modello della schermata iniziale: dove stanno titolo, sottotitolo, pulsanti e riga dei tasti').optional(),
      end: ref('layouts', 'Modello della fine: dove sta il pulsante «Ricomincia»').optional(),
    }).prefault({}).meta(title('Modelli delle schermate (si modificano in Figma, pagina «Modelli»)')),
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
      quote: label('«{testo}»', 'Battuta di presentazione dello sfidante ({testo} = la battuta)'),
      pick: label('Scegli chi sfidare', 'Sfidanti a scelta: invito a scegliere'),
      pickPrev: label('Sfidante precedente', 'Sfidanti a scelta: freccia indietro (per chi usa lo screen reader)'),
      pickNext: label('Sfidante successivo', 'Sfidanti a scelta: freccia avanti (per chi usa lo screen reader)'),
      liveDot: label('●', 'Pallino della sfida dal vivo'),
      liveBanner: label('{stato}: {nome} · {giocatore}', 'Sfida dal vivo attiva ({stato} = «Dal vivo», {nome} = sfidante, {giocatore} = «Giocatore 2»)'),
      p2Tag: label('{giocatore} · {nome}', 'Fascia dello sfidante in sala ({giocatore} = «Giocatore 2», {nome} = chi interpreta)'),
      tally: label('{a}–{b}', 'Punteggio a due ({a} = chi gioca, {b} = avversario)'),
      dash: label('–', 'Trattino tra i due punteggi delle domande dal vivo'),
      count: label('{testo} {n}/{totale}', 'Contatore delle domande ({testo} = «Domanda»)'),
      scoreOf: label('{n}/{totale} {testo}', 'Riepilogo delle domande ({testo} = «giuste»)'),
      meters: label('{n} m', 'Distacco in bici, in metri'),
      ahead: label('In testa', 'Bici: sei davanti'),
      behind: label('Dal primo', 'Bici: sei dietro'),
      level: label('Alla pari', 'Bici: siete appaiati'),
      kmh: label('km/h', 'Unità della velocità'),
      pedalBtn: label('Pedala', 'Bici: pulsante per pedalare'),
      onBeat: label('A ritmo ×{n}', 'Bici: pedalata a tempo ({n} = di fila)'),
      early: label('Troppo presto', 'Bici: pedalata in anticipo'),
      late: label('Troppo tardi', 'Bici: pedalata in ritardo'),
      beatHint: label('Premi nella zona verde', 'Bici: suggerimento sul ritmo'),
      alternate: label('Pedali alternati', 'Bici: suggerimento dei comandi'),
      ready: label('Pronto', 'Pugilato: difesa già scelta'),
      hit: label('A segno!', 'Pugilato: colpo andato a segno'),
      combo: label('×{n}', 'Pugilato: colpi di fila ({n} = quanti)'),
      dizzy: label('✦ ✦ ✦', 'Pugilato: stelline dell’avversario scoperto'),
      star: label('★', 'Pugilato: simbolo della stella'),
      heart: label('♥', 'Pugilato: simbolo del cuore'),
      ordinal: label('{n}°', 'Gran premio: posizione ({n} = numero)'),
      placeSummary: label('{n}° {testo}', 'Gran premio: riepilogo ({testo} = «posizione»)'),
      lapOf: label('{n}/{totale}', 'Gran premio: contagiri'),
      cornerSpeed: label('Velocità in curva', 'Gran premio: indicatore della velocità'),
      gatePit: label('P', 'Gran premio: cartello del pit stop'),
      gateAsk: label('?', 'Gran premio: cartello della domanda'),
      gateChicane: label('↝', 'Gran premio: cartello della chicane'),
      chicaneLeft: label('◀', 'Gran premio: freccia sinistra della chicane'),
      chicaneRight: label('▶', 'Gran premio: freccia destra della chicane'),
      keyPower: label('K', 'Pugilato: nome mostrato del tasto del colpo speciale (tastiera)'),
      keyP2Left: label('J', 'Sfidante in sala: nome mostrato del tasto sinistro (tastiera)'),
      keyP2Right: label('L', 'Sfidante in sala: nome mostrato del tasto destro (tastiera)'),
      keyP2Sprint: label('K', 'Sfidante in sala, bici: nome mostrato del tasto dello scatto (tastiera)'),
      keyP2Gas: label('I', 'Sfidante in sala, gran premio: nome mostrato del tasto del gas (tastiera)'),
      keyP2Brake: label('K', 'Sfidante in sala, gran premio: nome mostrato del tasto del freno (tastiera)'),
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
      band: label('FM', 'Banda (in alto e sul display senza frequenza)'),
      unit: label('MHz', 'Unità della frequenza'),
      off: label('Spenta', 'Nome sul display senza stazioni'),
      tune: label('Sintonizza', 'Suggerimento per cambiare stazione'),
      prev: label('Stazione precedente', 'Manopola sinistra (letta dagli screen reader)'),
      next: label('Stazione successiva', 'Manopola destra (letta dagli screen reader)'),
      prevIcon: label('‹', 'Simbolo della manopola sinistra'),
      nextIcon: label('›', 'Simbolo della manopola destra'),
      presets: label('Stazioni della radio', 'Fila dei tasti delle stazioni (letta dagli screen reader)'),
      prevKey: label('←', 'Nome mostrato del tasto per la stazione precedente (tastiera)'),
      nextKey: label('→', 'Nome mostrato del tasto per la stazione successiva (tastiera)'),
    }).prefault({}).meta(title('Scena dell’autoradio')),
    scenes: z.record(z.string(), z.string()).default({}).meta(title('Musica per tipo di scena (tipo → musica)')),
  }).prefault({}).meta(title('Audio')),
  ui: z.object({
    title: z.object({
      play: label('Gioca', 'Pulsante: si gioca'),
      show: label('Show', 'Pulsante: presentazione'),
      autoplay: label('Autoplay', 'Pulsante: va da sola'),
      resume: label('Continua', 'Pulsante: riprendi la partita salvata'),
      keys: label('H regia · P pausa · N salta · R ricomincia scena · M muto · F schermo intero · O autopilot', 'Riga dei tasti di regia'),
      invalid: label('Contenuti non validi', 'Titolo dell’elenco errori, se i contenuti non si possono caricare'),
    }).prefault({}).meta(title('Schermata iniziale')),
    common: z.object({
      next: label('Avanti', 'Pulsante per proseguire (quiz, puzzle, premi)'),
      confirm: label('Conferma', 'Pulsante per confermare (puzzle)'),
    }).prefault({}).meta(title('Comuni')),
    director: z.object({
      toggle: label('☰', 'Simbolo del pulsante che apre la regia'),
      toggleTip: label('Regia (H)', 'Suggerimento del pulsante che apre la regia'),
      paused: label('In pausa', 'Cartello a gioco fermo'),
      pause: label('⏸ Pausa', 'Pulsante: metti in pausa'),
      resume: label('▶ Riprendi', 'Pulsante: riprendi dalla pausa'),
      pauseTip: label('P', 'Suggerimento della pausa (tasto)'),
      skip: label('⏭ Salta', 'Pulsante: salta la scena'),
      skipTip: label('N', 'Suggerimento del salto (tasto)'),
      noSkip: label('Questa scena non si può saltare', 'Suggerimento quando la scena non si può saltare'),
      restart: label('↺ Scena', 'Pulsante: ricomincia la scena'),
      restartTip: label('R', 'Suggerimento del ricomincia scena (tasto)'),
      restartGame: label('⟲ Da capo', 'Pulsante: ricomincia il gioco'),
      sound: label('🔊 Audio', 'Pulsante dell’audio quando è acceso'),
      muted: label('🔇 Muto', 'Pulsante dell’audio quando è spento'),
      muteTip: label('M', 'Suggerimento dell’audio (tasto)'),
      fullscreen: label('⛶ Schermo', 'Pulsante: schermo intero'),
      fullscreenTip: label('F', 'Suggerimento dello schermo intero (tasto)'),
      autopilot: label('Autopilot', 'Pulsante: guida da sola'),
      autopilotTip: label('O', 'Suggerimento dell’autopilot (tasto)'),
      mode: label('Modalità', 'Suggerimento del menu delle modalità'),
      play: label('Play', 'Modalità: si gioca'),
      show: label('Show', 'Modalità: presentazione'),
      autoplay: label('Autoplay', 'Modalità: va da sola'),
      checkpoint: label('Checkpoint', 'Suggerimento del menu dei checkpoint'),
      checkpointItem: label('{n}. {scena}', 'Voce del menu dei checkpoint ({n} = numero, {scena} = titolo della scena)'),
      credits: label('Crediti EUR', 'Collegamento ai crediti della mappa'),
      timer: label('{trascorso} / {previsto}', 'Cronometro ({trascorso} = tempo passato, {previsto} = durata prevista)'),
    }).prefault({}).meta(title('Regia')),
    player: z.object({
      restart: label('Ricomincia', 'Pulsante della schermata finale'),
      mission: label('Missione {n} di {totale}', 'Cartello d’ingresso in missione'),
      missions: label('Missioni', 'Suggerimento dei pallini delle missioni'),
      credits: label('● {n}', 'Crediti in alto ({n} = quanti)'),
      xp: label('XP {n}', 'Esperienza in alto ({n} = quanta)'),
      bag: label('Zaino {n}', 'Zaino in alto ({n} = oggetti)'),
      home: label('⌂ {nome}', 'Casa comprata, in alto ({nome} = quale)'),
      missing: label('Scena «{scena}» inesistente.', 'Avviso quando manca una scena ({scena} = il suo ID)'),
    }).prefault({}).meta(title('Gioco: barra in alto, missioni, finale')),
    dialogue: z.object({
      next: label('▼', 'Segno «continua» nel fumetto'),
      cursor: label('▶', 'Cursore accanto alle scelte'),
      counter: label('{n}/{totale}', 'Contatore delle battute'),
      emotes: z.object({
        sorpresa: label('!', 'Sorpresa'), dubbio: label('?', 'Dubbio'), silenzio: label('…', 'Silenzio'), rabbia: label('💢', 'Rabbia'),
        sudore: label('💧', 'Sudore'), idea: label('💡', 'Idea'), musica: label('♪', 'Musica'),
      }).prefault({}).meta(title('Simboli sopra la testa')),
    }).prefault({}).meta(title('Dialoghi')),
    puzzle: z.object({
      orderHint: label('Tocca due tessere per scambiarle.', 'Suggerimento: ordinare'),
      matchHint: label('Tocca una voce a sinistra, poi il suo abbinamento.', 'Suggerimento: associare'),
      selectHint: label('Tocca tutte quelle giuste.', 'Suggerimento: selezionare'),
      unpaired: label('?', 'Segno di una voce non ancora abbinata'),
    }).prefault({}).meta(title('Puzzle')),
    reward: z.object({
      credits: label('{n} crediti', 'Crediti guadagnati o spesi ({n} = quanti, col segno)'),
      xp: label('{n} XP', 'Esperienza guadagnata ({n} = quanta, col segno)'),
      addItem: label('Ottieni: {oggetto}', 'Oggetto ricevuto'),
      removeItem: label('Perdi: {oggetto}', 'Oggetto perso'),
      installPart: label('Montato: {oggetto}', 'Ricambio montato'),
      wear: label('Addosso: {oggetto}', 'Capo indossato'),
      unwear: label('Tolto: {oggetto}', 'Capo tolto'),
      mission: label('Missione completata: {missione}', 'Missione completata'),
    }).prefault({}).meta(title('Premi: elenco degli effetti')),
    gallery: z.object({
      back: label('Indietro', 'Pulsante indietro (letto dagli screen reader)'),
      next: label('Avanti', 'Pulsante avanti (letto dagli screen reader)'),
      backIcon: label('◀', 'Simbolo del pulsante indietro'),
      nextIcon: label('▶', 'Simbolo del pulsante avanti'),
    }).prefault({}).meta(title('Galleria')),
    pad: z.object({
      glyphs: z.object({
        a: label('A', 'A'), b: label('B', 'B'), x: label('X', 'X'), y: label('Y', 'Y'),
        lb: label('LB', 'Dorsale sinistro'), rb: label('RB', 'Dorsale destro'), lt: label('LT', 'Grilletto sinistro'), rt: label('RT', 'Grilletto destro'),
        select: label('⧉', 'Select'), start: label('☰', 'Start'), l3: label('L3', 'Levetta sinistra premuta'), r3: label('R3', 'Levetta destra premuta'),
        up: label('▲', 'Croce: su'), down: label('▼', 'Croce: giù'), left: label('◀', 'Croce: sinistra'), right: label('▶', 'Croce: destra'),
      }).prefault({}).meta(title('Simboli dei pulsanti del joypad')),
      enter: label('Invio', 'Tastiera: Invio'),
      space: label('Spazio', 'Tastiera: barra spaziatrice'),
      esc: label('Esc', 'Tastiera: Esc'),
      tab: label('Tab', 'Tastiera: Tab'),
      up: label('▲', 'Tastiera: freccia su'),
      down: label('▼', 'Tastiera: freccia giù'),
      left: label('◀', 'Tastiera: freccia sinistra'),
      right: label('▶', 'Tastiera: freccia destra'),
      leftRight: label('◀ ▶', 'Tastiera: frecce sinistra e destra insieme'),
    }).prefault({}).meta(title('Nomi dei tasti e dei pulsanti nei suggerimenti')),
    stage: z.object({
      noAsset: label('nessun asset', 'Riquadro di un’immagine senza asset'),
    }).prefault({}).meta(title('Palco')),
  }).prefault({}).meta(title('Scritte dell’interfaccia')),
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
  localOnly: z.boolean().default(false).meta(title('Solo in sala: il file non si può ripubblicare online (nelle copie pubbliche suona la musica di riserva)')),
  fallback: ref('music', 'Musica di riserva (per le copie pubbliche o se il file manca)').optional(),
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
