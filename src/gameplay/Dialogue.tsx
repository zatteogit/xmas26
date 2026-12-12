import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Character, DialogueLine, Effect, Project } from '../../schemas';
import { Stage } from '../render/Stage';
import { uiPlace } from '../render/slots';
import { assetUrl } from '../render/theme';
import { Hat, figureOf, type Wear } from '../render/look';
import { useStore } from 'zustand';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx, voice, voicePitch } from '../ui/audio';
import { fill } from '../ui/pad';
import { useClock } from './useClock';
import { parseRich, runs, typeTimes } from './richText';

/** Posa richiesta, altrimenti quella predefinita: le varianti del cast non sono complete. */
export const poseAsset = (ch: Character | undefined, pose?: string) => ch && (ch.poses[pose ?? ''] ?? ch.poses[ch.defaultPose]);

/** Una battuta della conversazione. La scena «scelta» usa lo stesso palco: lì chi chiede può mancare. */
export type Line = Omit<DialogueLine, 'speaker'> & { speaker?: string; replyMs?: number };
type Side = 'left' | 'right';
const aura = (ch?: Character) => (ch?.color ? { '--aura': ch.color } as CSSProperties : undefined);

/** Figura in scena. Al cambio di posa quella vecchia sfuma sotto mentre la nuova entra col movimento scelto. */
/** Dove sta in piedi chi parla da un lato, nel campo lungo: lo dice il segno a terra messo nel layout dallo Studio. */
function markOf(project: Project, layoutId: string | undefined, side: Side): CSSProperties | undefined {
  const el = project.layouts[layoutId ?? '']?.elements.find((e) => e.role === (side === 'left' ? 'dialogo-sinistra' : 'dialogo-destra'));
  if (!el) return undefined;
  const { width, height } = project.game.canvas, feet = el.y + (1 - el.anchorY) * el.height;
  return { '--mark-x': `${(el.x / width) * 100}%`, '--mark-b': `${height - feet}px`, '--mark-h': `${el.height}px` } as CSSProperties;
}

function Actor({ project, ch, pose, side, active, talking, enter, emote, wear, mark }: { project: Project; ch?: Character; pose?: string; side: Side; active: boolean; talking: boolean; enter: string; emote?: string; wear?: Wear; mark?: CSSProperties }) {
  const fig = figureOf(project, wear, ch, pose), src = fig.src;
  const seen = useRef(src); const [prev, setPrev] = useState<string>();
  if (seen.current !== src) { setPrev(seen.current); seen.current = src; }
  if (!src) return null;
  return (
    <div className={`actor ${side} ${active ? 'active' : ''} ${talking ? 'talking' : ''}`} style={{ ...aura(ch), ...mark }} data-testid={`actor-${side}`}>
      {prev && <span key={`out-${prev}`} className="pose out"><img src={prev} alt="" draggable={false} /></span>}
      <span key={src} className={`pose in-${prev ? enter : 'primo'}`}><img src={src} alt={ch?.name ?? ''} draggable={false} /><Hat fig={fig} /></span>
      {emote && <span key={emote + src} className="emote">{(project.game.ui.dialogue.emotes as Record<string, string>)[emote]}</span>}
    </div>
  );
}

/** Vignetta di taglio sul viso, come nei fumetti: una fascia obliqua col volto ingrandito. */
function CutIn({ project, ch, pose, side, half }: { project: Project; ch?: Character; pose?: string; side: Side; half?: boolean }) {
  const src = assetUrl(project, poseAsset(ch, pose));
  if (!src || !ch) return null;
  return <div className={`cutin ${side} ${half ? 'half' : ''}`} style={{ ...aura(ch), '--face': ch.face } as CSSProperties}><i><img src={src} alt="" draggable={false} /></i></div>;
}

type Props = Pick<ModuleProps, 'project' | 'auto' | 'paused'> & {
  layoutId?: string; lines: Line[]; fallback?: string; counter?: boolean; wear?: Wear;
  /** Battuta da cui partire (per l'anteprima di una vignetta: «?from=<scena>&line=<id>»). */
  start?: number;
  onPick?: (optionId: string) => void;
  onDone: (outcome: string | undefined, effects: Effect[]) => void;
};

/** Conversazione a battute con regia per battuta (piano, cambio di posa, effetto) e scelte del giocatore. */
export function Conversation({ project, layoutId, lines, fallback, counter = true, auto, paused, onPick, onDone, wear, start = 0 }: Props) {
  const cfg = project.game.dialogue, T = project.game.ui.dialogue;
  // Partendo da una battuta, la strada fin lì è quella in ordine: ogni lato mostra chi ci ha parlato per ultimo.
  const [path, setPath] = useState(() => Array.from({ length: start + 1 }, (_, k) => k));
  const i = path.at(-1)!, line = lines[i];
  const [picked, setPicked] = useState<string>();
  const [cursor, setCursor] = useState(0);
  const [skipped, setSkipped] = useState('');
  const spent = useRef<{ outcome?: string; effects: Effect[] }>({ effects: [] });
  const option = line?.options.find((o) => o.id === picked);
  const replying = !!option, key = `${path.length}:${replying}`;
  const t = useClock(paused, key);
  const text = replying ? option.reply : line?.text ?? '';
  const glyphs = useMemo(() => parseRich(text), [text]);
  const times = useMemo(() => typeTimes(glyphs, cfg.speed, cfg.pauseMs), [glyphs, cfg.speed, cfg.pauseMs]);
  // Il testo si scrive da solo; in pausa (e nello Studio) è subito intero.
  let typed = 0; while (typed < times.length && times[typed] <= t) typed++;
  const full = paused || skipped === key || typed >= glyphs.length;
  const choosing = !!line && line.options.length > 0 && !replying && full;

  const go = (target?: string) => {
    const at = target ? lines.findIndex((l) => l.id === target) : -1, next = at >= 0 ? at : i + 1;
    setPicked(undefined); setCursor(0);
    if (next < lines.length) setPath([...path, next]); else onDone(spent.current.outcome, spent.current.effects);
  };
  const pick = (id: string) => {
    const o = line.options.find((x) => x.id === id); if (!o || replying) return;
    sfx('click'); spent.current = { outcome: o.id, effects: [...spent.current.effects, ...o.effects] }; onPick?.(o.id);
    if (o.reply) setPicked(o.id); else go(o.goto ?? line.next);
  };
  const next = () => {
    if (choosing) return;
    sfx('click');
    if (!full) setSkipped(key); else go(replying ? option.goto ?? line.next : line.next);
  };
  const fired = useRef('');
  useEffect(() => {
    if (!auto || !line || fired.current === key) return;
    const wait = replying ? line.replyMs ?? Math.max(1800, glyphs.length * 60 + 900) : line.durationMs;
    if (t < wait) return;
    fired.current = key;
    if (replying || !line.options.length) go(replying ? option.goto ?? line.next : line.next);
    else pick((line.options.find((o) => o.id === fallback) ?? line.options[0]).id);
  });
  useKey((e) => {
    const n = Number(e.key);
    if (choosing && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); sfx('click'); setCursor((cursor + (e.key === 'ArrowDown' ? 1 : line.options.length - 1)) % line.options.length); }
    else if (choosing && n >= 1 && n <= line.options.length) pick(line.options[n - 1].id);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choosing ? pick(line.options[cursor].id) : next(); }
  });
  const speaker = line?.speaker ? project.characters[line.speaker] : undefined;
  // Voce: una nota ogni tre lettere mentre il testo si scrive.
  const beat = full || !line ? -1 : Math.floor(typed / 3);
  useEffect(() => { if (beat >= 0 && speaker && project.game.audio.voices && /\p{L}/u.test(glyphs[typed]?.ch ?? '')) voice(voicePitch(line!.speaker!, speaker.voice)); }, [beat]);
  if (!line) return null;

  const shot = line.shot ?? cfg.shot, enter = line.enter ?? cfg.enter;
  // Ogni lato mostra chi ha parlato per ultimo da quella parte; chi deve ancora parlare è già in scena.
  const last = (side: Side) => path.map((p) => lines[p]).findLast((l) => l.side === side && l.speaker) ?? lines.find((l) => l.side === side && l.speaker);
  // Chi gioca è sempre in scena: se dall'altro lato non ha ancora parlato nessuno, ascolta da lì. Mentre sceglie prende la posa della scelta.
  const player = project.game.player, stand: Line | undefined = player && player !== line.speaker ? { ...line, id: '@player', speaker: player, side: line.side === 'left' ? 'right' : 'left', pose: undefined, options: [] } : undefined;
  const playerPose = choosing ? line.options[cursor]?.pose : replying ? option.pose : undefined;
  const figure = (side: Side) => last(side) ?? (stand?.side === side ? stand : undefined);
  const poseOf = (l: Line) => (l === line && replying ? option.replyPose ?? l.pose : l.speaker === player && l !== line && playerPose ? playerPose : l.pose);
  const other = figure(line.side === 'left' ? 'right' : 'left');
  return (
    <Stage project={project} layoutId={layoutId} className={`closeup vn shot-${shot} speak-${line.side} ${line.fx === 'shock' ? 'shaken' : ''}`}>
      {line.fx !== 'nessuno' && <div key={`fx-${key}`} className={`fx fx-${line.fx}`} style={aura(speaker)} />}
      {(['left', 'right'] as const).map((side) => { const l = figure(side); return l && <Actor key={side} wear={wear} mark={markOf(project, layoutId, side)} project={project} ch={project.characters[l.speaker!]} pose={poseOf(l)} side={side} enter={enter} active={l === line || (choosing && l.speaker === player)} talking={l === line && !full} emote={l === line && !replying && line.emote !== 'nessuna' ? line.emote : undefined} />; })}
      {shot === 'dettaglio' && <CutIn key={`cut-${key}`} project={project} ch={speaker} pose={poseOf(line)} side={line.side} />}
      {shot === 'confronto' && <div key={`duel-${key}`} className="duel">
        <CutIn project={project} ch={speaker} pose={poseOf(line)} side={line.side} half />
        {other && <CutIn project={project} ch={project.characters[other.speaker!]} pose={poseOf(other)} side={other.side} half />}
      </div>}
      <div className="vn-dock" style={uiPlace(project, 'fumetto')}>
        <button key={`box-${line.side}-${line.tone}`} className={`vn-box ${line.side} tone-${line.tone}`} style={aura(speaker)} onClick={next} data-testid={replying ? 'choice-continue' : 'dialogue-next'}>
          {speaker && <b className="nameplate">{speaker.name}{speaker.role && <small>{speaker.role}</small>}</b>}
          <span className="vn-text" data-testid={replying ? 'choice-reply' : 'dialogue-line'}>
            {runs(glyphs, full ? glyphs.length : typed).map((r) => r.kind === 'wave' && !r.hidden
              ? [...r.text].map((ch, n) => <span key={`${r.start}-${n}`} className="g-wave" style={{ animationDelay: `${-n * 70}ms` }}>{ch}</span>)
              : <span key={`${r.start}${r.hidden}`} className={`${r.kind ? `g-${r.kind}` : ''} ${r.hidden ? 'g-hidden' : ''}`}>{r.text}</span>)}
          </span>
          {counter && <span className="vn-count">{fill(T.counter, { n: i + 1, totale: lines.length })}</span>}
          {!choosing && <span className={`vn-next ${full ? 'ready' : ''}`}>{T.next}</span>}
        </button>
        {choosing && <div className={`vn-choices ${line.side}`} data-testid="choice">
        {line.options.map((o, n) => <button key={o.id} className={`vn-choice ${n === cursor ? 'on' : ''}`} style={{ '--n': n } as CSSProperties} onPointerEnter={() => setCursor(n)} onClick={() => pick(o.id)} data-testid={`choice-${o.id}`}><i>{T.cursor}</i>{o.text}</button>)}
        <small>{cfg.choiceHint}</small>
      </div>}
      </div>
    </Stage>
  );
}

// L'anteprima di una vignetta da Figma apre il gioco su quella battuta («?from=<scena>&line=<id o numero>»): vale solo per la prima visita della scena.
let previewUsed = false;
function previewStart(nodeId: string, lines: Line[]): number {
  const q = new URLSearchParams(location.search), id = q.get('line');
  if (previewUsed || !id || q.get('from') !== nodeId) return 0;
  previewUsed = true;
  // «line» è l'id della battuta o il suo numero (1 = la prima), come lo scrive il link della vignetta in Figma.
  const at = /^\d+$/.test(id) ? Number(id) - 1 : lines.findIndex((l) => l.id === id);
  return at >= 0 && at < lines.length ? at : 0;
}

export function Dialogue({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const wear = useStore(runner.store, (s) => s.game.wear), lines = project.dialogues[node.content!].lines;
  const [start] = useState(() => previewStart(node.id, lines));
  return <Conversation wear={wear} project={project} layoutId={node.layout} lines={lines} start={start} fallback={node.fallback} auto={auto} paused={paused} onDone={(outcome, effects) => complete(outcome, effects)} />;
}
