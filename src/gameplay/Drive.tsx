/** Guida assistita su spline (Phaser). L'auto avanza sempre: l'arrivo è garantito. */
import Phaser from 'phaser';
import { useEffect, useRef, useState } from 'react';
import type { Project, Route } from '../../schemas';
import { activeTheme, assetUrl, hexToNumber, tokenColor } from '../render/theme';
import { poseOnRoute, sampleRoute } from './route';
import type { ModuleProps } from './types';

type Controls = { left: boolean; right: boolean; boost: boolean; paused: boolean; autopilot: boolean };
type Hooks = { onPickup: (credits: number, total: number) => void; onProgress: (p: number) => void; onArrive: () => void };

function createScene(project: Project, route: Route, controls: Controls, hooks: Hooks) {
  const theme = activeTheme(project);
  const samples = sampleRoute(route.points);
  const half = route.laneWidth / 2;
  return class DriveScene extends Phaser.Scene {
    car!: Phaser.GameObjects.Image; p = 0; offset = 0; total = 0; arrived = false;
    items: { at: number; offset: number; credits: number; img: Phaser.GameObjects.Image; taken: boolean }[] = [];
    preload() {
      for (const id of [route.background, route.vehicle, route.pickupAsset]) {
        const url = assetUrl(project, id); if (!url) continue;
        const a = project.manifest.assets[id];
        if (a.path.endsWith('.svg')) this.load.svg(id, url, { width: a.width, height: a.height }); else this.load.image(id, url);
      }
    }
    create() {
      const { width, height } = project.game.canvas;
      if (this.textures.exists(route.background)) this.add.image(width / 2, height / 2, route.background).setDisplaySize(width, height);
      const g = this.add.graphics(); const pts = samples.map((s) => new Phaser.Math.Vector2(s.x, s.y));
      g.lineStyle(route.laneWidth + 24, hexToNumber(tokenColor(theme, 'road')), 1).strokePoints(pts);
      g.lineStyle(6, hexToNumber(tokenColor(theme, 'roadLine')), 0.9);
      for (let i = 0; i < pts.length - 6; i += 12) g.lineBetween(pts[i].x, pts[i].y, pts[i + 5].x, pts[i + 5].y);
      const end = samples.at(-1)!; g.fillStyle(hexToNumber(tokenColor(theme, 'accent2')), 1).fillCircle(end.x, end.y, half);
      for (const pk of route.pickups) {
        const pos = poseOnRoute(samples, pk.at, pk.offset * half * 0.8);
        const img = this.add.image(pos.x, pos.y, route.pickupAsset).setDisplaySize(54, 54);
        this.items.push({ ...pk, img, taken: false });
      }
      const a = project.manifest.assets[route.vehicle]; const h = route.laneWidth * 0.8;
      this.car = this.add.image(0, 0, route.vehicle).setDisplaySize(a ? (h * a.width) / a.height : h * 0.6, h);
      this.place();
    }
    place() { const pos = poseOnRoute(samples, this.p, this.offset * half * 0.8); this.car.setPosition(pos.x, pos.y).setRotation(pos.angle + Math.PI / 2); }
    update(_: number, deltaMs: number) {
      if (controls.paused || this.arrived) return;
      const dt = Math.min(0.1, deltaMs / 1000);
      const next = this.items.find((i) => !i.taken && i.at > this.p);
      let steer = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
      if (controls.autopilot && steer === 0) steer = Math.max(-1, Math.min(1, ((next?.offset ?? 0) - this.offset) * 6));
      this.offset = Math.max(-1, Math.min(1, this.offset + steer * 2.2 * dt));
      this.p += (dt / route.durationSec) * (controls.boost ? 1.7 : 1); // mai fermi: arrivo garantito
      for (const i of this.items) if (!i.taken && Math.abs(i.at - this.p) < 0.014 && Math.abs(i.offset - this.offset) < 0.5) {
        i.taken = true; this.total += i.credits; hooks.onPickup(i.credits, this.total);
        this.tweens.add({ targets: i.img, scale: i.img.scale * 2, alpha: 0, duration: 250 });
      }
      this.place(); hooks.onProgress(Math.min(1, this.p));
      if (this.p >= 1) { this.arrived = true; hooks.onArrive(); }
    }
  };
}

export function Drive({ project, node, complete, paused, autopilot, auto }: ModuleProps) {
  const route = project.routes[node.content!];
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls>({ left: false, right: false, boost: false, paused, autopilot: autopilot || auto });
  const [credits, setCredits] = useState(0);
  const [progress, setProgress] = useState(0);
  const done = useRef(complete); done.current = complete;
  controls.current.paused = paused; controls.current.autopilot = autopilot || auto;

  useEffect(() => {
    let total = 0, shown = -1;
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, width: project.game.canvas.width, height: project.game.canvas.height,
      backgroundColor: tokenColor(activeTheme(project), 'bg'), banner: false, audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE }, input: { keyboard: false, mouse: false, touch: false },
      scene: createScene(project, route, controls.current, {
        onPickup: (_, t) => { total = t; setCredits(t); },
        onProgress: (p) => { const r = Math.round(p * 100); if (r !== shown) { shown = r; setProgress(p); } },
        onArrive: () => done.current('arrived', total ? [{ type: 'addCredits', amount: total }] : []),
      }),
    });
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const c = controls.current;
      if (e.key === 'ArrowLeft' || e.key === 'a') c.left = down;
      else if (e.key === 'ArrowRight' || e.key === 'd') c.right = down;
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') c.boost = down;
      else return;
      e.preventDefault();
    };
    const kd = key(true), ku = key(false);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); game.destroy(true); };
  }, [route]);

  const hold = (k: 'left' | 'right' | 'boost') => ({
    onPointerDown: () => { controls.current[k] = true; }, onPointerUp: () => { controls.current[k] = false; }, onPointerLeave: () => { controls.current[k] = false; },
  });
  return (
    <div className="stage drive" data-testid="drive">
      <div ref={host} className="phaser-host" />
      <div className="drive-hud">
        <b>{route.title}</b>
        <div className="bar"><i style={{ width: `${progress * 100}%` }} /></div>
        <span data-testid="drive-credits">+{credits} crediti</span>
      </div>
      <div className="drive-pad">
        <button {...hold('left')} aria-label="Sinistra">◀</button>
        <button {...hold('boost')} aria-label="Accelera">▲</button>
        <button {...hold('right')} aria-label="Destra">▶</button>
      </div>
    </div>
  );
}
