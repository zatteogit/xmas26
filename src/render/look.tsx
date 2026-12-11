/** Guardaroba: chi gioca compare con l'abito comprato e, sopra, il cappello.
 *  L'abito è una figura intera che prende il posto delle pose; il cappello si appoggia dove i contenuti dicono che sta la testa. */
import type { CSSProperties } from 'react';
import type { Character, Head, Item, Project } from '../../schemas';
import { assetUrl } from './theme';

export type Wear = Record<string, string> | undefined;
export type Figure = { src?: string; asset?: string; hat?: { src: string; style: CSSProperties } };

const worn = (project: Project, wear: Wear) => Object.values(wear ?? {}).map((id) => project.items[id]).filter((i): i is Item => !!i);

/** Come appare un personaggio adesso. `wear` vale solo per chi gioca (game.player). */
export function figureOf(project: Project, wear: Wear, ch: Character | undefined, pose?: string): Figure {
  if (!ch) return {};
  const mine = ch.id === project.game.player ? worn(project, wear) : [];
  const outfit = mine.find((i) => i.look);
  const key = pose && ch.poses[pose] ? pose : ch.defaultPose;
  const asset = outfit?.look ?? ch.poses[key];
  const head: Head | undefined = outfit ? outfit.head : ch.heads[key];
  const hatItem = mine.find((i) => i.overlay), hatSrc = assetUrl(project, hatItem?.overlay);
  const fig: Figure = { src: assetUrl(project, asset), asset };
  const a = project.manifest.assets[asset ?? ''], h = project.manifest.assets[hatItem?.overlay ?? ''];
  if (hatItem && hatSrc && head && a && h) {
    // Tutto in frazioni della figura: così il cappello resta al suo posto a qualsiasi grandezza.
    const f = hatItem.fit, w = head.w * f.scale, hh = (w * a.width * (h.height / h.width)) / a.height;
    const left = head.x + head.w * f.shift - w / 2, top = head.y - hh * f.lift;
    fig.hat = { src: hatSrc, style: { aspectRatio: `${h.width} / ${h.height}`, left: `${left * 100}%`, top: `${top * 100}%`, width: `${w * 100}%`, transformOrigin: `${((0.5 - left) / w) * 100}% ${((1 - top) / hh) * 100}%` } };
  }
  return fig;
}

/** Il cappello, da mettere nello stesso contenitore dell'immagine della figura (che deve avere `position: relative` o assoluta). */
export function Hat({ fig }: { fig: Figure }) {
  return fig.hat ? <span className="hat" style={{ ...fig.hat.style, backgroundImage: `url("${fig.hat.src}")` }} /> : null;
}
/** Figura completa in un colpo: immagine più cappello. */
export function Dressed({ fig, className, alt = '' }: { fig: Figure; className?: string; alt?: string }) {
  if (!fig.src) return null;
  return <span className={`dressed ${className ?? ''}`}><img src={fig.src} alt={alt} draggable={false} /><Hat fig={fig} /></span>;
}
