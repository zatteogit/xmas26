import type Phaser from 'phaser';
import { ROAD } from './city';

type Point = { x: number; y: number };
type Mark = { a: Point; b: Point; strength: number; at: number };

/** Durata, larghezza e colore dei segni: contenuti della città. */
export type TyreMarkStyle = { seconds: number; fadeSec: number; width: number; color: number };

export class TyreMarks {
  constructor(private style: TyreMarkStyle) {}
  private marks: Mark[] = [];
  private previous: (Point | undefined)[] = [];

  breakTrail() { this.previous = []; }

  update(g: Phaser.GameObjects.Graphics, x: number, y: number, heading: number, scale: number, axle: number, halfTrack: number, amount: number, clock: number, under: (x: number, y: number) => number) {
    const fx = Math.cos(heading), fy = Math.sin(heading);
    [-1, 1].forEach((side, i) => {
      const px = x - fx * axle - fy * side * halfTrack;
      const py = y - fy * axle + fx * side * halfTrack;
      if (amount < .08 || under(px, py) !== ROAD) {
        this.previous[i] = undefined;
        return;
      }
      const old = this.previous[i], here = { x: px, y: py };
      const length = old ? Math.hypot(px - old.x, py - old.y) : Infinity;
      if (old && length < 1.8 * scale) return;
      this.previous[i] = here;
      if (old && length < 100 * scale && under((px+old.x)/2, (py+old.y)/2) === ROAD) {
        this.marks.push({ a: old, b: here, strength: amount, at: clock });
      }
    });
    this.render(g, scale, clock);
  }

  render(g: Phaser.GameObjects.Graphics, scale: number, clock: number) {
    const { seconds, fadeSec, width, color } = this.style;
    this.marks = this.marks.slice(-360).filter(mark => clock - mark.at < seconds);
    g.clear();
    for (const { a, b, strength, at } of this.marks) {
      const fade = Math.min(1, (at + seconds - clock) / fadeSec);
      g.lineStyle((width + strength * 1.5) * scale, color, fade * (.2 + .43 * strength)).lineBetween(a.x, a.y, b.x, b.y);
    }
  }
}
