/** Guida libera in città, vista dall'alto (Phaser). Il GPS indica la strada; se serve prende il volante: l'arrivo è garantito. */
import Phaser from 'phaser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { time } from '../engine/time';
import { sfx } from '../ui/sfx';
import type { Project, Route } from '../../schemas';
import { activeTheme, assetUrl, hexToNumber, tokenColor } from '../render/theme';
import { buildCity, hitRect, nearestIndex, rng, type World } from './city';
import { poseOnRoute } from './route';
import type { ModuleProps } from './types';

type Controls = { left: boolean; right: boolean; gas: boolean; brake: boolean; handbrake: boolean; paused: boolean; autopilot: boolean; timed: boolean };
type Telemetry = { x: number; y: number; kmh: number; progress: number; meters: number; towing: boolean };
type Hooks = { onPickup: (gain: number, total: number, combo: number) => void; onMove: (t: Telemetry) => void; onBump: () => void; onArrive: () => void };

// Guida: valori in pixel mondo al secondo. Un'auto è lunga circa 130 px.
const ACCEL = 720, BRAKE = 1300, REVERSE = 260, TOP = 780, TOP_GRASS = 360, STEER = 2.7, GRIP = 7, GRIP_GRASS = 3.5, GRIP_HANDBRAKE = 1.3, RADIUS = 44;
/** Oltre questa frazione della durata prevista il GPS porta a destinazione comunque. */
const DEADLINE = 1.2;

function createScene(project: Project, route: Route, city: World, controls: Controls, hooks: Hooks) {
  const theme = activeTheme(project);
  const col = (name: string, fallback: string) => hexToNumber(tokenColor(theme, name, fallback));
  const { main, roadWidth } = city; const last = main.length - 1; const end = main[last];
  return class DriveScene extends Phaser.Scene {
    car!: Phaser.GameObjects.Image; gps!: Phaser.GameObjects.Graphics; skid!: Phaser.GameObjects.Graphics; beacon!: Phaser.GameObjects.Arc;
    x = main[0].x; y = main[0].y; heading = 0; vx = 0; vy = 0;
    index = 0; elapsed = 0; total = 0; combo = 0; arrived = false; skids = 0; tick = 0; lastBump = 0; clock = 0;
    /** Guida sui binari del GPS: autopilota, oppure traino quando il tempo stringe. */
    rail = false; towing = false; p = 0; lateral = 0; blend = 1; from = { x: 0, y: 0, h: 0 };
    items: { index: number; x: number; y: number; offset: number; credits: number; img: Phaser.GameObjects.Image; taken: boolean; missed: boolean }[] = [];
    npcs: { road: number; d: number; len: number; dir: 1 | -1; speed: number; x: number; y: number; img: Phaser.GameObjects.Image }[] = [];

    preload() {
      for (const id of [route.vehicle, route.pickupAsset, ...city.landmarks.flatMap((l) => (l.image ? [l.image] : []))]) {
        const url = assetUrl(project, id); if (!url) continue;
        const a = project.manifest.assets[id];
        if (a.path.endsWith('.svg')) this.load.svg(id, url, { width: a.width, height: a.height }); else this.load.image(id, url);
      }
    }

    create() {
      const g = this.add.graphics();
      g.fillStyle(col('grass', '#2f6f5e'), 1).fillRect(-3000, -3000, city.width + 6000, city.height + 6000); // prato oltre i confini: la camera non si blocca ai bordi
      const fills = { water: col('water', '#6fb7d9'), park: col('park', '#6aa86f'), plaza: col('sidewalk', '#cfc8b8') };
      for (const a of city.areas) g.fillStyle(fills[a.kind], 1).fillPoints(a.points.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
      const stroke = (width: number, color: number, alpha = 1) => { g.lineStyle(width, color, alpha); for (const r of city.roads) g.strokePoints(r.map((p) => new Phaser.Math.Vector2(p.x, p.y)), false, false); };
      stroke(roadWidth + 68, col('sidewalk', '#b9b3c9')); stroke(roadWidth, col('road', '#3b3350'));
      // Giunzioni tonde: senza, gli incroci e le curve mostrano spigoli vuoti.
      g.fillStyle(col('road', '#3b3350'), 1); for (const r of city.roads) for (const p of [r[0], r.at(-1)!]) g.fillCircle(p.x, p.y, roadWidth / 2);
      g.lineStyle(7, col('roadLine', '#ffd23f'), 0.75);
      for (const r of city.roads) for (let i = 0; i < r.length - 1; i++) {
        const a = r[i], b = r[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / (len || 1), uy = (b.y - a.y) / (len || 1);
        if (len < 60) { if (i % 6 < 3) g.lineBetween(a.x, a.y, b.x, b.y); continue; }
        for (let d = 30; d + 50 < len; d += 120) g.lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * (d + 50), a.y + uy * (d + 50));
      }
      this.skid = this.add.graphics(); this.gps = this.add.graphics();
      // Destinazione: piazzola, faro pulsante e nome.
      this.add.circle(end.x, end.y, roadWidth * 0.75, col('accent2', '#ffd23f'), 0.3);
      this.beacon = this.add.circle(end.x, end.y, roadWidth * 0.5).setStrokeStyle(12, col('accent2', '#ffd23f'), 1);
      this.tweens.add({ targets: this.beacon, scale: 1.7, alpha: 0, duration: 1100, repeat: -1 });

      for (const pk of route.pickups) {
        const index = Math.round(pk.at * last), pos = poseOnRoute(main, pk.at, pk.offset * roadWidth * 0.28);
        this.items.push({ index, x: pos.x, y: pos.y, offset: pk.offset, credits: pk.credits, img: this.add.image(pos.x, pos.y, route.pickupAsset).setDisplaySize(72, 72), taken: false, missed: false });
      }
      for (const i of this.items) this.tweens.add({ targets: i.img, scale: i.img.scale * 1.15, duration: 500, yoyo: true, repeat: -1 });

      const shadow = this.add.graphics(); shadow.fillStyle(0x000000, 0.28);
      for (const b of city.buildings) shadow.fillRect(b.x + 16, b.y + 20, b.w, b.h);

      // Sagoma delle auto del traffico: bianca, colorata poi con una tinta diversa per ciascuna.
      const shape = this.make.graphics({}, false); shape.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, 128, 70, 20); shape.fillStyle(0x222233, 1).fillRoundedRect(26, 9, 26, 52, 7).fillRoundedRect(84, 11, 20, 48, 7);
      shape.generateTexture('npc', 128, 70); shape.destroy();
      // Traffico: auto che vanno avanti e indietro sulle altre strade, tenendo la destra.
      const rand = rng(city.def.seed * 7919 + 13); const paint = [col('ok', '#3ddc97'), col('muted', '#c9bfe0'), col('ko', '#ff6b6b'), col('text', '#ffffff')];
      for (let i = 0; i < city.def.traffic && city.roads.length > 1; i++) {
        const road = 1 + Math.floor(rand() * (city.roads.length - 1)); const r = city.roads[road];
        let len = 0; for (let k = 1; k < r.length; k++) len += Math.hypot(r[k].x - r[k - 1].x, r[k].y - r[k - 1].y);
        this.npcs.push({ road, len, d: rand() * len, dir: rand() < 0.5 ? 1 : -1, speed: 200 + rand() * 160, x: -9999, y: -9999, img: this.add.image(0, 0, 'npc').setTint(paint[i % paint.length]) });
      }

      const a = project.manifest.assets[route.vehicle];
      this.car = this.add.image(this.x, this.y, route.vehicle).setDisplaySize(a ? (136 * a.width) / a.height : 80, 136);
      this.heading = poseOnRoute(main, 0).angle; this.rail = controls.autopilot;

      const top = this.add.graphics(); const tones = [col('building', '#e9dfc8'), col('buildingAlt', '#d7c7ea'), col('buildingShade', '#f6f1e6'), col('buildingWarm', '#d8ccb6')];
      for (const b of city.buildings) {
        if (b.tone < 0) continue; // i luoghi riconoscibili si disegnano a parte
        top.fillStyle(tones[b.tone % tones.length], 1).fillRect(b.x, b.y, b.w, b.h);
        top.fillStyle(0xffffff, 0.16).fillRect(b.x + 14, b.y + 14, b.w - 28, b.h - 28);
        top.fillStyle(0x000000, 0.18).fillRect(b.x + b.w * 0.6, b.y + b.h * 0.2, b.w * 0.2, b.h * 0.16);
      }
      for (const t of city.trees) { top.fillStyle(0x000000, 0.22).fillCircle(t.x + 10, t.y + 12, t.r); top.fillStyle(col('tree', '#1f8f63'), 1).fillCircle(t.x, t.y, t.r); top.fillStyle(0xffffff, 0.12).fillCircle(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.45); }
      const paintOf = (c: string) => hexToNumber(c.startsWith('token:') ? tokenColor(theme, c.slice(6), '#f4efe2') : c);
      for (const l of city.landmarks) {
        const x = l.x - l.w / 2, y = l.y - l.h / 2;
        if (l.image && this.textures.exists(l.image)) this.add.image(l.x, l.y, l.image).setDisplaySize(l.w, l.h);
        else if (l.shape === 'water') { top.fillStyle(paintOf(l.color), 1).fillRoundedRect(x, y, l.w, l.h, Math.min(l.w, l.h) / 2); top.lineStyle(8, 0xffffff, 0.25); for (let k = 1; k <= 3; k++) top.lineBetween(x + l.w * 0.2, y + (l.h * k) / 4, x + l.w * (0.45 + 0.1 * k), y + (l.h * k) / 4); }
        else if (l.shape === 'circle') { const r = Math.min(l.w, l.h) / 2; top.fillStyle(0x000000, 0.28).fillCircle(l.x + 16, l.y + 20, r); top.fillStyle(paintOf(l.color), 1).fillCircle(l.x, l.y, r); top.lineStyle(10, 0x000000, 0.12).strokeCircle(l.x, l.y, r * 0.62); top.fillStyle(0xffffff, 0.3).fillCircle(l.x, l.y, r * 0.22); }
        else { // palazzo a portici: una fila di archi scuri lungo il bordo
          top.fillStyle(0x000000, 0.28).fillRect(x + 16, y + 20, l.w, l.h); top.fillStyle(paintOf(l.color), 1).fillRect(x, y, l.w, l.h);
          top.fillStyle(0x000000, 0.22); for (let ax = x + 24; ax < x + l.w - 30; ax += 46) { top.fillRect(ax, y + 16, 22, 26); top.fillRect(ax, y + l.h - 42, 22, 26); }
          for (let ay = y + 58; ay < y + l.h - 70; ay += 46) { top.fillRect(x + 16, ay, 26, 22); top.fillRect(x + l.w - 42, ay, 26, 22); }
        }
        if (l.label) this.add.text(l.x, l.y, l.label, { fontFamily: theme.fonts.display, fontSize: '40px', fontStyle: 'bold', color: tokenColor(theme, 'text'), stroke: tokenColor(theme, 'bg'), strokeThickness: 10, align: 'center', wordWrap: { width: Math.max(260, l.w) } }).setOrigin(0.5);
      }
      for (const a of city.areas) if (a.label) this.add.text(a.center.x, a.center.y, a.label, { fontFamily: theme.fonts.display, fontSize: '40px', fontStyle: 'bold', color: tokenColor(theme, 'text'), stroke: tokenColor(theme, 'bg'), strokeThickness: 10 }).setOrigin(0.5);
      if (route.destinationLabel) this.add.text(end.x, end.y - roadWidth * 0.95, route.destinationLabel, { fontFamily: theme.fonts.display, fontSize: '58px', fontStyle: 'bold', color: tokenColor(theme, 'text'), stroke: tokenColor(theme, 'bg'), strokeThickness: 12 }).setOrigin(0.5);

      this.cameras.main.setZoom(0.9).startFollow(this.car, true, 0.12, 0.12);
    }

    float(text: string, color: string) {
      const label = this.add.text(this.x, this.y - 70, text, { fontFamily: theme.fonts.display, fontSize: '48px', fontStyle: 'bold', color, stroke: tokenColor(theme, 'bg'), strokeThickness: 10 }).setOrigin(0.5);
      this.tweens.add({ targets: label, y: label.y - 110, alpha: 0, duration: 900, onComplete: () => label.destroy() });
    }

    bump(impact: number) {
      this.combo = 0; hooks.onPickup(0, this.total, 0);
      if (impact < 140 || this.clock - this.lastBump < 0.5) return;
      this.lastBump = this.clock; this.cameras.main.shake(140, Math.min(0.012, impact / 60000)); hooks.onBump();
      const lines = city.def.bumpLines; if (lines.length) this.float(lines[Math.floor(this.clock * 7) % lines.length], tokenColor(theme, 'ko'));
    }

    /** Il GPS prende il volante dalla posizione attuale e si riallinea al percorso senza scatti. */
    toRail(towing: boolean) {
      this.rail = true; this.towing = towing; this.p = this.index / last; this.lateral = 0;
      this.from = { x: this.x, y: this.y, h: this.heading }; this.blend = 0;
    }

    drive(dt: number) {
      const steer = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
      const road = city.roadDist(this.x, this.y) < roadWidth / 2 + 12;
      let fx = Math.cos(this.heading), fy = Math.sin(this.heading); const speed = this.vx * fx + this.vy * fy;
      this.heading += steer * STEER * Math.min(1, Math.abs(speed) / 240) * Math.sign(speed || 1) * (controls.handbrake ? 1.3 : 1) * dt;
      fx = Math.cos(this.heading); fy = Math.sin(this.heading);
      let vf = this.vx * fx + this.vy * fy, vl = -this.vx * fy + this.vy * fx;
      if (controls.gas) vf += ACCEL * dt;
      if (controls.brake) vf -= (vf > 20 ? BRAKE : REVERSE) * dt;
      const top = road ? TOP : TOP_GRASS;
      vf -= vf * (Math.abs(vf) > top ? 3 : controls.handbrake ? 1.4 : 0.55) * dt; vf = Math.max(-240, vf);
      vl *= Math.exp(-(controls.handbrake ? GRIP_HANDBRAKE : road ? GRIP : GRIP_GRASS) * dt);
      this.vx = fx * vf - fy * vl; this.vy = fy * vf + fx * vl;
      this.x += this.vx * dt; this.y += this.vy * dt;

      for (const b of city.buildings) {
        const hit = hitRect(this.x, this.y, RADIUS, b); if (!hit) continue;
        this.x += hit.nx * hit.depth; this.y += hit.ny * hit.depth;
        const vn = this.vx * hit.nx + this.vy * hit.ny; if (vn < 0) { this.vx -= 1.35 * vn * hit.nx; this.vy -= 1.35 * vn * hit.ny; this.vx *= 0.8; this.vy *= 0.8; this.bump(-vn); }
      }
      for (const l of city.landmarks) {
        if (l.shape !== 'circle') continue;
        const r = Math.min(l.w, l.h) / 2 + RADIUS, d = Math.hypot(this.x - l.x, this.y - l.y); if (d >= r || d < 1e-3) continue;
        const nx = (this.x - l.x) / d, ny = (this.y - l.y) / d; this.x += nx * (r - d); this.y += ny * (r - d);
        const vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= 1.35 * vn * nx; this.vy -= 1.35 * vn * ny; this.bump(-vn); }
      }
      this.x = Math.max(RADIUS, Math.min(city.width - RADIUS, this.x)); this.y = Math.max(RADIUS, Math.min(city.height - RADIUS, this.y));

      // Segni di gomme quando l'auto scivola di lato.
      if (Math.abs(vl) > 150 && road) {
        if (++this.skids > 900) { this.skid.clear(); this.skids = 0; }
        this.skid.fillStyle(0x000000, 0.22);
        for (const side of [-1, 1]) this.skid.fillCircle(this.x - fx * 46 - fy * side * 28, this.y - fy * 46 + fx * side * 28, 7);
      }
    }

    update() {
      // Orologio reale, non il delta di Phaser: a frame rate basso Phaser lo appiattisce e la guida sforerebbe il budget.
      const now = performance.now(); const real = this.tick ? (now - this.tick) / 1000 : 0; this.tick = now;
      if (controls.paused || this.arrived) return;
      const dt = Math.min(0.25, real) * time.scale; this.elapsed += dt; this.clock += dt;
      const deadline = route.durationSec * DEADLINE;

      if (controls.autopilot && !this.rail) this.toRail(false);
      if (!controls.autopilot && this.rail && !this.towing) { // chi presenta riprende il volante
        this.rail = false; const speed = (city.mainLength / route.durationSec) * 0.8; this.vx = Math.cos(this.heading) * speed; this.vy = Math.sin(this.heading) * speed;
      }
      // Se da soli non si fa più in tempo, guida il GPS: la scena non può sforare.
      const remaining = ((last - this.index) / last) * route.durationSec;
      if (!this.rail && controls.timed && this.elapsed + remaining / 1.5 >= deadline) this.toRail(true);

      if (this.rail) {
        const next = this.items.find((i) => !i.taken && i.index > this.p * last);
        this.lateral += ((next ? next.offset * roadWidth * 0.28 : 0) - this.lateral) * Math.min(1, 5 * dt);
        this.p += this.towing ? ((1 - this.p) / Math.max(0.4, deadline - this.elapsed)) * dt : (dt / route.durationSec) * (controls.gas ? 1.6 : 1);
        const pose = poseOnRoute(main, this.p, this.lateral); this.blend = Math.min(1, this.blend + dt * 1.6); const k = this.blend * this.blend * (3 - 2 * this.blend);
        const px = this.x, py = this.y;
        this.x = this.from.x + (pose.x - this.from.x) * k; this.y = this.from.y + (pose.y - this.from.y) * k;
        this.heading = Phaser.Math.Angle.RotateTo(this.heading, k < 1 ? Math.atan2(this.y - py, this.x - px) : pose.angle, 6 * dt);
        this.vx = (this.x - px) / Math.max(dt, 1e-3); this.vy = (this.y - py) / Math.max(dt, 1e-3);
        this.index = Math.round(Math.min(1, this.p) * last);
      } else {
        this.drive(dt);
        this.index = nearestIndex(main, this.x, this.y, this.index).index;
        if (Math.floor(this.clock * 2) !== Math.floor((this.clock - dt) * 2)) { const far = nearestIndex(main, this.x, this.y, -1); if (far.dist < roadWidth && far.index > this.index && far.index - this.index < last * 0.4) this.index = far.index; } // scorciatoie sì, salti da un capo all'altro no
      }

      for (const n of this.npcs) {
        const r = city.roads[n.road]; const near = Math.hypot(n.x - this.x, n.y - this.y);
        if (near > 300 || this.rail) n.d += n.dir * n.speed * dt; // danno la precedenza a chi guida a mano
        if (n.d > n.len) { n.d = n.len; n.dir = -1; } else if (n.d < 0) { n.d = 0; n.dir = 1; }
        const pose = poseOnRoute(r, n.d / n.len, n.dir * roadWidth * 0.24); n.x = pose.x; n.y = pose.y;
        if (near < RADIUS + 52) {
          const nx = (this.x - n.x) / (near || 1), ny = (this.y - n.y) / (near || 1);
          if (this.rail) { n.x -= nx * 90; n.y -= ny * 90; } // si scansano davanti all'autopilota
          else { this.x += nx * (RADIUS + 52 - near); this.y += ny * (RADIUS + 52 - near); const vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= 1.5 * vn * nx; this.vy -= 1.5 * vn * ny; this.bump(-vn); } }
        }
        n.img.setPosition(n.x, n.y).setRotation(pose.angle + (n.dir < 0 ? Math.PI : 0));
      }

      for (const i of this.items) {
        if (!i.taken && Math.hypot(i.x - this.x, i.y - this.y) < 84) {
          // Raccolte consecutive senza mancarne una né urtare: la serie moltiplica il premio.
          i.taken = true; this.combo++; const gain = i.credits * Math.min(3, 1 + Math.floor((this.combo - 1) / 3));
          this.total += gain; hooks.onPickup(gain, this.total, this.combo);
          this.tweens.killTweensOf(i.img); this.tweens.add({ targets: i.img, scale: i.img.scale * 2.2, alpha: 0, duration: 260 });
          this.float(`+${gain}`, tokenColor(theme, 'accent2')); this.cameras.main.shake(80, 0.003);
        } else if (!i.taken && !i.missed && i.index < this.index - 14) { i.missed = true; this.combo = 0; hooks.onPickup(0, this.total, 0); }
      }

      const speed = Math.hypot(this.vx, this.vy);
      this.car.setPosition(this.x, this.y).setRotation(this.heading + Math.PI / 2);
      const cam = this.cameras.main; cam.setZoom(cam.zoom + (0.95 - 0.25 * Math.min(1, speed / TOP) - cam.zoom) * Math.min(1, 2 * dt));
      cam.setFollowOffset(cam.followOffset.x + (-this.vx * 0.3 - cam.followOffset.x) * Math.min(1, 3 * dt), cam.followOffset.y + (-this.vy * 0.3 - cam.followOffset.y) * Math.min(1, 3 * dt));
      // Linea del GPS: dal punto del percorso più vicino in avanti.
      this.gps.clear().lineStyle(30, col('accent', '#ff3d81'), 0.5);
      this.gps.strokePoints(main.slice(this.index, Math.min(last, this.index + 170) + 1).map((p) => new Phaser.Math.Vector2(p.x, p.y)), false, false);

      const left = Math.hypot(end.x - this.x, end.y - this.y);
      hooks.onMove({ x: this.x / city.def.worldScale, y: this.y / city.def.worldScale, kmh: Math.round(speed * 0.16), progress: this.index / last, meters: Math.round(left / 12), towing: this.towing });
      if ((left < roadWidth * 0.6 && this.index > last * 0.8) || (this.rail && this.p >= 1) || (controls.timed && this.elapsed >= deadline + 1)) { this.arrived = true; hooks.onArrive(); }
    }
  };
}

export function Drive({ project, node, runner, complete, paused, autopilot, auto }: ModuleProps) {
  const route = project.routes[node.content!];
  const city = useMemo(() => buildCity(route, project.cities[route.city], project.game.canvas), [route, project.cities, project.game.canvas]);
  const host = useRef<HTMLDivElement>(null);
  const timed = runner.state.mode !== 'play'; // in Play decide chi gioca: nessun traino
  const controls = useRef<Controls>({ left: false, right: false, gas: false, brake: false, handbrake: false, paused, autopilot: autopilot || auto, timed });
  const [credits, setCredits] = useState(0);
  const [combo, setCombo] = useState(0);
  const [tel, setTel] = useState<Telemetry>({ x: route.points[0].x, y: route.points[0].y, kmh: 0, progress: 0, meters: 0, towing: false });
  const done = useRef(complete); done.current = complete;
  controls.current.paused = paused; controls.current.autopilot = autopilot || auto; controls.current.timed = timed;

  useEffect(() => {
    let total = 0, shown = 0;
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, width: project.game.canvas.width, height: project.game.canvas.height,
      backgroundColor: tokenColor(activeTheme(project), 'bg'), banner: false, audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE }, input: { keyboard: false, mouse: false, touch: false },
      scene: createScene(project, route, city, controls.current, {
        onPickup: (gain, t, c) => { total = t; setCredits(t); setCombo(c); if (gain) sfx('pickup'); },
        onMove: (t) => { const now = performance.now(); if (now - shown > 90) { shown = now; setTel(t); } },
        onBump: () => sfx('ko'),
        onArrive: () => { sfx('arrive'); done.current('arrived', total ? [{ type: 'addCredits', amount: total }] : []); },
      }),
    });
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const c = controls.current;
      if (e.key === 'ArrowLeft' || e.key === 'a') c.left = down;
      else if (e.key === 'ArrowRight' || e.key === 'd') c.right = down;
      else if (e.key === 'ArrowUp' || e.key === 'w') c.gas = down;
      else if (e.key === 'ArrowDown' || e.key === 's') c.brake = down;
      else if (e.key === ' ') c.handbrake = down;
      else return;
      e.preventDefault();
    };
    const kd = key(true), ku = key(false);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); game.destroy(true); };
  }, [route, city]);

  const hold = (k: 'left' | 'right' | 'gas' | 'brake' | 'handbrake') => ({
    onPointerDown: () => { controls.current[k] = true; }, onPointerUp: () => { controls.current[k] = false; }, onPointerLeave: () => { controls.current[k] = false; },
  });
  const width = city.def.width, height = city.def.height; const dest = route.points.at(-1)!; const map = assetUrl(project, city.def.background); const dot = Math.max(width, height) / 40;
  const line = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');
  return (
    <div className="stage drive" data-testid="drive" data-x={Math.round(tel.x)} data-y={Math.round(tel.y)} data-kmh={tel.kmh} data-towing={tel.towing}>
      <div ref={host} className="phaser-host" />
      <div className="drive-hud">
        <b>{route.title}</b>
        <div className="bar"><i style={{ width: `${tel.progress * 100}%` }} /></div>
        <span data-testid="drive-distance">{tel.meters} m</span>
        <span data-testid="drive-credits">+{credits} crediti</span>
        {combo >= 3 && <span className="combo" key={combo}>Serie ×{Math.min(3, 1 + Math.floor((combo - 1) / 3))}</span>}
      </div>
      <div className="speedo"><b>{tel.kmh}</b><small>km/h</small></div>
      {tel.towing && city.def.towMessage && <div className="tow" data-testid="drive-tow">{city.def.towMessage}</div>}
      <svg className="minimap" viewBox={`0 0 ${width} ${height}`} style={{ aspectRatio: `${width} / ${height}` }}>
        {map ? <image href={map} width={width} height={height} opacity=".55" /> : city.def.streets.map((s) => <polyline key={s.id} className="street" points={line(s.points)} style={{ strokeWidth: dot * 0.35 }} />)}
        <polyline className="gps" style={{ strokeWidth: dot * 0.7 }} points={line(city.main.filter((_, i) => i % 8 === 0 || i === city.main.length - 1).map((p) => ({ x: p.x / city.def.worldScale, y: p.y / city.def.worldScale })))} />
        <circle className="dest" cx={dest.x} cy={dest.y} r={dot} />
        <circle className="me" cx={tel.x} cy={tel.y} r={dot} style={{ strokeWidth: dot * 0.3 }} />
      </svg>
      <div className="drive-pad">
        <button {...hold('handbrake')} aria-label="Freno a mano" className="wide">Freno a mano</button>
        <button {...hold('left')} aria-label="Sinistra">◀</button>
        <button {...hold('brake')} aria-label="Frena">▼</button>
        <button {...hold('gas')} aria-label="Accelera">▲</button>
        <button {...hold('right')} aria-label="Destra">▶</button>
      </div>
    </div>
  );
}
