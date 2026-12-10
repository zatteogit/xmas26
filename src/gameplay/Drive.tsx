/** Guida libera in città, vista dall'alto (Phaser). Il GPS indica la strada; se serve prende il volante: l'arrivo è garantito. */
import Phaser from 'phaser';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { time } from '../engine/time';
import { engine, sfx } from '../ui/audio';
import type { Project, Route } from '../../schemas';
import { activeTheme, assetUrl, hexToNumber, tokenColor } from '../render/theme';
import { buildCity, groundMask, hitRect, nearestIndex, rng, ROAD, SOLID, WATER, type World } from './city';
import { readPad } from './gamepad';
import { poseOnRoute } from './route';
import type { ModuleProps } from './types';

type Controls = { left: boolean; right: boolean; gas: boolean; brake: boolean; handbrake: boolean; paused: boolean; autopilot: boolean; timed: boolean };
type Telemetry = { x: number; y: number; heading: number; kmh: number; progress: number; meters: number; towing: boolean };
type Hooks = { onPickup: (gain: number, total: number, combo: number) => void; onMove: (t: Telemetry) => void; onBump: () => void; onArrive: () => void };

// Guida: valori in pixel mondo al secondo per un'auto lunga circa 130 px; la città li riduce con «Grandezza di auto e oggetti».
const STEER = 2.9, GRIP = 12, GRIP_HANDBRAKE = 1.3;
/** Oltre questa frazione della durata prevista il GPS porta a destinazione comunque. */
const DEADLINE = 1.2;

function createScene(project: Project, route: Route, city: World, controls: Controls, hooks: Hooks) {
  const theme = activeTheme(project);
  const col = (name: string, fallback: string) => hexToNumber(tokenColor(theme, name, fallback));
  const { main, roadWidth } = city; const last = main.length - 1; const end = main[last];
  const K = city.def.vehicleScale, V = K * city.def.speedScale, ground = city.def.ground, S = city.def.worldScale;
  const H = city.def.handling, L = city.def.look;
  const ACCEL = 720 * V * H.acceleration, BRAKE = 1500 * V, REVERSE = 320 * V, TOP = 780 * V * H.topSpeed, TOP_GRASS = TOP * H.offroad, RADIUS = 44 * K;
  const label = (size: number, stroke: number) => ({ fontFamily: theme.fonts.heading ?? theme.fonts.body, fontSize: `${Math.round(size * K)}px`, fontStyle: 'bold', color: tokenColor(theme, 'text'), stroke: tokenColor(theme, 'bg'), strokeThickness: Math.round(stroke * K) });
  return class DriveScene extends Phaser.Scene {
    car!: Phaser.GameObjects.Image; gps!: Phaser.GameObjects.Graphics; skid!: Phaser.GameObjects.Graphics; beacon!: Phaser.GameObjects.Arc;
    x = main[0].x; y = main[0].y; heading = 0; vx = 0; vy = 0; lookX = 0; lookY = 0;
    index = 0; elapsed = 0; total = 0; combo = 0; arrived = false; arriveT = 0; handed = false;
    carShadow!: Phaser.GameObjects.Image; beams: Phaser.GameObjects.Graphics | null = null; puffs: Phaser.GameObjects.Particles.ParticleEmitter | null = null; skids = 0; tick = 0; lastBump = 0; clock = 0;
    /** Guida sui binari del GPS: autopilota, oppure traino quando il tempo stringe. */
    /** Strade e acqua lette dalla mappa, un valore per pixel (solo quando si guida sulla mappa). */
    mask: Uint8Array | null = null; mw = 0; mh = 0;
    rail = false; towing = false; p = 0; lateral = 0; blend = 1; from = { x: 0, y: 0, h: 0 };
    items: { index: number; x: number; y: number; offset: number; credits: number; img: Phaser.GameObjects.Image; taken: boolean; missed: boolean }[] = [];
    npcs: { road: number; d: number; len: number; dir: 1 | -1; speed: number; x: number; y: number; img: Phaser.GameObjects.Image }[] = [];

    preload() {
      for (const id of [route.vehicle, route.pickupAsset, ...(ground ? [city.def.background] : []), ...city.landmarks.flatMap((l) => (l.image ? [l.image] : []))]) {
        const url = assetUrl(project, id); if (!url) continue;
        const a = project.manifest.assets[id];
        if (a.path.endsWith('.svg')) this.load.svg(id, url, { width: a.width, height: a.height }); else this.load.image(id, url);
      }
    }

    create() {
      const g = this.add.graphics();
      g.fillStyle(col('grass', '#2f6f5e'), 1).fillRect(-3000, -3000, city.width + 6000, city.height + 6000); // prato oltre i confini: la camera non si blocca ai bordi
      if (ground && this.textures.exists(city.def.background)) {
        // La mappa illustrata è il terreno: strade e acqua si leggono dai suoi colori.
        this.add.image(0, 0, city.def.background).setOrigin(0).setDisplaySize(city.width, city.height).setTint(hexToNumber(L.tint));
        const src = this.textures.get(city.def.background).getSourceImage() as HTMLImageElement;
        const cv = document.createElement('canvas'); cv.width = this.mw = Math.round(city.width / S); cv.height = this.mh = Math.round(city.height / S);
        const cx = cv.getContext('2d', { willReadFrequently: true })!; cx.drawImage(src, 0, 0, cv.width, cv.height);
        this.mask = groundMask(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, city.def.detect);
        if (L.shadow > 0) { // ombre lunghe dei palazzi, ricavate dagli stessi colori che fanno da muro
          const m = this.mask, w = this.mw, h = this.mh, sh = cx.createImageData(w, h), n = Math.round(L.shadow);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x; if (m[i] === SOLID) continue;
            for (let k = 1; k <= n; k++) { const sx = x - k, sy = y - k; if (sx < 0 || sy < 0) break; if (m[sy * w + sx] === SOLID) { sh.data[i * 4 + 3] = 255 * (1 - (k - 1) / (n * 1.6)); sh.data[i * 4] = 30; sh.data[i * 4 + 2] = 60; break; } }
          }
          const raw = document.createElement('canvas'); raw.width = w; raw.height = h; raw.getContext('2d')!.putImageData(sh, 0, 0);
          cx.clearRect(0, 0, w, h); cx.filter = 'blur(1.1px)'; cx.drawImage(raw, 0, 0); cx.filter = 'none'; // bordo morbido: niente scalini
          if (this.textures.exists('city-shade')) this.textures.remove('city-shade');
          this.textures.addCanvas('city-shade', cv);
          this.add.image(0, 0, 'city-shade').setOrigin(0).setDisplaySize(city.width, city.height).setAlpha(L.shadowOpacity);
        }
      } else {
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
      }
      this.skid = this.add.graphics(); this.gps = this.add.graphics();
      // Destinazione: piazzola, faro pulsante e nome.
      this.add.circle(end.x, end.y, roadWidth * 0.75, col('accent2', '#ffd23f'), 0.3);
      this.beacon = this.add.circle(end.x, end.y, roadWidth * 0.5).setStrokeStyle(12, col('accent2', '#ffd23f'), 1);
      this.tweens.add({ targets: this.beacon, scale: 1.7, alpha: 0, duration: 1100, repeat: -1 });

      for (const pk of route.pickups) {
        const index = Math.round(pk.at * last), pos = poseOnRoute(main, pk.at, pk.offset * roadWidth * 0.28);
        this.items.push({ index, x: pos.x, y: pos.y, offset: pk.offset, credits: pk.credits, img: this.add.image(pos.x, pos.y, route.pickupAsset).setDisplaySize(72 * K, 72 * K), taken: false, missed: false });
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
        this.npcs.push({ road, len, d: rand() * len, dir: rand() < 0.5 ? 1 : -1, speed: (200 + rand() * 160) * V, x: -9999, y: -9999, img: this.add.image(0, 0, 'npc').setScale(K).setTint(paint[i % paint.length]) });
      }

      // Fumo di gomme e polvere: una nuvoletta riusata.
      const puff = this.make.graphics({}, false); puff.fillStyle(0xffffff, 1).fillCircle(16, 16, 16); puff.generateTexture('puff', 32, 32); puff.destroy();
      this.puffs = this.add.particles(0, 0, 'puff', { lifespan: 520, speed: { min: 10 * K, max: 60 * K }, scale: { start: 0.5 * K, end: 2 * K }, alpha: { start: 0.42, end: 0 }, emitting: false });
      const a = project.manifest.assets[route.vehicle]; const cw = (a ? (136 * a.width) / a.height : 80) * K, chh = 136 * K;
      this.carShadow = this.add.image(this.x, this.y, route.vehicle).setDisplaySize(cw, chh).setTint(0x1a0f30).setAlpha(0.38); this.carShadow.tintMode = Phaser.TintModes.FILL;
      if (L.headlights) { // due coni di luce davanti al muso (l'auto guarda verso -y nella sua grafica)
        const g2 = this.beams = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        for (const sx of [-1, 1]) for (const [len, al] of [[320, 0.04], [250, 0.05], [180, 0.06], [110, 0.07]] as const) g2.fillStyle(0xfff0b8, al).fillTriangle(sx * 26 * K, -58 * K, sx * 26 * K - 70 * K * (len / 300), -(58 + len) * K, sx * 26 * K + 70 * K * (len / 300), -(58 + len) * K);
      }
      this.car = this.add.image(this.x, this.y, route.vehicle).setDisplaySize(cw, chh);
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
        if (ground && !l.image) { // sulla mappa basta un segnaposto con il nome
          const r = (l.featured ? 44 : 26) * K;
          if (l.featured) this.tweens.add({ targets: this.add.circle(l.x, l.y, r).setStrokeStyle(10 * K, paintOf(l.color), 1), scale: 2.4, alpha: 0, duration: 1400, repeat: -1 });
          top.fillStyle(0x000000, 0.25).fillCircle(l.x + 4 * K, l.y + 6 * K, r); top.fillStyle(paintOf(l.color), 1).fillCircle(l.x, l.y, r); top.lineStyle(8 * K, col('bg', '#1a1430'), 1).strokeCircle(l.x, l.y, r);
          if (l.label) this.add.text(l.x, l.y - r - 36 * K, l.label, l.featured ? { ...label(54, 12), color: tokenColor(theme, 'accent2') } : label(40, 10)).setOrigin(0.5);
          continue;
        }
        if (l.image && this.textures.exists(l.image)) this.add.image(l.x, l.y, l.image).setDisplaySize(l.w, l.h);
        else if (l.shape === 'water') { top.fillStyle(paintOf(l.color), 1).fillRoundedRect(x, y, l.w, l.h, Math.min(l.w, l.h) / 2); top.lineStyle(8, 0xffffff, 0.25); for (let k = 1; k <= 3; k++) top.lineBetween(x + l.w * 0.2, y + (l.h * k) / 4, x + l.w * (0.45 + 0.1 * k), y + (l.h * k) / 4); }
        else if (l.shape === 'circle') { const r = Math.min(l.w, l.h) / 2; top.fillStyle(0x000000, 0.28).fillCircle(l.x + 16, l.y + 20, r); top.fillStyle(paintOf(l.color), 1).fillCircle(l.x, l.y, r); top.lineStyle(10, 0x000000, 0.12).strokeCircle(l.x, l.y, r * 0.62); top.fillStyle(0xffffff, 0.3).fillCircle(l.x, l.y, r * 0.22); }
        else { // palazzo a portici: una fila di archi scuri lungo il bordo
          top.fillStyle(0x000000, 0.28).fillRect(x + 16, y + 20, l.w, l.h); top.fillStyle(paintOf(l.color), 1).fillRect(x, y, l.w, l.h);
          top.fillStyle(0x000000, 0.22); for (let ax = x + 24; ax < x + l.w - 30; ax += 46) { top.fillRect(ax, y + 16, 22, 26); top.fillRect(ax, y + l.h - 42, 22, 26); }
          for (let ay = y + 58; ay < y + l.h - 70; ay += 46) { top.fillRect(x + 16, ay, 26, 22); top.fillRect(x + l.w - 42, ay, 26, 22); }
        }
        if (l.label) this.add.text(l.x, l.y, l.label, { ...label(40, 10), align: 'center', wordWrap: { width: Math.max(260, l.w) } }).setOrigin(0.5);
      }
      for (const a of city.areas) if (a.label) this.add.text(a.center.x, a.center.y, a.label, label(40, 10)).setOrigin(0.5);
      if (route.destinationLabel) this.add.text(end.x, end.y - roadWidth * 0.95 - 30 * K, route.destinationLabel, label(58, 12)).setOrigin(0.5);

      this.cameras.main.setZoom(0.9 * L.zoom).startFollow(this.car, true, 0.3, 0.3);
      if (ground) this.cameras.main.setBounds(0, 0, city.width, city.height); // la mappa finisce lì: niente prato finto oltre il bordo
    }

    float(text: string, color: string) {
      const t = this.add.text(this.x, this.y - 70 * K, text, { ...label(48, 10), color }).setOrigin(0.5);
      this.tweens.add({ targets: t, y: t.y - 110 * K, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    }

    /** Cosa c'è sotto le ruote: strada, acqua o altro. */
    under(x: number, y: number) {
      if (!this.mask) return city.roadDist(x, y) < roadWidth / 2 + 12 ? ROAD : 0;
      const mx = Math.floor(x / S), my = Math.floor(y / S);
      return mx < 0 || my < 0 || mx >= this.mw || my >= this.mh ? 0 : this.mask[my * this.mw + mx];
    }

    bump(impact: number, lines = city.def.bumpLines) {
      this.combo = 0; hooks.onPickup(0, this.total, 0);
      if (impact < 140 * V || this.clock - this.lastBump < 0.5) return;
      this.lastBump = this.clock; this.cameras.main.shake(140, Math.min(0.012, impact / V / 60000)); hooks.onBump(); if (lines.length) this.float(lines[Math.floor(this.clock * 7) % lines.length], tokenColor(theme, 'ko'));
    }

    /** Il GPS prende il volante dalla posizione attuale e si riallinea al percorso senza scatti. */
    toRail(towing: boolean) {
      this.rail = true; this.towing = towing; this.p = this.index / last; this.lateral = 0;
      this.from = { x: this.x, y: this.y, h: this.heading }; this.blend = 0;
    }

    /** Guida alla maniera dei classici visti dall'alto: l'auto gira in proporzione alla velocità, tiene la strada, sbanda solo col freno a mano. */
    drive(dt: number) {
      const pad = readPad();
      const steer = Math.max(-1, Math.min(1, (controls.right ? 1 : 0) - (controls.left ? 1 : 0) + pad.steer));
      const gas = Math.max(controls.gas ? 1 : 0, pad.gas), brake = Math.max(controls.brake ? 1 : 0, pad.brake), hand = controls.handbrake || pad.handbrake;
      const road = this.under(this.x, this.y) === ROAD;
      let fx = Math.cos(this.heading), fy = Math.sin(this.heading); const speed = this.vx * fx + this.vy * fy;
      this.heading += steer * STEER * H.steering * Math.min(1, Math.abs(speed) / (170 * V)) * Math.sign(speed || 1) * (hand ? 1.35 : 1) * dt;
      // Aiuto: a volante fermo e gas premuto l'auto si raddrizza lungo la strada del GPS, se ci è sopra.
      if (H.assist > 0 && !steer && gas > 0 && !hand && speed > 0) {
        const near = nearestIndex(main, this.x, this.y, this.index);
        if (near.dist < roadWidth * 1.5) {
          const a = main[near.index], b = main[Math.min(last, near.index + 8)]; const diff = Phaser.Math.Angle.Wrap(Math.atan2(b.y - a.y, b.x - a.x) - this.heading);
          if (near.index < last - 2 && Math.abs(diff) < 0.9) this.heading += diff * Math.min(1, H.assist * 4 * dt);
        }
      }
      fx = Math.cos(this.heading); fy = Math.sin(this.heading);
      let vf = this.vx * fx + this.vy * fy, vl = -this.vx * fy + this.vy * fx;
      vf += gas * ACCEL * dt;
      if (brake > 0) vf -= brake * (vf > 20 * V ? BRAKE : REVERSE) * dt;
      if (!gas && !brake) vf -= vf * Math.min(1, 1.5 * dt); // a pedali rilasciati l'auto rallenta da sola
      const top = road ? TOP : TOP_GRASS;
      if (vf > top) vf -= (vf - top) * Math.min(1, 12 * dt);
      if (hand) vf -= vf * Math.min(1, 1.4 * dt);
      vf = Math.max(-300 * V, vf);
      vl *= Math.exp(-(hand ? GRIP_HANDBRAKE : GRIP * H.grip * (road ? 1 : 0.6)) * dt);
      this.vx = fx * vf - fy * vl; this.vy = fy * vf + fx * vl;

      // Acqua ed edifici: l'auto non si blocca, scivola lungo l'ostacolo perdendo velocità.
      const solid = (x: number, y: number) => { const u = this.under(x, y); return u === WATER || u === SOLID; };
      const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
      if (!solid(nx, ny) || solid(this.x, this.y)) { this.x = nx; this.y = ny; } // se si parte da un punto pieno, prima si esce
      else {
        const wet = this.under(nx, ny) === WATER, lines = wet && city.def.splashLines.length ? city.def.splashLines : city.def.bumpLines;
        let impact: number;
        if (!solid(nx, this.y)) { impact = Math.abs(this.vy); this.x = nx; this.vy *= -0.15; this.vx *= 0.9; }
        else if (!solid(this.x, ny)) { impact = Math.abs(this.vx); this.y = ny; this.vx *= -0.15; this.vy *= 0.9; }
        else { impact = Math.hypot(this.vx, this.vy); this.vx *= -0.3; this.vy *= -0.3; }
        this.bump(impact, lines);
      }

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
      if (Math.abs(vl) > 120 * V && road) {
        if (++this.skids > 900) { this.skid.clear(); this.skids = 0; }
        this.skid.fillStyle(0x000000, 0.22);
        for (const side of [-1, 1]) this.skid.fillCircle(this.x - fx * 46 * K - fy * side * 28 * K, this.y - fy * 46 * K + fx * side * 28 * K, 7 * K);
        this.puffs?.setParticleTint(0xffffff).emitParticleAt(this.x - fx * 50 * K, this.y - fy * 50 * K, 1);
      } else if (!road && Math.abs(vf) > 160 * V && Math.floor(this.clock * 30) % 2 === 0) this.puffs?.setParticleTint(0xcdb48a).emitParticleAt(this.x - fx * 50 * K, this.y - fy * 50 * K, 1);
    }

    update() {
      // Orologio reale, non il delta di Phaser: a frame rate basso Phaser lo appiattisce e la guida sforerebbe il budget.
      const now = performance.now(); const real = this.tick ? (now - this.tick) / 1000 : 0; this.tick = now;
      if (this.arrived) { // arrivo: la camera stringe un attimo sull'auto, poi la scena passa oltre
        if (!controls.paused) this.arriveT += Math.min(0.25, real) * time.scale;
        const cam = this.cameras.main; cam.setZoom(cam.zoom + (1.5 * L.zoom - cam.zoom) * Math.min(1, 4 * Math.min(0.25, real)));
        if (this.arriveT >= 0.7 && !this.handed) { this.handed = true; hooks.onArrive(); }
        return;
      }
      if (controls.paused) return;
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
        this.p += this.towing ? ((1 - this.p) / Math.max(0.4, deadline - this.elapsed)) * dt : (dt / route.durationSec) * (controls.gas || readPad().gas > 0.5 ? 1.6 : 1);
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
        if (near > 300 * K || this.rail) n.d += n.dir * n.speed * dt; // danno la precedenza a chi guida a mano
        if (n.d > n.len) { n.d = n.len; n.dir = -1; } else if (n.d < 0) { n.d = 0; n.dir = 1; }
        const pose = poseOnRoute(r, n.d / n.len, ground ? 0 : n.dir * roadWidth * 0.24); n.x = pose.x; n.y = pose.y;
        if (near < RADIUS + 52 * K) {
          const nx = (this.x - n.x) / (near || 1), ny = (this.y - n.y) / (near || 1);
          if (this.rail) { n.x -= nx * 90 * K; n.y -= ny * 90 * K; } // si scansano davanti all'autopilota
          else { this.x += nx * (RADIUS + 52 * K - near); this.y += ny * (RADIUS + 52 * K - near); const vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= 1.5 * vn * nx; this.vy -= 1.5 * vn * ny; this.bump(-vn); } }
        }
        n.img.setPosition(n.x, n.y).setRotation(pose.angle + (n.dir < 0 ? Math.PI : 0));
      }

      for (const i of this.items) {
        if (!i.taken && Math.hypot(i.x - this.x, i.y - this.y) < 84 * K) {
          // Raccolte consecutive senza mancarne una né urtare: la serie moltiplica il premio.
          i.taken = true; this.combo++; const gain = i.credits * Math.min(3, 1 + Math.floor((this.combo - 1) / 3));
          this.total += gain; hooks.onPickup(gain, this.total, this.combo);
          this.tweens.killTweensOf(i.img); this.tweens.add({ targets: i.img, scale: i.img.scale * 2.2, alpha: 0, duration: 260 });
          this.float(`+${gain}`, tokenColor(theme, 'accent2')); this.cameras.main.shake(80, 0.003);
          const ring = this.add.circle(i.x, i.y, 44 * K).setStrokeStyle(10 * K, col('accent2', '#ffd23f'), 1); this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
        } else if (!i.taken && !i.missed && i.index < this.index - 14) { i.missed = true; this.combo = 0; hooks.onPickup(0, this.total, 0); }
      }

      const speed = Math.hypot(this.vx, this.vy);
      this.car.setPosition(this.x, this.y).setRotation(this.heading + Math.PI / 2);
      this.carShadow.setPosition(this.x + 9 * K, this.y + 12 * K).setRotation(this.car.rotation); this.beams?.setPosition(this.x, this.y).setRotation(this.car.rotation);
      const cam = this.cameras.main; cam.setZoom(cam.zoom + ((0.95 - 0.25 * Math.min(1, speed / TOP)) * L.zoom - cam.zoom) * Math.min(1, 2 * dt));
      // La camera guarda avanti: più si corre, più strada si vede davanti al cofano.
      const reach = Math.min(0.32 * Math.min(cam.width, cam.height) / cam.zoom, 0.45 * speed) / (speed || 1), ease = Math.min(1, 3 * dt);
      this.lookX += (this.vx * reach - this.lookX) * ease; this.lookY += (this.vy * reach - this.lookY) * ease; cam.setFollowOffset(-this.lookX, -this.lookY);
      cam.setFollowOffset(cam.followOffset.x + (-this.vx * 0.3 - cam.followOffset.x) * Math.min(1, 3 * dt), cam.followOffset.y + (-this.vy * 0.3 - cam.followOffset.y) * Math.min(1, 3 * dt));
      // Linea del GPS: dal punto del percorso più vicino in avanti.
      const ahead = main.slice(this.index, Math.min(last, this.index + 170) + 1).map((p) => new Phaser.Math.Vector2(p.x, p.y));
      this.gps.clear().lineStyle(44 * K, col('bg', '#1a1430'), 0.55).strokePoints(ahead, false, false); // bordo scuro: la linea si legge su qualsiasi luce
      this.gps.lineStyle(26 * K, col('accent', '#ff3d81'), 0.95).strokePoints(ahead, false, false);

      const left = Math.hypot(end.x - this.x, end.y - this.y);
      hooks.onMove({ x: this.x / city.def.worldScale, y: this.y / city.def.worldScale, heading: this.heading, kmh: Math.round((speed * 0.16) / V), progress: this.index / last, meters: Math.round(left / 12 / K), towing: this.towing });
      if ((left < roadWidth * 0.6 + RADIUS && this.index > last * 0.8) || (this.rail && this.p >= 1) || (controls.timed && this.elapsed >= deadline + 1)) { this.arrived = true; this.cameras.main.flash(260, 255, 240, 200); const halo = this.add.circle(end.x, end.y, roadWidth * 0.5).setStrokeStyle(16 * K, col('accent2', '#ffd23f'), 1); this.tweens.add({ targets: halo, scale: 5, alpha: 0, duration: 650 }); }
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
  const [stars, setStars] = useState(0);
  // Le stelle calano da sole se si guida puliti per un po'.
  useEffect(() => { if (!stars) return; const t = setTimeout(() => setStars((n) => Math.max(0, n - 1)), 9000 / time.scale); return () => clearTimeout(t); }, [stars]);
  const [tel, setTel] = useState<Telemetry>({ x: route.points[0].x, y: route.points[0].y, heading: 0, kmh: 0, progress: 0, meters: 0, towing: false });
  const done = useRef(complete); done.current = complete;
  controls.current.paused = paused; controls.current.autopilot = autopilot || auto; controls.current.timed = timed;

  useEffect(() => {
    let total = 0, shown = 0, starred = 0, game: Phaser.Game | null = null, gone = false;
    const motor = engine();
    // Il font dei titoli deve essere pronto prima che Phaser disegni le scritte.
    const fonts = document.fonts?.load(`40px ${activeTheme(project).fonts.heading ?? activeTheme(project).fonts.body}`).catch(() => []) ?? Promise.resolve([]);
    void fonts.then(() => { if (gone) return; game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, width: project.game.canvas.width, height: project.game.canvas.height,
      backgroundColor: tokenColor(activeTheme(project), 'bg'), banner: false, audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE }, input: { keyboard: false, mouse: false, touch: false },
      scene: createScene(project, route, city, controls.current, {
        onPickup: (gain, t, c) => { total = t; setCredits(t); setCombo(c); if (gain) sfx('pickup'); },
        onMove: (t) => { const now = performance.now(); if (now - shown > 90) { shown = now; setTel(t); motor.set(t.kmh, controls.current.handbrake && t.kmh > 25, !controls.current.paused); } },
        onBump: () => { sfx('bump'); const now = performance.now(); if (now - starred > 2000) { starred = now; setStars((n) => Math.min(5, n + 1)); } }, // una stella per urto, non per ogni rimbalzo
        onArrive: () => { sfx('arrive'); done.current('arrived', total ? [{ type: 'addCredits', amount: total }] : []); },
      }),
    }); });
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
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); gone = true; motor.stop(); game?.destroy(true); };
  }, [route, city]);

  const hold = (k: 'left' | 'right' | 'gas' | 'brake' | 'handbrake') => ({
    onPointerDown: () => { controls.current[k] = true; }, onPointerUp: () => { controls.current[k] = false; }, onPointerLeave: () => { controls.current[k] = false; },
  });
  const def = city.def; const dest = route.points.at(-1)!; const map = assetUrl(project, def.background);
  const line = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');
  // Radar: un cerchio di mappa attorno all'auto; ciò che è fuori resta agganciato al bordo.
  const R = Math.min(def.width, def.height) * 0.14, u = R / 12;
  const edge = (p: { x: number; y: number }) => { const dx = p.x - tel.x, dy = p.y - tel.y, d = Math.hypot(dx, dy), k = d > R * 0.9 ? (R * 0.9) / d : 1; return { x: tel.x + dx * k, y: tel.y + dy * k }; };
  const goal = edge(dest); const wanted = stars ? def.wantedLines[Math.min(stars, def.wantedLines.length) - 1] : '';
  return (
    <div className="stage drive" style={{ '--vignette': def.look.vignette } as CSSProperties} data-testid="drive" data-x={Math.round(tel.x)} data-y={Math.round(tel.y)} data-kmh={tel.kmh} data-towing={tel.towing}>
      <div ref={host} className="phaser-host" />
      <div className="drive-card" key={route.id}><small>{def.title}</small><b>{route.title}</b></div>
      <div className="drive-hud">
        <b className="money" data-testid="drive-credits">+{credits} crediti</b>
        <div className="stars" aria-label={`${stars} su 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= stars ? 'on' : ''}>★</i>)}</div>
        {wanted && <span className="wanted" key={stars}>{wanted}</span>}
        {combo >= 3 && <span className="combo" key={combo}>Serie ×{Math.min(3, 1 + Math.floor((combo - 1) / 3))}</span>}
      </div>
      {tel.towing && def.towMessage && <div className="tow" data-testid="drive-tow">{def.towMessage}</div>}
      <div className="radar">
        <svg viewBox={`${tel.x - R} ${tel.y - R} ${R * 2} ${R * 2}`}>
          {map ? <><image href={map} width={def.width} height={def.height} /><rect width={def.width} height={def.height} fill={def.look.tint} style={{ mixBlendMode: 'multiply' }} /></> : def.streets.map((s) => <polyline key={s.id} className="street" points={line(s.points)} style={{ strokeWidth: u }} />)}
          <polyline className="gps" style={{ strokeWidth: u * 1.3 }} points={line(city.main.filter((_, i) => i % 4 === 0 || i === city.main.length - 1).map((p) => ({ x: p.x / def.worldScale, y: p.y / def.worldScale })))} />
          {def.landmarks.filter((l) => l.featured).map((l) => { const p = edge(l); return <rect key={l.id} className="poi" x={p.x - u} y={p.y - u} width={u * 2} height={u * 2} rx={u * 0.4} style={{ strokeWidth: u * 0.3 }} />; })}
          <circle className="dest" cx={goal.x} cy={goal.y} r={u * 1.2} style={{ strokeWidth: u * 0.3 }} />
          <path className="me" d={`M0,${-u * 1.7} L${u * 1.2},${u * 1.3} L0,${u * 0.6} L${-u * 1.2},${u * 1.3} Z`} transform={`translate(${tel.x} ${tel.y}) rotate(${(tel.heading * 180) / Math.PI + 90})`} style={{ strokeWidth: u * 0.3 }} />
        </svg>
        <div className="bar"><i style={{ width: `${tel.progress * 100}%` }} /></div>
        {def.credit && <small className="credit">{def.credit}</small>}
      </div>
      <div className="speedo"><b>{tel.kmh}</b><small>km/h</small></div>
      {def.objective && <div className="objective">{def.objective.split('{luogo}')[0]}<b>{def.objective.includes('{luogo}') ? route.destinationLabel : ''}</b>{def.objective.split('{luogo}')[1] ?? ''} <span data-testid="drive-distance">{tel.meters} m</span></div>}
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
