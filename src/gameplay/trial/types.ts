import type { Project, Trial } from '../../../schemas';

/** Una fase di una prova (domande, bici, pugilato). Chiama `finish` una volta sola. */
export type StageProps = {
  project: Project; trial: Trial; auto: boolean; paused: boolean;
  /** Cambia a ogni visita: serve a pescare le domande. */
  seed: number;
  /** Tempo a disposizione della fase in Autoplay (ms). */
  slotMs: number;
  finish: (won: boolean, summary: string) => void;
};
