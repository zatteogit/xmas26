import type { CarStat, Project, Trial } from '../../../schemas';

/** Una fase di una prova (domande, bici, pugilato). Chiama `finish` una volta sola. */
export type StageProps = {
  project: Project; trial: Trial; auto: boolean; paused: boolean;
  /** Cambia a ogni visita: serve a pescare le domande. */
  seed: number;
  /** Tempo a disposizione della fase in Autoplay (ms). */
  slotMs: number;
  /** Sfida dal vivo: l'avversario lo muove una persona in sala (secondo joypad o tastiera). */
  live: boolean;
  /** L'auto di chi gioca com'è uscita dal garage: colore e ricambi contano anche in gara. */
  car: { paint?: string; mods: Record<CarStat, number> };
  finish: (won: boolean, summary: string) => void;
};
