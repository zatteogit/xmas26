import { useEffect, useRef, useState } from 'react';
import type { Character, Project } from '../../schemas';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx } from '../ui/sfx';
import { useClock } from './useClock';

/** Posa richiesta, altrimenti quella predefinita: le varianti del cast non sono complete. */
export const poseAsset = (ch: Character | undefined, pose?: string) => ch && (ch.poses[pose ?? ''] ?? ch.poses[ch.defaultPose]);

function Actor({ project, ch, pose, side, active }: { project: Project; ch?: Character; pose?: string; side: 'left' | 'right'; active: boolean }) {
  const src = assetUrl(project, poseAsset(ch, pose));
  return src ? <img className={`actor ${side} ${active ? 'active' : ''}`} src={src} alt={ch?.name ?? ''} draggable={false} /> : null;
}

export function Dialogue({ project, node, complete, auto, paused }: ModuleProps) {
  const dialogue = project.dialogues[node.content!];
  const [i, setI] = useState(0);
  const line = dialogue.lines[i];
  const t = useClock(paused, i);
  const [shownAll, setShownAll] = useState(-1);
  // Il testo si scrive da solo; in pausa (e nello Studio) è subito intero.
  const typed = line ? Math.floor(t * 0.05) : 0;
  const full = paused || shownAll === i || typed >= (line?.text.length ?? 0);
  const advance = () => (i + 1 < dialogue.lines.length ? setI(i + 1) : complete());
  const next = () => { sfx('click'); full ? advance() : setShownAll(i); };
  const advanced = useRef(-1);
  useEffect(() => { if (auto && line && t >= line.durationMs && advanced.current !== i) { advanced.current = i; advance(); } });
  useKey((e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } });
  if (!line) return null;
  // Ogni lato mostra l'ultimo personaggio che ha parlato da quella parte.
  const last = (side: 'left' | 'right') => dialogue.lines.slice(0, i + 1).findLast((l) => l.side === side);
  const speaker = project.characters[line.speaker];
  return (
    <Stage project={project} layoutId={node.layout}>
      {(['left', 'right'] as const).map((side) => { const l = last(side); return l && <Actor key={side} project={project} ch={project.characters[l.speaker]} pose={l.pose} side={side} active={l === line} />; })}
      <button className={`dialogue-box ${line.side}`} onClick={next} data-testid="dialogue-next">
        {speaker && <img className="portrait" src={assetUrl(project, speaker.avatar)} alt="" />}
        <span className="dialogue-text"><b>{speaker?.name ?? line.speaker}</b><span data-testid="dialogue-line">{full ? line.text : line.text.slice(0, typed)}</span></span>
        <span className={`hint ${full ? 'ready' : ''}`}>{i + 1}/{dialogue.lines.length} ▸</span>
      </button>
    </Stage>
  );
}
