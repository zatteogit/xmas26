import { monumentPosition } from './eurMonuments';
import { createEurPeopleSprites, createLuigiWalkSprites, eurPedCrossing, eurSidewalk, eurWalkIn, luigiWalkTexture, personTexture, type PersonStyle } from './eurPeople';
import type { Crossing } from './eurPaint';
import { roadContact } from './roadContact';
import { createEurVehicleSprites } from './eurVehicles';
import { TyreMarks } from './tyreMarks';
import { eurDirections, eurTrafficTrip, eurWrongWay, setEurRoadWidths, type TrafficTrip } from './eurRoads';
import { approachTrafficSpeed, crossingYield, roadProjection, trafficSpeed } from './traffic';
import { carMotion, createCarDynamics } from './carPhysics';
import { lightCity } from './cityLight';
import { drawEurMaterials, drawEurVector, eurPaintAt, eurRadarRoads, eurTerrain, type EurMapStyle } from './eurVector';
import { channels, fillText, resolvePalette, tint } from './drivePalette';
/** Guida libera in città, vista dall'alto (Phaser). Il GPS indica la strada; se serve prende il volante: l'arrivo è garantito. */
import Phaser from 'phaser';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { time } from '../engine/time';
import { driveSound, engine, sfx } from '../ui/audio';
import type { CarStat, City, Item, Project, Route } from '../../schemas';
import { carMods, carPaint, perk } from '../engine/state';
import { activeTheme, assetUrl, hexToNumber, tokenColor } from '../render/theme';
import { buildCity, groundMask, hitRect, nearestIndex, rng, CURB, ROAD, SOLID, WATER, type World } from './city';
import { readPad } from './gamepad';
import { Glyph, usePad } from '../ui/pad';
import { useStore } from 'zustand';
import { DriveCoach, drivePractice, type DriveDevice } from './DriveCoach';
import { detourFits } from '../engine/graph';
import { radioMusic, stationTitle } from '../engine/radio';
import { poseOnRoute, routeTurns, type Pt } from './route';
import type { ModuleProps } from './types';

/** `action` e `horn` contano le pressioni: la scena reagisce quando il numero cambia. */
type Controls = { outfit?: Item; hat?: Item; walking?: boolean; device: DriveDevice; day: boolean; wanted: number; left: boolean; right: boolean; gas: boolean; brake: boolean; handbrake: boolean; paused: boolean; autopilot: boolean; timed: boolean; action: number; horn: number };
type Guidance = { kind: 'park' | 'walk'; bearing: number; meters: number } | { kind: 'wrong-way'; reason: 'oneway' | 'opposing' } | { kind: 'turn'; direction: 'left' | 'right'; meters: number; brake: boolean } | { kind: 'rejoin' | 'finish' | 'boundary'; bearing: number; meters: number };
type StreetNotice = { kind: 'impact' | 'pothole' | 'warden'; text: string; until: number };
type DriverSpeech = { text: string; character?: string; start: number; until: number };
type Telemetry = { clock: number; practiced: number; device: DriveDevice; notice?: StreetNotice; speech?: DriverSpeech; assisted?: boolean; police?: { x: number; y: number }; guidance?: Guidance; quest: boolean; slip: number; x: number; y: number; heading: number; kmh: number; progress: number; meters: number; towing: boolean; onFoot: boolean; prompt: string; footGoal?: Pt };
type Hooks = { onPickup: (gain: number, total: number, combo: number) => void; onMove: (t: Telemetry) => void; onSpeechPosition: (point?: Pt) => void; onBump: () => void; onArrive: () => void; onCrime: () => void; onSound: (name: 'horn' | 'whistle' | 'door' | 'bump' | 'siren' | 'driverHorn') => void; onQuest: (outcome: string) => void };
/** Un veicolo fermo o guidato. `rot`: di quanto la sua grafica è ruotata rispetto alla direzione di marcia. */
type Ride = { img: Phaser.GameObjects.Image; x: number; y: number; heading: number; rot: number; hazard?: Phaser.GameObjects.Graphics };
type Npc = { blockedByPlayer?: number; honkAt?: number; trip?: TrafficTrip; kind: 'auto' | 'scooter' | 'bus' | 'police'; road: number; d: number; len: number; dir: 1 | -1; speed: number; cruise: number; r: number; phase: number; scared: number; x: number; y: number; img: Phaser.GameObjects.Image; lane?: number; heading?: number; yielding?: number; light?: Phaser.GameObjects.Image; beacon?: Phaser.GameObjects.Image };

type Pedestrian = {
  img: Phaser.GameObjects.Image; style: PersonStyle; path: TrafficTrip; d: number; dir: number; pace: number;
  crossing: boolean; holdUntil: number; chatUntil: number; nextChat: number;
};

// Passo massimo per forze e collisioni anche a bassa frequenza di rendering.
const PHYSICS_STEP = 1 / 120;
/** Base bianca delle sagome che Phaser colora con una tinta: non è un colore di scena. */
const TINT_BASE = 0xffffff;

function footprint(img: Phaser.GameObjects.Image, x: number, y: number, heading: number, rotated = false) {
  const length = rotated ? img.displayHeight : img.displayWidth;
  const width = rotated ? img.displayWidth : img.displayHeight;
  return { x, y, heading, length: length * .96, width: width * .93 };
}

/** Come arriva l'auto dal garage: prestazioni dei ricambi montati, colore, crediti in più dagli oggetti posseduti. */
type Tune = { mods: Record<CarStat, number>; paint?: string; bonus: number };

export type DriveSample = { zoom: number; kmh: number; cars: number; trafficTotal: number; nearby: number; averageKmh: number; bumps: number; lastImpactKmh?: number };
export type DriveDiagnostics = {
  camera?: City['camera']; trafficPace: number; traffic: boolean; collisions: boolean; sample: (data: DriveSample) => void;
};

function createScene(project: Project, route: Route, city: World, controls: Controls, hooks: Hooks, tune: Tune,
  diagnostics?: RefObject<DriveDiagnostics | undefined>) {
  const theme = activeTheme(project);
  // Scritte, colori e regia arrivano dai contenuti della città; i token del tema sono già risolti in #hex.
  const P = resolvePalette(city.def.palette, theme);
  const { ui: UI, trafficTuning: TT, sizes: SZ, police: PO, guidance: GD, textures: TX, monuments: MONUMENTS } = city.def;
  const mapStyle: EurMapStyle = { palette: P, monuments: MONUMENTS, curb: city.def.roads.curb, textures: TX };
  const { main, roadWidth } = city; const last = main.length - 1; const end = main[last];
  const K = city.def.vehicleScale, V = K * city.def.speedScale, ground = city.def.ground, S = city.def.worldScale;
  const up = (k: CarStat) => 1 + tune.mods[k] / 100, H0 = city.def.handling;
  const H = { ...H0, topSpeed: H0.topSpeed * up('topSpeed'), acceleration: H0.acceleration * up('acceleration'), steering: H0.steering * up('steering'), grip: H0.grip * up('grip') };
  const HOLE = Math.min(1, 0.55 + Math.max(0, tune.mods.suspension) / 100); // quanta velocità resta dopo una buca
  const L = city.def.look, ST = city.def.street;
  const vector = ground && city.def.id === 'eur' && L.vectorMap;
  const walkIn = vector && ST.onFoot ? route.walkIn : undefined;
  const worldPerMetre = S / 1.6;
  const classic = vector && route.vehicle === 'vehicle.auto';
  const WALK = (vector ? 1.65 * worldPerMetre : 190 * V) * ST.walkSpeed;
  const toKmh = (speed: number) => vector ? speed * 3.6 / worldPerMetre : speed * .16 / V;
  const TOP = (vector ? 94 / .85 * worldPerMetre / 3.6 : 780 * V) * H.topSpeed;
  const RADIUS = vector ? .77 * worldPerMetre : 44 * K;
  const boundaryBand = GD.boundary * S;
  const arriveRadius = vector ? roadWidth * GD.arriveRadius : roadWidth * .6 + RADIUS;
  const toMeters = (distance: number) => Math.round(distance / (vector ? worldPerMetre : 12 * K));
  const turns = vector ? routeTurns(main) : [];
  const routeStep = city.mainLength / last;
  const clearGps = vector ? main.map((p, i) => {
    const prev = main[Math.max(0, i - 1)];
    return [0, .25, .5, .75, 1].every(t => !eurPaintAt((prev.x + (p.x - prev.x) * t) / S, (prev.y + (p.y - prev.y) * t) / S));
  }) : [];
  const setup = { ...H, classic: vector, offroad: vector ? Math.min(.38, H.offroad) : H.offroad, speedScale: V, topSpeed: TOP / V };
  const dynamics = (length = SZ.player.length * worldPerMetre, width = SZ.player.width * worldPerMetre) => createCarDynamics(vector ? {
    length: length / (100 * V),
    width: width / (100 * V),
    wheelbase: length * .62 / (100 * V),
  } : undefined);
  const label = (size: number, stroke: number) => ({
    fontFamily: theme.fonts.heading ?? theme.fonts.body,
    fontSize: `${Math.round(size * K * (vector ? .5 : 1))}px`,
    fontStyle: 'bold',
    color: P.hud.text,
    stroke: P.hud.textOutline,
    strokeThickness: Math.round(stroke * K * (vector ? .5 : 1)),
    resolution: vector ? 6 : 1,
  });
  return class DriveScene extends Phaser.Scene {
    showMapTiles?: (cam: Phaser.Cameras.Scene2D.Camera) => void;
    nightLights: (Phaser.GameObjects.Image | Phaser.GameObjects.Arc)[] = [];
    dayApplied?: boolean;
    tyreMarks = new TyreMarks({ ...city.def.tyreMarks, color: tint(P.effects.tyreMarks) });
    skidAmount = 0; nextSmoke = 0;
    police?: Npc;
    policeTarget?: number; policeScanAt = 0; policeDispatchAt = 0; sirenAt = 0;
    trafficRandom = rng(city.def.seed * 27 + 23);
    wrongWayFor = 0; wrongWayFines = 0;
    car!: Phaser.GameObjects.Image; gps!: Phaser.GameObjects.Graphics; skid!: Phaser.GameObjects.Graphics; beacon!: Phaser.GameObjects.Arc;
    x = main[0].x; y = main[0].y; heading = 0; vx = 0; vy = 0; lookX = 0; lookY = 0;
    stepCar = dynamics();
    steerAngle = 0; yaw = 0; weightShift = 0; reverseWait = 0; slip = 0;
    streetNotice?: StreetNotice;
    speaking?: { npc: Npc; line: DriverSpeech };
    trafficReactionAt = 0;
    trafficReactions = 0; cameoIndex = 0;
    practiced = 0;
    pedestrians: Pedestrian[] = [];
    talkTarget?: Pedestrian;
    footSpeech?: { person: Pedestrian; line: DriverSpeech };
    footGoal?: Pt;
    footMarker?: Phaser.GameObjects.Container;
    walkAssist = false;
    offRoadFor = 0; rejoinAt = 0; rejoinPoint?: Pt; rejoinDirect = false;
    index = 0; elapsed = 0; total = 0; combo = 0; arrived = false; arriveT = 0; handed = false;
    beamsReach = 0; rearGlow?: Phaser.GameObjects.Image;
    carShadow!: Phaser.GameObjects.Image; beams: Phaser.GameObjects.Image | null = null; halo: Phaser.GameObjects.Image | null = null; puffs: Phaser.GameObjects.Particles.ParticleEmitter | null = null; tick = 0; lastBump = 0; clock = 0;
    /** Guida sui binari del GPS: autopilota, oppure traino quando il tempo stringe. */
    /** Strade e acqua lette dalla mappa, un valore per pixel (solo quando si guida sulla mappa). */
    mask: Uint8Array | null = null; mw = 0; mh = 0;
    rail = false; towing = false; p = 0; lateral = 0; blend = 1; from = { x: 0, y: 0, h: 0 };
    items: { index: number; x: number; y: number; offset: number; credits: number; img: Phaser.GameObjects.Image; taken: boolean; missed: boolean }[] = [];
    npcs: Npc[] = [];
    /** A piedi o al volante; `ride` è il veicolo in uso (o l'ultimo lasciato), `parked` quelli fermi in cui si può salire. */
    onFoot = false; ride!: Ride; parked: Ride[] = []; walker!: Phaser.GameObjects.Image; actionSeen = controls.action; hornSeen = controls.horn; prompt = ''; said = 0;
    quests: { x: number; y: number; outcome: string; label: string }[] = []; nearQuest: string | undefined; questDone = false;
    holes: { x: number; y: number; hit: number }[] = []; wardens: { x: number; y: number; last: number }[] = [];
    debugInk?: Phaser.GameObjects.Graphics;
    debugLastSample = 0;
    debugBumps = 0;
    debugImpact?: number;
    get cameraTuning() { return diagnostics?.current?.camera ?? city.def.camera; }

    preload() {
      for (const id of new Set([...(vector ? [TX.asphalt, TX.grass, TX.stone] : []), TX.walkHead, route.vehicle, route.pickupAsset, ...route.quests.flatMap((q) => { const c = project.characters[q.character]; return c ? [c.avatar] : []; }), ...(ground ? [city.def.background] : []), ...city.landmarks.flatMap((l) => (l.image ? [l.image] : []))])) {
        const url = assetUrl(project, id); if (!url) continue;
        const a = project.manifest.assets[id];
        if (a.path.endsWith('.svg')) this.load.svg(id, url, { width: a.width, height: a.height }); else this.load.image(id, url);
      }
    }

    create() {
      if (import.meta.env.DEV) (window as unknown as { __drive?: unknown }).__drive = this; // solo in sviluppo: i test guardano dentro la scena
      const g = this.add.graphics().setDepth(vector ? -20 : 0);
      g.fillStyle(tint(P.classic.grass), 1).fillRect(-3000, -3000, city.width + 6000, city.height + 6000); // prato oltre i confini: la camera non si blocca ai bordi
      const lamps: { x: number; y: number; roadX: number; roadY: number; angle: number }[] = [];
      if (L.lamps > 0) {
        const spacing = L.lamps * S;
        for (const road of city.roads) {
          let run = spacing / 2, side = 1;
          for (let i = 1; i < road.length && lamps.length < 700; i++) {
            const a = road[i - 1], b = road[i];
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            if (!len) continue;
            const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
            for (; run < len && lamps.length < 700; run += spacing, side = -side) {
              const x = a.x + ux * run, y = a.y + uy * run;
              const edge = roadWidth * .62 * side, reflection = roadWidth * .19 * side;
              lamps.push({ x: x - uy * edge, y: y + ux * edge, roadX: x - uy * reflection, roadY: y + ux * reflection, angle: Math.atan2(uy, ux) });
            }
            run -= len;
          }
        }
      }
      if (vector) {
        const { width, height, surface, trees } = eurTerrain(mapStyle.curb);
        this.mw = width; this.mh = height; this.mask = surface;
        if (walkIn) this.footGoal = eurWalkIn(end,{x:walkIn.toward.x*S,y:walkIn.toward.y*S},S,(x,y)=>this.under(x,y));
        const night = drawEurVector(this, S, { length: L.shadow, opacity: L.shadowOpacity }, trees, false, mapStyle);
        const day = drawEurVector(this, S, { length: L.shadow * L.dayShadowScale, opacity: L.dayShadowOpacity }, trees, true, mapStyle);
        let lastDay: boolean | undefined;
        this.showMapTiles = (cam) => {
          if (lastDay !== controls.day) (controls.day ? night : day)(cam, false);
          (controls.day ? day : night)(cam);
          lastDay = controls.day;
        };
        createEurVehicleSprites(this, P.vehicles);
        createEurPeopleSprites(this, P.people);
        createLuigiWalkSprites(this,P.people.luigi,TX.walkHead,controls.outfit,controls.hat);
        drawEurMaterials(this, S, surface, mapStyle);
        const fade = document.createElement('canvas');
        fade.width = 96; fade.height = 1;
        const edge = fade.getContext('2d')!;
        const gradient = edge.createLinearGradient(0, 0, 96, 0);
        gradient.addColorStop(0, P.map.edgeFade + 'f0');
        gradient.addColorStop(.4, P.map.edgeFade + 'a0');
        gradient.addColorStop(1, P.map.edgeFade + '00');
        edge.fillStyle = gradient; edge.fillRect(0, 0, 96, 1);
        this.textures.addCanvas('eur-edge-fade', fade);
        for (const [x, y, angle, length] of [
          [boundaryBand / 2, city.height / 2, 0, city.height],
          [city.width - boundaryBand / 2, city.height / 2, Math.PI, city.height],
          [city.width / 2, boundaryBand / 2, Math.PI / 2, city.width],
          [city.width / 2, city.height - boundaryBand / 2, -Math.PI / 2, city.width],
        ]) this.add.image(x, y, 'eur-edge-fade').setDisplaySize(boundaryBand, length).setRotation(angle).setDepth(-6);
      } else if (ground && this.textures.exists(city.def.background)) {
        // La mappa illustrata è il terreno: strade e acqua si leggono dai suoi colori.
        const src = this.textures.get(city.def.background).getSourceImage() as HTMLImageElement;
        const cv = document.createElement('canvas'); cv.width = this.mw = Math.round(city.width / S); cv.height = this.mh = Math.round(city.height / S);
        const cx = cv.getContext('2d', { willReadFrequently: true })!; cx.drawImage(src, 0, 0, cv.width, cv.height);
        const source = cx.getImageData(0, 0, cv.width, cv.height);
        this.mask = groundMask(source.data, cv.width, cv.height, city.def.detect);
        const key = 'lit-eur-map';
        if (L.relief > 0) {
          const density = Math.max(1, Math.min(2, 3000 / Math.max(cv.width, cv.height), src.naturalWidth / cv.width));
          const detail = document.createElement('canvas');
          detail.width = Math.round(cv.width * density); detail.height = Math.round(cv.height * density);
          const paint = detail.getContext('2d', { willReadFrequently: true })!;
          paint.drawImage(src, 0, 0, detail.width, detail.height);
          const pixels = paint.getImageData(0, 0, detail.width, detail.height);
          const visualMask = groundMask(pixels.data, detail.width, detail.height, { ...city.def.detect, tolerance: 0 });
          const reflections = L.glow > 0 ? lamps.map(l => ({ x: l.roadX * density / S, y: l.roadY * density / S, angle: l.angle })) : [];
          const art = lightCity(pixels, visualMask, L.relief, L.shadow, L.shadowOpacity, density, reflections, L.lampColor);
          if (this.textures.exists(key)) this.textures.remove(key);
          this.textures.addCanvas(key, art);
        }
        this.add.image(0, 0, L.relief > 0 ? key : city.def.background)
          .setOrigin(0).setDisplaySize(city.width, city.height).setTint(hexToNumber(L.tint));
        if (L.relief === 0 && L.shadow > 0) {
          const m = this.mask, w = this.mw, h = this.mh, sh = cx.createImageData(w, h), n = Math.round(L.shadow), shade = channels(P.classic.mapShadow);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x; if (m[i] === SOLID) continue;
            for (let k = 1; k <= n; k++) { const sx = x - k, sy = y - k; if (sx < 0 || sy < 0) break; if (m[sy * w + sx] === SOLID) { sh.data[i * 4 + 3] = 255 * (1 - (k - 1) / (n * 1.6)); sh.data.set(shade, i * 4); break; } }
          }
          const raw = document.createElement('canvas'); raw.width = w; raw.height = h; raw.getContext('2d')!.putImageData(sh, 0, 0);
          cx.clearRect(0, 0, w, h); cx.filter = 'blur(1.1px)'; cx.drawImage(raw, 0, 0); cx.filter = 'none'; // bordo morbido: niente scalini
          if (this.textures.exists('city-shade')) this.textures.remove('city-shade');
          this.textures.addCanvas('city-shade', cv);
          this.add.image(0, 0, 'city-shade').setOrigin(0).setDisplaySize(city.width, city.height).setAlpha(L.shadowOpacity);
        }
      } else {
        const fills = { water: tint(P.classic.water), park: tint(P.classic.park), plaza: tint(P.classic.plaza) };
        for (const a of city.areas) g.fillStyle(fills[a.kind], 1).fillPoints(a.points.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
        const stroke = (width: number, color: number, alpha = 1) => { g.lineStyle(width, color, alpha); for (const r of city.roads) g.strokePoints(r.map((p) => new Phaser.Math.Vector2(p.x, p.y)), false, false); };
        stroke(roadWidth + 68, tint(P.classic.sidewalk)); stroke(roadWidth, tint(P.classic.road));
        // Giunzioni tonde: senza, gli incroci e le curve mostrano spigoli vuoti.
        g.fillStyle(tint(P.classic.road), 1); for (const r of city.roads) for (const p of [r[0], r.at(-1)!]) g.fillCircle(p.x, p.y, roadWidth / 2);
        g.lineStyle(7, tint(P.classic.roadLine), 0.75);
        for (const r of city.roads) for (let i = 0; i < r.length - 1; i++) {
          const a = r[i], b = r[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / (len || 1), uy = (b.y - a.y) / (len || 1);
          if (len < 60) { if (i % 6 < 3) g.lineBetween(a.x, a.y, b.x, b.y); continue; }
          for (let d = 30; d + 50 < len; d += 120) g.lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * (d + 50), a.y + uy * (d + 50));
        }
      }
      this.skid = this.add.graphics(); this.gps = this.add.graphics();
      // Destinazione: piazzola, faro pulsante e nome.
      this.add.circle(end.x, end.y, (vector ? arriveRadius : roadWidth * .75), tint(P.hud.destination), vector ? .14 : .3);
      this.beacon = this.add.circle(end.x, end.y, (vector ? arriveRadius : roadWidth * .5)).setStrokeStyle(vector ? 4 : 12, tint(P.hud.destination), 1);
      if (this.footGoal) {
        const {x,y}=this.footGoal;
        const ring=this.add.circle(0,0,1.42*worldPerMetre,tint(P.hud.footGoal),.23).setStrokeStyle(.16*worldPerMetre,tint(P.hud.footPath));
        const dot=this.add.circle(0,0,.33*worldPerMetre,tint(P.hud.footDot),.94);
        this.footMarker=this.add.container(x,y,[ring,dot]).setDepth(5).setVisible(false);
        this.tweens.add({targets:ring,scale:1.35,alpha:.45,duration:670,yoyo:true,repeat:-1});
      }
      if (!vector) this.tweens.add({ targets: this.beacon, scale: 1.7, alpha: 0, duration: 1100, repeat: -1 });

      const pickupSize = (vector ? 60 : 72) * K;
      for (const pk of route.pickups) {
        const index = Math.round(pk.at * last), pos = poseOnRoute(main, pk.at, pk.offset * roadWidth * (vector ? .055 : .28));
        this.items.push({ index, x: pos.x, y: pos.y, offset: pk.offset, credits: pk.credits, img: this.add.image(pos.x, pos.y, route.pickupAsset).setDisplaySize(pickupSize, pickupSize), taken: false, missed: false });
      }
      for (const i of this.items) this.tweens.add({ targets: i.img, scale: i.img.scale * 1.15, duration: 500, yoyo: true, repeat: -1 });

      const shadow = this.add.graphics(); shadow.fillStyle(tint(P.classic.shade), 0.28);
      for (const b of city.buildings) shadow.fillRect(b.x + 16, b.y + 20, b.w, b.h);

      // Sagoma delle auto del traffico: bianca, colorata poi con una tinta diversa per ciascuna.
      const shape = this.make.graphics({}, false); shape.fillStyle(TINT_BASE, 1).fillRoundedRect(0, 0, 128, 70, 20); shape.fillStyle(tint(P.classic.vehicleGlass), 1).fillRoundedRect(26, 9, 26, 52, 7).fillRoundedRect(84, 11, 20, 48, 7);
      shape.generateTexture('npc', 128, 70); shape.destroy();
      // Traffico: auto che vanno avanti e indietro sulle altre strade, tenendo la destra.
      const rand = rng(city.def.seed * 7919 + 13); const paint = P.classic.carPaints.map(tint);
      const tex = (key: string, w: number, h: number, draw: (s: Phaser.GameObjects.Graphics) => void) => { const s = this.make.graphics({}, false); draw(s); s.generateTexture(key, w, h); s.destroy(); };
      tex('scooter', 76, 34, (s) => { s.fillStyle(TINT_BASE, 1).fillRoundedRect(0, 10, 76, 14, 7); s.fillStyle(tint(P.classic.vehicleGlass), 1).fillEllipse(34, 17, 22, 30); s.fillStyle(tint(P.classic.helmet), 1).fillCircle(38, 17, 9); });
      tex('bus', 250, 78, (s) => { s.fillStyle(TINT_BASE, 1).fillRoundedRect(0, 0, 250, 78, 14); s.fillStyle(tint(P.classic.vehicleGlass), 1).fillRoundedRect(216, 8, 22, 62, 6); for (let x = 22; x < 200; x += 44) s.fillRoundedRect(x, 5, 30, 8, 3).fillRoundedRect(x, 65, 30, 8, 3); });
      tex('walker', 44, 44, (s) => { s.fillStyle(tint(P.classic.walker), 1).fillEllipse(20, 22, 20, 38); s.fillStyle(tint(P.classic.walkerHair), 1).fillCircle(23, 22, 10); });
      tex('vigile', 52, 52, (s) => { s.fillStyle(tint(P.classic.warden), 1).fillEllipse(24, 26, 22, 40); s.fillStyle(tint(P.classic.wardenCap), 1).fillCircle(27, 26, 12); s.fillStyle(tint(P.classic.wardenPaddle), 1).fillCircle(40, 6, 6); });
      // I veicoli dell'EUR viaggiano nella rete stradale direzionale.
      const spawn = (kind: Npc['kind'], count: number, key: string, speed: number, r: number, tint: (i: number) => number) => {
        for (let i = 0; i < count && city.roads.length > 1; i++) {
          const road = 1 + Math.floor(rand() * (city.roads.length - 1)); const line = city.roads[road];
          let len = 0; for (let k = 1; k < line.length; k++) len += Math.hypot(line[k].x - line[k - 1].x, line[k].y - line[k - 1].y);
          const d = rand() * len, dir = rand() < .5 ? 1 : -1, cruise = (vector ? (TT.speedKmh + rand() * TT.speedSpreadKmh) * worldPerMetre / 3.6 : (200 + rand() * 160) * V) * speed;
          const sprite = !vector ? key : kind === 'auto' ? `eur-auto-${i % P.vehicles.bodies.length}` : `eur-${kind}`;
          const img = this.add.image(0, 0, sprite);
          if (vector) {
            const size = kind === 'bus' ? SZ.bus : kind === 'scooter' ? SZ.scooter : SZ.car;
            img.setDisplaySize(size.length * worldPerMetre, size.width * worldPerMetre);
          } else img.setScale(K).setTint(tint(i));
          const npc: Npc = { kind, road, len, d, dir, speed: cruise, cruise, r, phase: rand() * 6, scared: 0, x: -9999, y: -9999, img };
          if (vector) {
            const progress = (this.npcs.length % 8) / 8;
            const anchor = poseOnRoute(main, progress < .26 ? progress * .45 : progress);
            const trip = eurTrafficTrip(anchor, S, this.trafficRandom, kind === 'bus');
            if (!trip?.length) { img.destroy(); continue; }
            this.installTrip(npc, trip, .04 + rand() * .23);
          }
          this.npcs.push(npc);
        }
      };
      spawn('auto', city.def.traffic, 'npc', 1, 52 * K, (i) => paint[i % paint.length]);
      spawn('scooter', ST.scooters, 'scooter', vector ? TT.scooterPace : 1.5, 26 * K, (i) => paint[(i + 1) % paint.length]);
      spawn('bus', ST.buses, 'bus', TT.busPace, 96 * K, () => tint(P.classic.bus));

      // Vita di strada lungo il percorso: buche, auto in doppia fila con le quattro frecce, vigili sul marciapiede.
      const along = (count: number, lateral: (side: number) => number, place: (pose: { x: number; y: number; angle: number }, i: number) => void) => {
        for (let i = 0; i < count; i++) {
          const at = 0.07 + (0.86 * (i + 0.2 + rand() * 0.6)) / count, side = rand() < 0.5 ? -1 : 1;
          const busy = (sd: number) => route.pickups.some((pk) => Math.abs(pk.at - at) < 0.035 && pk.offset * sd > 0.2);
          place(poseOnRoute(main, at, lateral(busy(side) ? -side : side)), i);
        }
      };
      const holes = this.add.graphics();
      along(ST.potholes, (sd) => sd * rand() * roadWidth * 0.2, (q) => {
        if (this.under(q.x, q.y) !== ROAD) return;
        holes.fillStyle(tint(P.map.potholeRim), 0.2).fillEllipse(q.x, q.y, 58 * K, 40 * K); holes.fillStyle(tint(P.map.pothole), 0.6).fillEllipse(q.x + 2 * K, q.y + 2 * K, 44 * K, 28 * K);
        this.holes.push({ x: q.x, y: q.y, hit: -9 });
      });
      along(ST.doubleParked, (sd) => sd * roadWidth * 0.34, (q, i) => {
        if (this.under(q.x, q.y) !== ROAD) return;
        const img = this.add.image(q.x, q.y, vector ? `eur-auto-${(i + 2) % P.vehicles.bodies.length}` : 'npc').setScale(K).setRotation(q.angle);
        if (vector) img.setDisplaySize(SZ.car.length * worldPerMetre, SZ.car.width * worldPerMetre);
        else img.setTint(paint[(i + 2) % paint.length]);
        const hazard = this.add.graphics().setPosition(q.x, q.y).setRotation(q.angle); hazard.fillStyle(tint(P.lights.hazard), 1);
        for (const [hx, hy] of [[-58, -30], [-58, 30], [58, -30], [58, 30]]) hazard.fillCircle(hx * K, hy * K, 9 * K);
        this.tweens.add({ targets: hazard, alpha: 0.05, duration: 380, yoyo: true, repeat: -1 });
        this.parked.push({ img, x: q.x, y: q.y, heading: q.angle, rot: 0, hazard });
      });
      along(ST.wardens, (sd) => sd * roadWidth * 0.62, (q) => {
        this.person('warden', q.x, q.y).setRotation(q.angle + Math.PI / 2);
        this.wardens.push({ x: q.x, y: q.y, last: -9 });
      });
      if (vector && ST.pedestrians) {
        const used = new Set<Pt[]>(), zebras = new Set<Crossing>();
        for (let i=0;i<ST.pedestrians;i++) {
          const anchor=poseOnRoute(main,i/(ST.pedestrians+1));
          const zebra=i%3===0 ? eurPedCrossing(anchor,S,(x,y)=>this.under(x,y),zebras) : undefined;
          const path=zebra ?? eurSidewalk(anchor,S,(x,y)=>this.under(x,y)===0,used);
          if (!path) continue;
          const progress=zebra ? 0 : .12+rand()*.76;
          const p=poseOnRoute(path.points,progress);
          const style=(['rose','sand','mint'] as const)[i%3];
          const img=this.person(style,p.x,p.y).setRotation(p.angle);
          this.pedestrians.push({img,style,path,d:path.length*progress,dir:zebra||rand()>.5 ? 1 : -1,
            pace:(TT.pedestrianPace+rand()*TT.pedestrianPaceSpread)*worldPerMetre,crossing:!!zebra,holdUntil:0,chatUntil:0,nextChat:0});
        }
        // Un passante alla sosta dà indicazioni anche quando il traffico è lontano.
        if (this.footGoal) {
          const goal=this.footGoal;
          const local=eurSidewalk(goal,S,(x,y)=>this.under(x,y)===0,used);
          const offset=[[-.9,.9],[.9,.9],[-.9,-.9],[.9,-.9]]
            .map(([dx,dy])=>({x:goal.x+dx*S,y:goal.y+dy*S})).find(p=>this.under(p.x,p.y)===0) ?? goal;
          const path=local && local.points.some(p=>Math.hypot(p.x-goal.x,p.y-goal.y)<5*S) ? local : {points:[offset,offset],length:0};
          const p=path.length ? path.points.reduce((best,p)=>Math.hypot(p.x-goal.x,p.y-goal.y)<Math.hypot(best.x-goal.x,best.y-goal.y)?p:best) : offset;
          const d=path.length ? path.points.slice(0,path.points.indexOf(p)+1).reduce((sum,p,i,arr)=>i?sum+Math.hypot(p.x-arr[i-1].x,p.y-arr[i-1].y):0,0) : 0;
          this.pedestrians.push({img:this.person('sand',p.x,p.y),style:'sand',path,d,dir:1,pace:worldPerMetre,
            crossing:false,holdUntil:0,chatUntil:0,nextChat:0});
        }
      }

      // Sfide di strada: qualcuno aspetta sul marciapiede. Fermarsi è una scelta: il GPS tira dritto.
      for (const q of route.quests) {
        const pos = poseOnRoute(main, q.at, q.offset * roadWidth * 0.5), who = project.characters[q.character], size = 150 * K;
        const ring = this.add.circle(pos.x, pos.y, size * 0.62).setStrokeStyle(10 * K, tint(P.hud.quest), 1);
        this.tweens.add({ targets: ring, scale: 1.5, alpha: 0, duration: 900, repeat: -1 });
        this.add.circle(pos.x, pos.y, size * 0.56, tint(P.hud.quest), 1);
        if (who && this.textures.exists(who.avatar)) { // ritratto tondo: ritagliato su una tela, così vale con qualsiasi motore grafico
          const key = `quest.${q.id}`, src = this.textures.get(who.avatar).getSourceImage() as HTMLImageElement, side = Math.min(src.width, src.height);
          if (!this.textures.exists(key)) { const c = this.textures.createCanvas(key, 256, 256)!; const x = c.getContext(); x.beginPath(); x.arc(128, 128, 128, 0, Math.PI * 2); x.clip(); x.drawImage(src, (src.width - side) / 2, 0, side, side, 0, 0, 256, 256); c.refresh(); }
          this.add.image(pos.x, pos.y, key).setDisplaySize(size, size);
        }
        const tag = this.add.text(pos.x, pos.y - size * 0.95, q.label || (who?.name ?? ''), { ...label(76, 14), color: P.hud.textHighlight }).setOrigin(0.5).setDepth(50);
        this.tweens.add({ targets: tag, y: tag.y - 14 * K, duration: 600, yoyo: true, repeat: -1 });
        this.quests.push({ x: pos.x, y: pos.y, outcome: q.outcome, label: q.label || (who?.name ?? '') });
      }

      // Fumo di gomme e polvere: una nuvoletta riusata.
      if (L.lamps > 0 || L.glow > 0) {
        // Luce «finta ma convincente»: chiazze additive sopra la mappa scurita dalla tinta. Niente calcolo dei raggi: lampioni, fari e aloni.
        if (this.textures.exists('light')) this.textures.remove('light');
        const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d')!; const gr = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 256, 256); this.textures.addCanvas('light', cv);
      }
      const lampTint = hexToNumber(L.lampColor);
      for (const { x, y, roadX, roadY, angle } of lamps) {
        if (vector && this.under(roadX, roadY) === ROAD) {
          this.nightLights.push(this.add.image(roadX, roadY, 'light').setDisplaySize(21 * S, 5 * S).setTint(lampTint)
            .setAlpha(.16 + .34 * L.glow).setRotation(angle).setDepth(vector ? -10.6 : 0).setBlendMode(Phaser.BlendModes.ADD));
        }
        const haloSize = roadWidth * (3 - L.relief);
        this.nightLights.push(this.add.image(x, y, 'light').setDisplaySize(haloSize, haloSize).setTint(lampTint)
          .setAlpha(.3 * L.glow).setDepth(vector ? -10.6 : 0).setBlendMode(Phaser.BlendModes.ADD));
        this.nightLights.push(this.add.circle(x, y, roadWidth * .047, tint(P.lights.lampBulb), .95));
      }
      if (L.glow > 0) {
        for (const n of this.npcs) n.light = this.add.image(-9999, -9999, 'light').setDisplaySize(230 * K, 230 * K).setTint(tint(P.lights.headlightGlow)).setAlpha(0.55 * L.glow).setDepth(vector ? -10.6 : 0).setBlendMode(Phaser.BlendModes.ADD);
        this.halo = this.add.image(this.x, this.y, 'light').setDisplaySize(520 * K, 520 * K).setTint(tint(P.lights.headlightGlow)).setAlpha(0.5 * L.glow).setDepth(vector ? -10.6 : 0).setBlendMode(Phaser.BlendModes.ADD);
      }
      if (vector) {
        const pos = poseOnRoute(main, .3);
        const img = this.add.image(pos.x, pos.y, 'eur-police').setDisplaySize(SZ.police.length * worldPerMetre, SZ.police.width * worldPerMetre).setRotation(pos.angle);
        const beacon = this.textures.exists('light') ? this.add.image(pos.x, pos.y, 'light').setDisplaySize(45 * S, 45 * S)
          .setTint(tint(P.lights.policeBeacon)).setDepth(-10.6).setBlendMode(Phaser.BlendModes.ADD).setVisible(false) : undefined;
        this.police = { kind: 'police', road: 0, len: city.mainLength, d: city.mainLength * .3, dir: 1,
          speed: PO.patrolKmh * worldPerMetre / 3.6, cruise: PO.pursuitKmh * worldPerMetre / 3.6, r: 52 * K, x: pos.x, y: pos.y, phase: 0, scared: 0, img, beacon };
        const trip = eurTrafficTrip(pos, S, this.trafficRandom);
        if (trip?.length) {
          this.installTrip(this.police, trip, .09);
          this.npcs.push(this.police);
        } else {
          img.destroy(); beacon?.destroy(); this.police = undefined;
        }
      }
      const puff = this.make.graphics({}, false); puff.fillStyle(TINT_BASE, 1).fillCircle(16, 16, 16); puff.generateTexture('puff', 32, 32); puff.destroy();
      this.puffs = this.add.particles(0, 0, 'puff', { lifespan: 520, speed: { min: 10 * K, max: 60 * K }, scale: { start: 0.5 * K, end: 2 * K }, alpha: { start: 0.42, end: 0 }, emitting: false });
      const vehicle = classic ? 'eur-cinquecento' : route.vehicle;
      const a = project.manifest.assets[route.vehicle];
      const cw = classic ? SZ.player.length * worldPerMetre : vector ? SZ.car.width * worldPerMetre : (a ? (136 * a.width) / a.height : 80) * K;
      const chh = classic ? SZ.player.width * worldPerMetre : vector ? SZ.car.length * worldPerMetre : 136 * K;
      this.carShadow = this.add.image(this.x, this.y, vehicle).setDisplaySize(cw, chh).setTint(tint(P.effects.carShadow)).setAlpha(0.38); this.carShadow.tintMode = Phaser.TintModes.FILL;
      if (L.headlights) {
        const key = 'headlight-pair';
        if (this.textures.exists(key)) this.textures.remove(key);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        for (const x of [108, 148]) {
          ctx.save();
          ctx.translate(x, 131);
          ctx.scale(.37, 1);
          const light = ctx.createRadialGradient(0, 0, 2, 0, 0, 118);
          light.addColorStop(0, P.lights.beamCore + '96');
          light.addColorStop(.4, P.lights.beam + '4d');
          light.addColorStop(1, P.lights.beam + '00');
          ctx.fillStyle = light;
          ctx.fillRect(-120, -120, 240, 240);
          ctx.restore();
        }
        this.textures.addCanvas(key, canvas);
        if (vector && this.textures.exists('light')) {
          this.rearGlow = this.add.image(this.x, this.y, 'light').setDisplaySize(78 * K, 68 * K)
            .setTint(tint(P.lights.brake)).setAlpha(.16).setDepth(-10.6).setBlendMode(Phaser.BlendModes.ADD);
        }
        this.beamsReach = 355 * K;
        this.beams = this.add.image(this.x, this.y, key).setOrigin(.5, 1.02).setDepth(vector ? -10.6 : 0)
          .setDisplaySize(370 * K, 355 * K).setBlendMode(Phaser.BlendModes.ADD);
      }
      this.car = this.add.image(this.x, this.y, vehicle).setDisplaySize(cw, chh);
      if (tune.paint) this.car.setTint(hexToNumber(tune.paint));
      this.ride = { img: this.car, x: this.x, y: this.y, heading: 0, rot: classic ? 0 : Math.PI / 2 };
      this.walker = vector ? this.add.image(this.x,this.y,luigiWalkTexture(controls.outfit,controls.hat))
        .setDisplaySize(SZ.walker.length*worldPerMetre,SZ.walker.width*worldPerMetre).setDepth(4).setVisible(false)
        : this.person('driver',this.x,this.y).setVisible(false);
      this.heading = poseOnRoute(main, 0).angle; this.rail = controls.autopilot;

      const top = this.add.graphics(); const tones = P.classic.buildings.map(tint), shade = tint(P.classic.shade), gloss = tint(P.classic.highlight);
      for (const b of city.buildings) {
        if (b.tone < 0) continue; // i luoghi riconoscibili si disegnano a parte
        top.fillStyle(tones[b.tone % tones.length], 1).fillRect(b.x, b.y, b.w, b.h);
        top.fillStyle(gloss, 0.16).fillRect(b.x + 14, b.y + 14, b.w - 28, b.h - 28);
        top.fillStyle(shade, 0.18).fillRect(b.x + b.w * 0.6, b.y + b.h * 0.2, b.w * 0.2, b.h * 0.16);
      }
      for (const t of city.trees) { top.fillStyle(shade, 0.22).fillCircle(t.x + 10, t.y + 12, t.r); top.fillStyle(tint(P.classic.tree), 1).fillCircle(t.x, t.y, t.r); top.fillStyle(gloss, 0.12).fillCircle(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.45); }
      const paintOf = (c: string) => hexToNumber(c.startsWith('token:') ? tokenColor(theme, c.slice(6), P.classic.landmark) : c);
      for (const l of city.landmarks) {
        const x = l.x - l.w / 2, y = l.y - l.h / 2;
        if (ground && !l.image) { // sulla mappa basta un segnaposto con il nome
          const r = (l.featured ? 44 : 26) * K * (vector ? .67 : 1);
          const model = vector ? monumentPosition(l.id, MONUMENTS) : undefined;
          const px = model ? model.x * S : l.x, py = model ? model.y * S : l.y;
          if (l.featured) this.tweens.add({ targets: this.add.circle(px, py, r).setStrokeStyle(10 * K, paintOf(l.color), 1), scale: 2.4, alpha: 0, duration: 1400, repeat: -1 });
          top.fillStyle(tint(P.hud.markerShadow), 0.25).fillCircle(px + 4 * K, py + 6 * K, r);
          top.fillStyle(paintOf(l.color), 1).fillCircle(px, py, r);
          top.lineStyle(8 * K, tint(P.hud.markerOutline), 1).strokeCircle(px, py, r);
          if (l.label) this.add.text(px, py - r - 28 * K, l.label, l.featured ? { ...label(72, 14), color: P.hud.textHighlight } : label(60, 12)).setOrigin(0.5);
          continue;
        }
        if (l.image && this.textures.exists(l.image)) this.add.image(l.x, l.y, l.image).setDisplaySize(l.w, l.h);
        else if (l.shape === 'water') { top.fillStyle(paintOf(l.color), 1).fillRoundedRect(x, y, l.w, l.h, Math.min(l.w, l.h) / 2); top.lineStyle(8, gloss, 0.25); for (let k = 1; k <= 3; k++) top.lineBetween(x + l.w * 0.2, y + (l.h * k) / 4, x + l.w * (0.45 + 0.1 * k), y + (l.h * k) / 4); }
        else if (l.shape === 'circle') { const r = Math.min(l.w, l.h) / 2; top.fillStyle(shade, 0.28).fillCircle(l.x + 16, l.y + 20, r); top.fillStyle(paintOf(l.color), 1).fillCircle(l.x, l.y, r); top.lineStyle(10, shade, 0.12).strokeCircle(l.x, l.y, r * 0.62); top.fillStyle(gloss, 0.3).fillCircle(l.x, l.y, r * 0.22); }
        else { // palazzo a portici: una fila di archi scuri lungo il bordo
          top.fillStyle(shade, 0.28).fillRect(x + 16, y + 20, l.w, l.h); top.fillStyle(paintOf(l.color), 1).fillRect(x, y, l.w, l.h);
          top.fillStyle(shade, 0.22); for (let ax = x + 24; ax < x + l.w - 30; ax += 46) { top.fillRect(ax, y + 16, 22, 26); top.fillRect(ax, y + l.h - 42, 22, 26); }
          for (let ay = y + 58; ay < y + l.h - 70; ay += 46) { top.fillRect(x + 16, ay, 26, 22); top.fillRect(x + l.w - 42, ay, 26, 22); }
        }
        if (l.label) this.add.text(l.x, l.y, l.label, { ...label(60, 12), align: 'center', wordWrap: { width: Math.max(260, l.w) } }).setOrigin(0.5);
      }
      for (const a of city.areas) if (a.label) this.add.text(a.center.x, a.center.y, a.label, label(60, 12)).setOrigin(0.5);
      if (route.destinationLabel && !vector) this.add.text(end.x, end.y - roadWidth * 0.95 - 30 * K, route.destinationLabel, label(76, 14)).setOrigin(0.5);

      const zoom = vector ? this.eurZoom(0) : .9 * L.zoom;
      this.cameras.main.setZoom(zoom).startFollow(this.car, !vector, 0.3, 0.3);
      if (ground) this.cameras.main.setBounds(0, 0, city.width, city.height); // la mappa finisce lì: niente prato finto oltre il bordo
      if (vector) {
        const point = new Phaser.Math.Vector2();
        const camera = this.cameras.main;
        const projectSpeech = () => {
          const chat = this.footSpeech;
          const speech = this.onFoot && chat && chat.line.until > this.clock
            ? { line: chat.line, img: chat.person.img }
            : this.speaking && { line: this.speaking.line, img: this.speaking.npc.img };
          if (!speech || speech.line.until <= this.clock || this.rail) {
            hooks.onSpeechPosition();
            return;
          }
          // Proietta il centro dello sprite con la stessa matrice usata per l'auto in questo frame.
          camera.matrixCombined.transformPoint(speech.img.x, speech.img.y, point);
          hooks.onSpeechPosition(point.x >= 0 && point.x <= camera.width && point.y >= 0 && point.y <= camera.height ? point : undefined);
        };
        camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, projectSpeech);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => camera.off(Phaser.Cameras.Scene2D.Events.POST_RENDER, projectSpeech));
      }
    }

    person(style: PersonStyle, x: number, y: number) {
      if (!vector) return this.add.image(x, y, style === 'warden' ? 'vigile' : 'walker').setScale(K * 2.1);
      return this.add.image(x, y, personTexture(style)).setDisplaySize(SZ.person.length * worldPerMetre, SZ.person.width * worldPerMetre).setDepth(2);
    }

    walkFrame(speed: number) {
      return speed < .1 ? 0 : 1 + Math.floor(this.clock * 6) % 2;
    }

    /** Allarga prima nelle manovre e conserva una vista più ampia vicino alle svolte. */
    eurZoom(kmh: number, turnNear = false) {
      const CAM = this.cameraTuning;
      if (this.onFoot) return L.zoom * CAM.footZoom;
      const length = this.ride.rot === 0 ? this.car.displayWidth : this.car.displayHeight;
      const focus = Phaser.Math.Clamp(Math.sqrt(SZ.player.length * worldPerMetre / length), .67, 1.12);
      const pace = this.rail ? 1 : Phaser.Math.Clamp((kmh - CAM.openFromKmh) / (CAM.openFullKmh - CAM.openFromKmh), 0, 1);
      const opening = Math.max(turnNear ? CAM.turnOpening : 0, pace * pace * (3 - 2 * pace));
      return L.zoom * (CAM.closeZoom * focus * (1 - opening) + CAM.farZoom * opening);
    }

    reactToDriver(n: Npc) {
      if (!vector || this.rail || n.kind === 'police' || this.clock < this.trafficReactionAt || this.clock < (n.honkAt ?? 0)) return;
      n.honkAt = this.clock + TT.honkEverySec;
      hooks.onSound('driverHorn');
      const vehicleLines = n.kind === 'scooter' ? ST.lines.scooter : n.kind === 'bus' ? ST.lines.bus : undefined;
      const lines = vehicleLines?.length ? vehicleLines : ST.lines.traffic;
      const cameo = ++this.trafficReactions % TT.cameoEvery === 0 && ST.cameos.length
        ? ST.cameos[this.cameoIndex++ % ST.cameos.length] : undefined;
      this.trafficReactionAt = this.clock + (cameo ? TT.cameoGapSec : TT.lineGapSec);
      const text = cameo?.line ?? lines[Math.floor(n.phase * 17) % lines.length] ?? '';
      if (text) this.speaking = {
        npc: n,
        line: { text, character: cameo?.character, start: this.clock, until: this.clock + (cameo ? TT.cameoSec : TT.lineSec) },
      };
    }

    hitVehicle(img: Phaser.GameObjects.Image, x: number, y: number, heading: number, rotated: boolean, speed = 0) {
      const me = footprint(this.car, this.x, this.y, this.heading, this.ride.rot !== 0);
      const hit = roadContact(me, footprint(img, x, y, heading, rotated));
      if (!hit) return;
      const { nx, ny, depth } = hit;
      const separation = depth + .04;
      const px = this.x + nx * separation, py = this.y + ny * separation;
      if (!this.solid(px, py)) { this.x = px; this.y = py; }
      const closing = (this.vx - Math.cos(heading) * speed) * nx + (this.vy - Math.sin(heading) * speed) * ny;
      if (closing < 0) {
        this.vx -= closing * 1.12 * nx;
        this.vy -= closing * 1.12 * ny;
        this.yaw *= .52;
      }
      return Math.max(0, -closing);
    }

    float(text: string, color: string, x = this.x, y = this.y) {
      const t = this.add.text(x, y - 70 * K, text, { ...label(48, 10), color }).setOrigin(0.5);
      this.tweens.add({ targets: t, y: t.y - 110 * K, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    }

    /** Una battuta di strada, a rotazione: i testi stanno nei contenuti della città. */
    say(lines: string[], x = this.x, y = this.y) { if (lines.length) this.float(lines[this.said++ % lines.length], P.hud.text, x, y); }
    solid(x: number, y: number) { const u = this.under(x, y); return u === WATER || u === SOLID; }

    /** Il veicolo più vicino in cui salire: uno fermo, oppure quello di qualcun altro. */
    reach(): { ride?: Ride; npc?: Npc } | undefined {
      let best: { ride?: Ride; npc?: Npc } | undefined, min = vector ? GD.reachM * worldPerMetre : 190 * K;
      for (const r of this.parked) { const d = Math.hypot(r.x - this.x, r.y - this.y); if (d < min) { min = d; best = { ride: r }; } }
      if (ST.carjack) for (const n of this.npcs) { if (n.kind === 'police') continue; const d = Math.hypot(n.x - this.x, n.y - this.y) - n.r * 0.5; if (d < min) { min = d; best = { npc: n }; } }
      return best;
    }
    /** Si mette al volante di un veicolo. */
    mount(r: Ride) {
      this.parked = this.parked.filter((x) => x !== r); r.hazard?.destroy(); r.hazard = undefined;
      this.tyreMarks.breakTrail();
      this.ride = r; this.car = r.img;
      if (vector) this.stepCar = r.rot === 0 ? dynamics(r.img.displayWidth, r.img.displayHeight) : dynamics(r.img.displayHeight, r.img.displayWidth);
      this.x = r.x; this.y = r.y; this.heading = r.heading; this.vx = this.vy = 0; Object.assign(this, carMotion()); this.onFoot = false; controls.walking=false;
      this.walker.setVisible(false); this.walkAssist = false; this.children.bringToTop(r.img);
      this.carShadow.setTexture(r.img.texture.key).setDisplaySize(r.img.displayWidth, r.img.displayHeight).setVisible(true);
      this.cameras.main.startFollow(r.img, !vector, 0.3, 0.3); hooks.onSound('door');
    }
    /** Scende: l'auto resta dov'è, chi guida esce dal lato sinistro. */
    alight() {
      this.tyreMarks.breakTrail();
      const r = this.ride, fx = Math.cos(this.heading), fy = Math.sin(this.heading);
      r.x = this.x; r.y = this.y; r.heading = this.heading; this.parked.push(r); this.onFoot = true; controls.walking=true; this.vx = this.vy = 0;
      const offset=vector ? 1.24*worldPerMetre : 44*K;
      for(const sign of [1,-1]) {
        const sx=this.x+sign*fy*offset,sy=this.y-sign*fx*offset;
        if (!this.solid(sx,sy)) { this.x=sx; this.y=sy; break; }
      }
      this.walker.setPosition(this.x, this.y).setVisible(true); this.children.bringToTop(this.walker); this.carShadow.setVisible(false);
      this.cameras.main.startFollow(this.walker, !vector, 0.3, 0.3); hooks.onSound('door'); this.say(ST.lines.exit);
    }
    /** Sale sul veicolo a portata; se è di qualcun altro, quello resta a piedi a protestare. */
    board() {
      const t = this.reach(); if (!t) return;
      if (t.ride) return this.mount(t.ride);
      const n = t.npc!; this.npcs = this.npcs.filter((x) => x !== n); n.light?.destroy();
      if (this.speaking?.npc === n) this.speaking = undefined;
      const offset = vector ? n.img.displayHeight / 2 + .65 * worldPerMetre : 60 * K;
      const out = this.person('sand', n.x + Math.sin(n.img.rotation) * offset, n.y - Math.cos(n.img.rotation) * offset);
      this.tweens.add({ targets: out, angle: { from: -25, to: 25 }, duration: 160, yoyo: true, repeat: -1 });
      this.say(ST.lines.carjack, out.x, out.y); hooks.onCrime();
      this.mount({ img: n.img, x: n.x, y: n.y, heading: n.img.rotation, rot: 0 });
    }
    talk(person: Pedestrian) {
      const lines=ST.lines.pedestrian;
      if (!lines.length) return;
      person.chatUntil=this.clock+TT.chatSec;
      person.nextChat=this.clock+TT.chatEverySec;
      this.footSpeech={person,line:{text:lines[this.said++%lines.length],start:this.clock,until:person.chatUntil}};
    }

    walk(dt: number) {
      const pad=readPad();
      let x=(controls.right ? 1 : 0)-(controls.left ? 1 : 0)+pad.steer;
      let y=(controls.brake ? 1 : 0)-(controls.gas ? 1 : 0)+pad.walkY;
      if (this.walkAssist && this.footGoal) {
        x=this.footGoal.x-this.x; y=this.footGoal.y-this.y;
      } else if (Math.hypot(pad.steer,pad.walkY)>.1) controls.device='pad';
      const length=Math.hypot(x,y);
      const pace=WALK*(this.walkAssist ? 4.2 : 1);
      const k=Math.min(1,length)/(length||1);
      if (length>.08) this.heading=Phaser.Math.Angle.RotateTo(this.heading,Math.atan2(y,x),dt*16);
      this.vx=x*k*pace; this.vy=y*k*pace;
      const nx=this.x+this.vx*dt,ny=this.y+this.vy*dt;
      if (!this.solid(nx,ny)||this.solid(this.x,this.y)) { this.x=nx;this.y=ny; }
      else if (!this.solid(nx,this.y)) this.x=nx;
      else if (!this.solid(this.x,ny)) this.y=ny;
      this.x=Math.max(RADIUS,Math.min(city.width-RADIUS,this.x)); this.y=Math.max(RADIUS,Math.min(city.height-RADIUS,this.y));
      if (vector) {
        createLuigiWalkSprites(this,P.people.luigi,TX.walkHead,controls.outfit,controls.hat);
        const key=luigiWalkTexture(controls.outfit,controls.hat,this.walkFrame(length>.08 ? pace : 0));
        if (this.walker.texture.key!==key) this.walker.setTexture(key);
      }
      else this.walker.setScale(K*2.1*(1+(length>.08 ? .08*Math.sin(this.clock*16) : 0)));
    }

    updatePedestrian(person: Pedestrian, dt: number) {
      const {img,path,pace,style}=person;
      const gap=Math.hypot(img.x-this.x,img.y-this.y);
      const onRoad=this.under(img.x,img.y)===ROAD;
      let aim: number | undefined;
      let speed=pace;
      if (person.chatUntil>this.clock || (this.onFoot && gap<1.6*worldPerMetre && !onRoad)) {
        aim=Math.atan2(this.y-img.y,this.x-img.x);
        speed=0;
      } else if (this.clock<person.holdUntil || !path.length) speed=0;
      else if (person.crossing && !onRoad) {
        const probe=poseOnRoute(path.points,(person.d+person.dir*worldPerMetre*.9)/path.length);
        const approaching=(x:number,y:number,heading:number,speed:number)=>{
          const dx=probe.x-x,dy=probe.y-y;
          const along=dx*Math.cos(heading)+dy*Math.sin(heading);
          return speed>1 && along>0 && along<Math.max(4.5*worldPerMetre,speed*2.2)
            && Math.abs(dx*Math.sin(heading)-dy*Math.cos(heading))<1.5*worldPerMetre;
        };
        if (this.under(probe.x,probe.y)===ROAD && (
          (!this.onFoot && approaching(this.x,this.y,this.heading,Math.hypot(this.vx,this.vy)))
          || this.npcs.some(n=>approaching(n.x,n.y,n.heading??n.img.rotation,n.speed)))) speed=0;
      } else if (!onRoad && !this.onFoot && gap<2.8*worldPerMetre && Math.hypot(this.vx,this.vy)>3) {
        person.dir *= -1;
        person.holdUntil=this.clock+.62;
        speed=0;
      }
      if (speed>0) {
        person.d+=person.dir*speed*dt;
        if (person.d<0||person.d>path.length) {
          person.d=Phaser.Math.Clamp(person.d,0,path.length);
          person.dir*=-1;
          person.holdUntil=this.clock+.8+(person.pace%1)*1.5;
        }
        const p=poseOnRoute(path.points,person.d/path.length);
        img.setPosition(p.x,p.y);
        aim=p.angle+(person.dir<0 ? Math.PI : 0);
      }
      if (aim!==undefined) img.setRotation(Phaser.Math.Angle.RotateTo(img.rotation,aim,dt*6));
      const key=personTexture(style,this.walkFrame(speed));
      if(img.texture.key!==key) img.setTexture(key);
    }

    /** Cosa c'è sotto le ruote: strada, acqua o altro. */
    under(x: number, y: number) {
      if (!this.mask) return city.roadDist(x, y) < roadWidth / 2 + 12 ? ROAD : 0;
      const mx = Math.floor(x / S), my = Math.floor(y / S);
      return mx < 0 || my < 0 || mx >= this.mw || my >= this.mh ? 0 : this.mask[my * this.mw + mx];
    }

    installTrip(npc: Npc, trip: TrafficTrip, progress = 0) {
      if (this.speaking?.npc === npc) this.speaking = undefined;
      const pose = poseOnRoute(trip.points, progress);
      Object.assign(npc, { trip, len: trip.length, d: trip.length * progress, dir: 1, lane: 0,
        yielding: 0, x: pose.x, y: pose.y, heading: pose.angle });
      npc.img.setPosition(pose.x, pose.y).setRotation(pose.angle);
    }

    bump(impact: number, lines = city.def.bumpLines) {
      if (this.combo) { this.combo = 0; hooks.onPickup(0, this.total, 0); }
      if (impact < (vector ? 19 : 140) * V || this.clock - this.lastBump < 0.5) return;
      this.lastBump = this.clock;
      if (diagnostics) { this.debugBumps++; this.debugImpact = toKmh(impact); }
      this.cameras.main.shake(140, Math.min(0.014, 0.004 + impact / V / 65000));
      hooks.onBump();
      const text = lines.length ? lines[Math.floor(this.clock * 7) % lines.length] : '';
      if (vector && !this.rail) {
        if (!this.streetNotice || this.streetNotice.until <= this.clock || this.streetNotice.until - this.clock < 1.8) {
          this.streetNotice = { kind: 'impact', text, until: this.clock + GD.noticeSec };
        }
      } else if (text) this.float(text, P.hud.textAlert);
    }

    /** Il GPS prende il volante dalla posizione attuale e si riallinea al percorso senza scatti. */
    toRail(towing: boolean) {
      if (this.onFoot) { this.ride.x = this.x; this.ride.y = this.y; this.ride.heading = this.heading; this.mount(this.ride); } // l'auto raggiunge chi è a piedi: il GPS non aspetta
      Object.assign(this, carMotion());
      this.rail = true; this.towing = towing; this.p = this.index / last; this.lateral = 0;
      this.from = { x: this.x, y: this.y, h: this.heading }; this.blend = 0;
    }

    /** Avanza l’auto e risolve i contatti sulla mappa. */
    drive(dt: number, draw: boolean) {
      const pad = readPad();
      const steer = Math.max(-1, Math.min(1, (controls.right ? 1 : 0) - (controls.left ? 1 : 0) + pad.steer));
      const gas = Math.max(controls.gas ? 1 : 0, pad.gas), brake = Math.max(controls.brake ? 1 : 0, pad.brake), hand = controls.handbrake || pad.handbrake;
      if (Math.abs(pad.steer) > .10 || pad.gas > .12 || pad.brake > .12 || pad.handbrake) controls.device = 'pad';
      if (gas > .12) this.practiced |= drivePractice.gas;
      if (Math.abs(steer) > .12) this.practiced |= drivePractice.steer;
      if (brake > .12 && Math.hypot(this.vx, this.vy) > (vector ? 2 : 5)) this.practiced |= drivePractice.brake;
      const dirX = Math.cos(this.heading), dirY = Math.sin(this.heading);
      const length = this.ride.rot === 0 ? this.car.displayWidth : this.car.displayHeight;
      const width = this.ride.rot === 0 ? this.car.displayHeight : this.car.displayWidth;
      const axle = vector ? length * .31 : 39 * K;
      const halfTrack = vector ? width * .4 : 24 * K;
      const tyre = (along: number, side: number) => this.under(
        this.x + dirX * along - dirY * side, this.y + dirY * along + dirX * side);
      const grip = (surface: number) => surface === ROAD ? 1 : surface === CURB ? .35 : 0;
      const front = vector ? (grip(tyre(axle, -halfTrack)) + grip(tyre(axle, halfTrack))) / 2 : grip(tyre(axle, 0));
      const rear = vector ? (grip(tyre(-axle, -halfTrack)) + grip(tyre(-axle, halfTrack))) / 2 : grip(tyre(-axle, 0));
      const rearRoad = rear > .5;
      const speed = this.vx * dirX + this.vy * dirY;
      let requestedSteer = steer;
      let headingCorrection = 0;

      // Il GPS può dare un piccolo aiuto a volante rilasciato.
      if (H.assist > 0 && Math.abs(steer) < .05 && gas > 0 && brake === 0 && !hand && speed > 0) {
        const near = nearestIndex(main, this.x, this.y, this.index);
        if (near.dist < roadWidth * 1.5 && near.index < last - 2) {
          const a = main[near.index], b = main[Math.min(last, near.index + 8)];
          const diff = Phaser.Math.Angle.Wrap(Math.atan2(b.y - a.y, b.x - a.x) - this.heading);
          if (!vector && Math.abs(diff) < .9) headingCorrection = diff * Math.min(1, H.assist * 3 * dt);
          if (vector && front > .5 && rear > .5 && near.dist < roadWidth * .42 && Math.abs(diff) < .68) {
            const look = main[Math.min(last, near.index + Math.max(4, Math.ceil((12 + .25 * speed) / routeStep)))];
            const error = Phaser.Math.Angle.Wrap(Math.atan2(look.y - this.y, look.x - this.x) - this.heading);
            requestedSteer = Phaser.Math.Clamp(error * H.assist * 1.65, -.27, .27);
          }
        }
      }

      this.stepCar(this, { steer: requestedSteer, gas, brake, handbrake: hand }, setup, { front, rear }, dt);
      this.heading += headingCorrection;

      if (vector) {
        const axis = (p: number, max: number, velocity: number) => {
          const edge = velocity < 0 ? p : max - p;
          if (edge >= boundaryBand) return velocity;
          // Ferma la componente verso l'esterno prima del bordo, lasciando intatta quella parallela.
          const room = Math.max(0, edge - Math.max(RADIUS, boundaryBand * .27));
          const limit = room * 4;
          const slowed = Math.abs(velocity) * Math.exp(-7 * (1 - edge / boundaryBand) * dt);
          return Math.sign(velocity) * Math.min(limit, slowed);
        };
        this.vx = axis(this.x, city.width, this.vx);
        this.vy = axis(this.y, city.height, this.vy);
      }
      // Acqua ed edifici: l'auto non si blocca, scivola lungo l'ostacolo perdendo velocità.
      const hull = (x: number, y: number) => {
        if (!vector) return this.solid(x, y);
        const fx = Math.cos(this.heading), fy = Math.sin(this.heading);
        return ([-1, 0, 1] as const).some(along => {
          const cx = x + fx * axle * along, cy = y + fy * axle * along;
          return this.solid(cx, cy) || [-1, 1].some(side => this.solid(cx - fy * side * width * .48, cy + fx * side * width * .48))
            || (along !== 0 && this.solid(cx + fx * along * length * .18, cy + fy * along * length * .18));
        });
      };
      const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
      if (!hull(nx, ny) || this.solid(this.x, this.y)) { this.x = nx; this.y = ny; }
      else {
        const wet = this.under(nx, ny) === WATER, lines = wet && city.def.splashLines.length ? city.def.splashLines : city.def.bumpLines;
        let impact: number;
        if (!hull(nx, this.y)) { impact = Math.abs(this.vy); this.x = nx; this.vy *= -0.18; this.vx *= 0.74; }
        else if (!hull(this.x, ny)) { impact = Math.abs(this.vx); this.y = ny; this.vx *= -0.18; this.vy *= 0.74; }
        else { impact = Math.hypot(this.vx, this.vy); this.vx *= -0.24; this.vy *= -0.24; }
        this.yaw *= .42;
        this.bump(impact, lines);
      }

      for (const b of city.buildings) {
        const hit = hitRect(this.x, this.y, RADIUS, b); if (!hit) continue;
        this.x += hit.nx * hit.depth; this.y += hit.ny * hit.depth;
        const vn = this.vx * hit.nx + this.vy * hit.ny; if (vn < 0) { this.vx -= 1.35 * vn * hit.nx; this.vy -= 1.35 * vn * hit.ny; this.vx *= 0.8; this.vy *= 0.8; this.bump(-vn); }
      }
      for (const l of city.landmarks) {
        if (l.shape !== 'circle' || (vector && monumentPosition(l.id, MONUMENTS))) continue;
        const r = Math.min(l.w, l.h) / 2 + RADIUS, d = Math.hypot(this.x - l.x, this.y - l.y); if (d >= r || d < 1e-3) continue;
        const nx = (this.x - l.x) / d, ny = (this.y - l.y) / d; this.x += nx * (r - d); this.y += ny * (r - d);
        const vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= 1.35 * vn * nx; this.vy -= 1.35 * vn * ny; this.bump(-vn); }
      }
      this.x = Math.max(RADIUS, Math.min(city.width - RADIUS, this.x)); this.y = Math.max(RADIUS, Math.min(city.height - RADIUS, this.y));

      if (!draw) return;
      const velocity = Math.hypot(this.vx, this.vy);
      const scrub = Math.max(this.slip - .32, hand ? .35 : 0);
      this.skidAmount = velocity > 42 * V && rearRoad ? Math.min(1, scrub * 1.6) : 0;
      this.tyreMarks.update(this.skid, this.x, this.y, this.heading, K, axle, halfTrack, this.skidAmount, this.clock, (x, y) => this.under(x, y));
      const dusty = !rearRoad && velocity > (vector ? 18 * worldPerMetre / 3.6 : 145 * V);
      if ((dusty || this.skidAmount > .16) && this.clock >= this.nextSmoke) {
        this.nextSmoke = this.clock + (dusty ? .08 : .11 - this.skidAmount * .07);
        this.puffs?.setParticleTint(tint(dusty ? P.effects.dust : P.effects.tyreSmoke))
          .emitParticleAt(this.x - Math.cos(this.heading) * axle, this.y - Math.sin(this.heading) * axle, 1);
      }
    }

    /** Cerca un tratto di asfalto raggiungibile senza tracciare il rientro attraverso muri o alberi. */
    findRejoin() {
      const centre = nearestIndex(main, this.x, this.y, -1).index;
      let best = Infinity, visible = Infinity;
      let closest: Pt | undefined, clear: Pt | undefined;
      for (let i = Math.max(0, centre - 25); i <= Math.min(last, centre + 35); i += 2) {
        const p = main[i];
        if (this.under(p.x, p.y) !== ROAD) continue;
        const dx = p.x - this.x, dy = p.y - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance < best) { best = distance; closest = p; }
        if (distance >= visible) continue;
        const steps = Math.ceil(distance / (S * 1.2));
        let blocked = false;
        for (let j = 1; j < steps; j++) {
          if (this.solid(this.x + dx * j / steps, this.y + dy * j / steps)) { blocked = true; break; }
        }
        if (!blocked) { visible = distance; clear = p; }
      }
      this.rejoinPoint = clear ?? closest;
      this.rejoinDirect = !!clear;
    }

    clearWalk(x:number,y:number,target:Pt,limit=Infinity) {
      const distance=Math.hypot(target.x-x,target.y-y);
      if (distance>limit) return false;
      const steps=Math.max(1,Math.ceil(distance/(S*.55)));
      for(let i=1;i<=steps;i++) if (this.solid(x+(target.x-x)*i/steps,y+(target.y-y)*i/steps)) return false;
      return true;
    }

    guidance(dt: number, speed: number, left: number): Guidance | undefined {
      if (this.footGoal && !this.arrived && !this.rail) {
        if (this.onFoot) {
          return {kind:'walk',bearing:Math.atan2(this.footGoal.y-this.y,this.footGoal.x-this.x),
            meters:toMeters(Math.hypot(this.footGoal.x-this.x,this.footGoal.y-this.y))};
        }
        if (left<=arriveRadius) return {kind:'park',bearing:0,meters:toMeters(left)};
      }
      if (!vector || this.rail || this.onFoot || this.arrived) {
        this.wrongWayFor = this.wrongWayFines = 0;
        return;
      }
      const forwardSpeed = this.vx * Math.cos(this.heading) + this.vy * Math.sin(this.heading);
      const reason = toKmh(forwardSpeed) > PO.wrongWayKmh && this.under(this.x, this.y) === ROAD
        ? eurWrongWay(this.x / S, this.y / S, Math.atan2(this.vy, this.vx)) : undefined;
      this.wrongWayFor = reason ? this.wrongWayFor + dt : Math.max(0, this.wrongWayFor - dt * 2.4);
      if (this.wrongWayFor === 0) this.wrongWayFines = 0;
      if (reason && this.wrongWayFines < PO.wrongWayFines && this.wrongWayFor >= PO.wrongWayFineSec + this.wrongWayFines * PO.wrongWayFineEverySec) {
        this.wrongWayFines++;
        hooks.onCrime();
      }
      if (reason && this.wrongWayFor >= PO.wrongWayWarnSec) return { kind: 'wrong-way', reason };
      this.offRoadFor = this.under(this.x, this.y) === ROAD ? 0 : this.offRoadFor + dt;
      const limitX = Phaser.Math.Clamp(this.x, boundaryBand, city.width - boundaryBand);
      const limitY = Phaser.Math.Clamp(this.y, boundaryBand, city.height - boundaryBand);
      if (limitX !== this.x || limitY !== this.y) {
        return { kind: 'boundary', bearing: Math.atan2(limitY - this.y, limitX - this.x), meters: 0 };
      }
      if (this.offRoadFor > GD.offRoadSec) {
        if (this.clock >= this.rejoinAt || !this.rejoinPoint) {
          this.findRejoin();
          this.rejoinAt = this.clock + .15;
        }
        const p = this.rejoinPoint;
        if (p) return { kind: 'rejoin', bearing: Math.atan2(p.y - this.y, p.x - this.x), meters: toMeters(Math.hypot(p.x - this.x, p.y - this.y)) };
      } else {
        this.rejoinPoint = undefined;
      }
      if (this.index > last * GD.finishFrom) return { kind: 'finish', bearing: Math.atan2(end.y - this.y, end.x - this.x), meters: toMeters(left) };
      const turn = turns.find(t => t.index >= this.index - 3);
      if (!turn) return;
      const distance = Math.max(0, (turn.index - this.index) * routeStep);
      if (distance > Phaser.Math.Clamp(speed * GD.turnWarnSec, GD.turnWarnMinM * worldPerMetre, GD.turnWarnMaxM * worldPerMetre)) return;
      return { kind: 'turn', direction: turn.direction, meters: toMeters(distance), brake: toKmh(speed) > (turn.angle > 1 ? GD.sharpBrakeKmh : GD.brakeKmh) };
    }

    drawDiagnostics(now: number) {
      const options = diagnostics?.current;
      if (!options) return;
      const cam = this.cameras.main;
      if (options.traffic || options.collisions) this.debugInk ??= this.add.graphics().setDepth(100);
      const pen = this.debugInk?.clear();
      const inView = (x: number, y: number) => cam.worldView.contains(x, y);
      const traffic = this.npcs.filter(n => n.img.visible && inView(n.x, n.y));
      if (pen && options.collisions) {
        pen.lineStyle(2 / cam.zoom, 0xffae6d, .95);
        const box = ({ x, y, heading, length, width }: ReturnType<typeof footprint>) => {
          const c = Math.cos(heading), s = Math.sin(heading);
          const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => new Phaser.Math.Vector2(
            x + c * u * length / 2 - s * v * width / 2, y + s * u * length / 2 + c * v * width / 2,
          ));
          pen.strokePoints(corners, true);
        };
        if (!this.onFoot) box(footprint(this.car, this.x, this.y, this.heading, this.ride.rot !== 0));
        for (const n of traffic) box(footprint(n.img, n.x, n.y, n.heading ?? n.img.rotation));
        for (const r of this.parked) if (inView(r.x, r.y)) {
          if (vector) box(footprint(r.img, r.x, r.y, r.heading, r.rot !== 0));
          else pen.strokeCircle(r.x, r.y, 46 * K);
        }
        const view = cam.worldView;
        for (const b of city.buildings) if (b.x < view.right && b.x + b.w > view.x && b.y < view.bottom && b.y + b.h > view.y) pen.strokeRect(b.x, b.y, b.w, b.h);
        for (const l of city.landmarks) if (l.shape === 'circle' && !(vector && monumentPosition(l.id, MONUMENTS)) && inView(l.x, l.y)) pen.strokeCircle(l.x, l.y, Math.min(l.w, l.h) / 2);
        if (this.mask) {
          const gx = Math.floor(this.x / S), gy = Math.floor(this.y / S);
          for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
            const x = (gx + dx) * S, y = (gy + dy) * S, cell = this.under(x + S / 2, y + S / 2);
            if (cell === SOLID || cell === WATER) pen.fillStyle(cell === WATER ? 0x54a7ff : 0xff7777, .38).fillRect(x, y, S, S);
          }
        }
      }
      if (pen && options.traffic) {
        pen.lineStyle(2 / cam.zoom, 0x60edcf, .95);
        for (const n of traffic) {
          const length = Math.max(12 / cam.zoom, n.speed * .34);
          const h = n.heading ?? n.img.rotation, x = n.x + Math.cos(h) * length, y = n.y + Math.sin(h) * length;
          pen.lineBetween(n.x, n.y, x, y);
          pen.fillStyle(0x60edcf, 1).fillCircle(x, y, 3 / cam.zoom);
        }
      }
      if (now - this.debugLastSample < 120) return;
      this.debugLastSample = now;
      const visible = this.npcs.filter(n => n.img.visible);
      options.sample({ zoom: cam.zoom, kmh: toKmh(Math.hypot(this.vx, this.vy)), cars: visible.filter(n => n.kind === 'auto').length,
        trafficTotal: visible.length, nearby: traffic.length,
        averageKmh: traffic.length ? traffic.reduce((sum, n) => sum + toKmh(n.speed), 0) / traffic.length : 0,
        bumps: this.debugBumps, lastImpactKmh: this.debugImpact });
    }

    update() {
      const CAM = this.cameraTuning;
      const trafficPace = diagnostics?.current?.trafficPace ?? 1;
      this.showMapTiles?.(this.cameras.main);
      if (vector && this.dayApplied !== controls.day) {
        for (const lamp of this.nightLights) lamp.setVisible(!controls.day);
        for (const n of this.npcs) n.light?.setVisible(!controls.day);
        const lightsOn = !this.onFoot && !controls.day;
        this.halo?.setVisible(lightsOn);
        this.beams?.setVisible(lightsOn);
        this.rearGlow?.setVisible(lightsOn);
        this.dayApplied = controls.day;
      }
      // Orologio reale, non il delta di Phaser: a frame rate basso Phaser lo appiattisce e la guida sforerebbe il budget.
      const now = performance.now(); const real = this.tick ? (now - this.tick) / 1000 : 0; this.tick = now;
      if (diagnostics) this.drawDiagnostics(now);
      if (this.arrived) { // arrivo: la camera stringe un attimo sull'auto, poi la scena passa oltre
        if (!controls.paused) this.arriveT += Math.min(0.25, real) * time.scale;
        const cam = this.cameras.main;
        const zoom = vector ? Math.max(cam.zoom, L.zoom * CAM.arriveZoom) : L.zoom * 1.5;
        const blend = vector ? 1 - Math.exp(-4 * Math.min(.25, real)) : Math.min(1, 4 * real);
        cam.setZoom(cam.zoom + (zoom - cam.zoom) * blend);
        if (this.arriveT >= 0.7 && !this.handed) { this.handed = true; hooks.onArrive(); }
        return;
      }
      if (controls.paused) return;
      const dt = Math.min(0.25, real) * time.scale; this.elapsed += dt; this.clock += dt;
      const deadline = route.durationSec * GD.deadline;

      if (controls.autopilot && !this.rail && !this.walkAssist) this.toRail(false);
      if (!controls.autopilot && this.rail && !this.towing) { // chi presenta riprende il volante
        this.rail = false;
        const speed = vector ? Math.min(Math.hypot(this.vx, this.vy), TOP * .42) : (city.mainLength / route.durationSec) * .8;
        this.vx = Math.cos(this.heading) * speed;
        this.vy = Math.sin(this.heading) * speed;
      }
      // Se da soli non si fa più in tempo, guida il GPS: la scena non può sforare.
      const remaining = ((last - this.index) / last) * route.durationSec;
      const footSeconds = this.footGoal ? Math.hypot(this.footGoal.x-end.x,this.footGoal.y-end.y)/(WALK*4.2)+.32 : 0;
      const driveDeadline = deadline-footSeconds;
      if (!this.rail && !this.walkAssist && controls.timed && this.elapsed + remaining / 1.5 >= driveDeadline) {
        if (this.footGoal && this.onFoot && this.clearWalk(this.x,this.y,this.footGoal,18*S)) { this.walkAssist=true; this.towing=true; }
        else this.toRail(true);
      }

      if (this.rail) {
        const next = this.items.find((i) => !i.taken && i.index > this.p * last);
        this.lateral += ((next ? next.offset * roadWidth * (vector ? .055 : .28) : 0) - this.lateral) * Math.min(1, 5 * dt);
        this.p += this.towing ? ((1 - this.p) / Math.max(0.4, driveDeadline - this.elapsed)) * dt : (dt / route.durationSec) * (controls.gas || readPad().gas > 0.5 ? 1.6 : 1);
        const pose = poseOnRoute(main, this.p, this.lateral); this.blend = Math.min(1, this.blend + dt * 1.6); const k = this.blend * this.blend * (3 - 2 * this.blend);
        const px = this.x, py = this.y;
        this.x = this.from.x + (pose.x - this.from.x) * k; this.y = this.from.y + (pose.y - this.from.y) * k;
        this.heading = Phaser.Math.Angle.RotateTo(this.heading, k < 1 ? Math.atan2(this.y - py, this.x - px) : pose.angle, 6 * dt);
        this.vx = (this.x - px) / Math.max(dt, 1e-3); this.vy = (this.y - py) / Math.max(dt, 1e-3);
        this.index = Math.round(Math.min(1, this.p) * last);
      } else {
        if (controls.action !== this.actionSeen && !this.walkAssist) {
          if (this.nearQuest && !this.questDone) { this.questDone = true; hooks.onQuest(this.nearQuest); }
          else if (this.onFoot && this.talkTarget) this.talk(this.talkTarget);
          else if (ST.onFoot) {
            if (this.onFoot) this.board();
            else if (!vector || toKmh(Math.hypot(this.vx,this.vy))<GD.exitMaxKmh) this.alight();
          }
        }
        if (this.onFoot) this.walk(dt);
        else if (dt > 0) {
          const steps = Math.ceil(dt / PHYSICS_STEP);
          for (let i = 0; i < steps; i++) this.drive(dt / steps, i === steps - 1);
        }
        this.index = nearestIndex(main, this.x, this.y, this.index).index;
        if (Math.floor(this.clock * 2) !== Math.floor((this.clock - dt) * 2)) { const far = nearestIndex(main, this.x, this.y, -1); if (far.dist < roadWidth && far.index > this.index && far.index - this.index < last * 0.4) this.index = far.index; } // scorciatoie sì, salti da un capo all'altro no
      }

      this.actionSeen = controls.action;
      if (controls.horn !== this.hornSeen) { // clacson: chi è davanti si fa da parte (di solito)
        this.hornSeen = controls.horn;
        if (!this.onFoot) {
          hooks.onSound('horn'); this.say(ST.lines.horn);
          for (const n of this.npcs) if (Math.hypot(n.x-this.x,n.y-this.y)<520*K) n.scared=this.clock+TT.hornScareSec;
          for (const p of this.pedestrians) if (Math.hypot(p.img.x-this.x,p.img.y-this.y)<9*worldPerMetre && this.under(p.img.x,p.img.y)!==ROAD) {
            p.holdUntil=this.clock+1.25;
            const fence=poseOnRoute(p.path.points,0);
            const other=p.path.points.at(-1)!;
            p.dir=Math.hypot(fence.x-this.x,fence.y-this.y)>Math.hypot(other.x-this.x,other.y-this.y)?-1:1;
          }
        }
      }
      const speedNow = Math.hypot(this.vx, this.vy);
      for (const h of this.holes) if (!this.onFoot && this.clock - h.hit > 2 && Math.hypot(h.x - this.x, h.y - this.y) < 34 * K) {
        h.hit = this.clock; this.cameras.main.shake(130, 0.006); hooks.onSound('bump');
        if (vector && !this.rail) this.streetNotice = { kind: 'pothole', text: ST.lines.pothole[1] ?? '', until: this.clock + GD.noticeSec };
        else this.say(ST.lines.pothole);
        if (!this.rail) { this.vx *= HOLE; this.vy *= HOLE; }
      }
      for (const w of this.wardens) if (!this.onFoot && this.clock - w.last > PO.wardenEverySec && speedNow > TOP * PO.wardenSpeed && Math.hypot(w.x - this.x, w.y - this.y) < 190 * K) {
        w.last = this.clock; hooks.onSound('whistle');
        if (vector && !this.rail) this.streetNotice = { kind: 'warden', text: ST.lines.warden[0] ?? '', until: this.clock + GD.noticeSec };
        else this.say(ST.lines.warden, w.x, w.y);
        if (!this.rail) hooks.onCrime();
      }
      if (!this.rail && !this.onFoot) for (const r of this.parked) {
        if (vector) {
          const impact = this.hitVehicle(r.img, r.x, r.y, r.heading, r.rot !== 0);
          if (impact) this.bump(impact, r.hazard ? ST.lines.doubleParked : undefined);
          continue;
        }
        const d = Math.hypot(this.x - r.x, this.y - r.y), min = RADIUS + 46 * K; if (d >= min || d < 1e-3) continue;
        const nx = (this.x - r.x) / d, ny = (this.y - r.y) / d; this.x += nx * (min - d); this.y += ny * (min - d);
        const vn = this.vx * nx + this.vy * ny; if (vn < 0) { this.vx -= 1.4 * vn * nx; this.vy -= 1.4 * vn * ny; this.bump(-vn, r.hazard && ST.lines.doubleParked.length ? ST.lines.doubleParked : undefined); }
      }
      this.prompt = '';
      this.talkTarget = undefined;
      if (this.onFoot && !this.walkAssist) {
        const t=this.reach();
        this.prompt=t ? (t.npc ? ST.hints.steal : ST.hints.enter) : '';
        if (ST.lines.pedestrian.length) {
          let nearest=GD.talkM*worldPerMetre;
          for (const person of this.pedestrians) {
            const distance=Math.hypot(person.img.x-this.x,person.img.y-this.y);
            if (distance<nearest && this.clock>=person.nextChat && this.under(person.img.x,person.img.y)!==ROAD) {
              nearest=distance; this.talkTarget=person;
            }
          }
        }
        if (this.talkTarget) this.prompt=ST.hints.talk;
      }
      const q=this.rail||this.walkAssist ? undefined : this.quests.find(k=>Math.hypot(k.x-this.x,k.y-this.y)<420*K);
      this.nearQuest=q?.outcome;
      if (q) this.prompt=fillText(UI.hud.quest,{invito:project.game.trials.labels.questHint,nome:q.label});

      const pursuit = !!this.police && controls.wanted >= PO.wantedStars && !this.rail;
      if (pursuit && this.police?.trip && this.clock >= this.policeScanAt) {
        this.policeScanAt = this.clock + .65;
        const p = this.police, camera = this.cameras.main.worldView;
        const distance = Math.hypot(p.x - this.x, p.y - this.y);
        const span = Math.max(camera.width, camera.height);
        if (this.clock >= this.policeDispatchAt && !camera.contains(p.x, p.y) && distance > span * 1.2) {
          this.policeDispatchAt = this.clock + PO.dispatchSec;
          const approach = eurTrafficTrip(this, S, this.trafficRandom);
          const origin = approach && poseOnRoute(approach.points, .05);
          if (origin && !camera.contains(origin.x, origin.y)) {
            const chase = eurDirections(origin, this, S);
            if (chase && chase.length > span * .4) this.installTrip(p, chase);
          }
        }
        const target = roadProjection(p.trip!.points, this.x, this.y);
        this.policeTarget = target.distance < 24 * worldPerMetre && target.at >= p.d ? target.at : undefined;
      }
      const traffic = this.npcs.map(n => ({ n, d: n.d, dir: n.dir, speed: n.speed, x: n.x, y: n.y,
        dx: Math.cos(n.heading ?? n.img.rotation), dy: Math.sin(n.heading ?? n.img.rotation) }));
      for (const n of this.npcs) {
        const activePolice = pursuit && n.kind === 'police';
        const chaseDelta = this.policeTarget === undefined ? undefined : this.policeTarget - n.d;
        const r = n.trip?.points ?? city.roads[n.road], scared = n.scared > this.clock;
        const before = poseOnRoute(r, n.d / n.len, 0);
        const ahead = poseOnRoute(r, (n.d + n.dir * Math.max(vector ? 10 : 35, n.speed * .7)) / n.len, 0);
        const angle = Phaser.Math.Angle.Wrap(ahead.angle - before.angle);
        const bendSpeed = n.cruise * (activePolice ? PO.pursuitBoost : trafficPace) / (1 + 1.5 * Math.abs(angle));
        const forwardX = Math.cos(before.angle) * n.dir, forwardY = Math.sin(before.angle) * n.dir;
        const atEnd = (n.dir > 0 ? n.len - n.d : n.d);
        const deceleration = vector ? 28 : 185;
        let target = trafficSpeed(atEnd, 0, bendSpeed, deceleration, .3);
        if (activePolice && chaseDelta !== undefined) target = trafficSpeed(chaseDelta * n.dir - 6 * worldPerMetre, 0, target, deceleration * 1.25, .4);
        for (const leader of traffic) {
          if (leader.n === n) continue;
          if (!n.trip) {
            if (leader.n.road !== n.road || leader.dir !== n.dir) continue;
            const gap = (leader.d - n.d) * n.dir;
            if (gap > 0) target = trafficSpeed(gap - (n.img.displayWidth + leader.n.img.displayWidth) / 2 - 12 * K, leader.speed, target, deceleration);
            continue;
          }
          const dx = leader.x - n.x, dy = leader.y - n.y;
          const gap = dx * forwardX + dy * forwardY;
          if (Math.hypot(dx, dy) > 122) continue;
          const across = Math.abs(dx * forwardY - dy * forwardX);
          const clearance = (n.img.displayWidth + leader.n.img.displayWidth) / 2 + 3;
          const overlap = (n.img.displayHeight + leader.n.img.displayHeight) / 2 + 1;
          const alignment = leader.dx * forwardX + leader.dy * forwardY;
          if (gap > 0 && across < overlap && Math.abs(alignment) > .62) {
            const closing = alignment < 0 ? leader.speed : 0;
            target = trafficSpeed(gap - clearance - closing * .55, Math.max(0, leader.speed * alignment), target, deceleration);
          } else {
            const crossing = crossingYield({ x: n.x, y: n.y, dx: forwardX, dy: forwardY, speed: n.speed }, leader, clearance);
            if (crossing !== undefined) target = trafficSpeed(crossing - clearance, 0, target, deceleration);
          }
        }
        if (n.trip) for (const person of this.pedestrians) {
          if (!person.crossing || this.under(person.img.x,person.img.y)!==ROAD) continue;
          const dx=person.img.x-n.x,dy=person.img.y-n.y;
          const along=dx*forwardX+dy*forwardY;
          if (along>0 && along<13*worldPerMetre && Math.abs(dx*forwardY-dy*forwardX)<1.9*worldPerMetre) {
            target=trafficSpeed(along-n.img.displayWidth/2-1.6*worldPerMetre,0,target,deceleration, .75);
          }
        }
        const playerDx = this.x - n.x, playerDy = this.y - n.y;
        const playerAhead = playerDx * forwardX + playerDy * forwardY;
        const playerAcross = Math.abs(playerDx * forwardY - playerDy * forwardX);
        if (!this.rail && playerAhead > 0 && playerAcross < (n.img.displayHeight / 2 + RADIUS)) {
          const beforePlayer = target;
          const playerSpeed = Math.max(0, this.vx * forwardX + this.vy * forwardY);
          const closing = n.trip ? Math.max(0, -this.vx * forwardX - this.vy * forwardY) : 0;
          target = trafficSpeed(playerAhead - n.img.displayWidth / 2 - RADIUS - 12 * K - closing * .55, playerSpeed, target, deceleration);
          if (playerAhead < 42 * worldPerMetre && (target < beforePlayer * .58 || closing > 4)) {
            n.blockedByPlayer = (n.blockedByPlayer ?? 0) + dt;
            if (n.blockedByPlayer > TT.blockedSec) this.reactToDriver(n);
          } else n.blockedByPlayer = 0;
        } else n.blockedByPlayer = 0;
        const tangent = (fraction: number) => {
          const lead = (Math.max(3, n.speed * .20)) / n.len;
          const a = poseOnRoute(r, fraction - lead), b = poseOnRoute(r, fraction + lead);
          return Math.atan2(b.y - a.y, b.x - a.x);
        };
        const beforeHeading = tangent(n.d / n.len) + (n.dir < 0 ? Math.PI : 0);
        if (vector && n.heading !== undefined && Math.abs(Phaser.Math.Angle.Wrap(beforeHeading - n.heading)) > 1.2) {
          target = Math.min(target, 3 * worldPerMetre / 3.6);
        }
        n.speed = approachTrafficSpeed(n.speed, target, dt, vector ? 24 : 115, vector ? 38 : 410);
        const previousD = n.d;
        n.d += n.dir * n.speed * dt;
        if (n.trip && (n.d >= n.len - 2 || (Math.abs(n.speed) < .4 && atEnd < 4))) {
          n.d = Math.min(n.d, n.len);
          const camera = this.cameras.main.worldView;
          if (!camera.contains(n.x, n.y)) {
            const next = eurTrafficTrip(this, S, this.trafficRandom, n.kind === 'bus');
            if (next?.length) {
              const entry = next.points[0];
              if (!camera.contains(entry.x, entry.y)) {
                this.installTrip(n, next);
                continue;
              }
            }
          }
        } else if (!n.trip && (atEnd < 2 || n.d > n.len || n.d < 0)) {
          n.d = n.dir > 0 ? n.len - 1 : 1;
          n.dir = n.dir > 0 ? -1 : 1;
        }
        const weave = (n.kind === 'scooter' ? Math.sin(this.clock * 3 + n.phase) * roadWidth * (n.trip ? .008 : .06) : 0)
          + (scared ? n.dir * roadWidth * (n.trip ? .016 : .08) : 0);
        const centre = poseOnRoute(r, n.d / n.len, 0);
        const tangentAngle = vector ? tangent(n.d / n.len) : centre.angle;
        const lane = ground ? 0 : n.dir * roadWidth * .24;
        const blend = 1 - Math.exp(-4.5 * dt);
        n.lane = (n.lane ?? lane) + (lane - (n.lane ?? lane)) * blend;
        const targetHeading = tangentAngle + (n.dir < 0 ? Math.PI : 0);
        n.heading = vector ? Phaser.Math.Angle.RotateTo(n.heading ?? targetHeading, targetHeading, dt * 2.5) : targetHeading;
        const lateral = n.lane + weave + (n.yielding ?? 0);
        const nextX = centre.x - Math.sin(tangentAngle) * lateral;
        const nextY = centre.y + Math.cos(tangentAngle) * lateral;
        const fx = Math.cos(n.heading), fy = Math.sin(n.heading);
        const candidate = footprint(n.img, nextX, nextY, n.heading);
        const occupied = n.trip && traffic.some(other => {
          if (other.n === n || Math.hypot(nextX - other.x, nextY - other.y) > 50) return false;
          const body = footprint(other.n.img, other.x, other.y, Math.atan2(other.dy, other.dx));
          const next = roadContact(candidate, body);
          if (!next) return false;
          const previous = roadContact({ ...candidate, x: n.x, y: n.y }, body);
          return !previous || next.depth > previous.depth + .02;
        });
        if (occupied) {
          n.d = previousD;
          n.speed = Math.max(0, n.speed - 46 * dt);
        } else {
          n.x = nextX;
          n.y = nextY;
        }
        let yielding = 0;
        if (!this.onFoot) {
          if (this.rail) {
            const overlap = roadContact(footprint(this.car, this.x, this.y, this.heading, this.ride.rot !== 0),
              footprint(n.img, n.x, n.y, n.heading));
            if (overlap) yielding = Math.sign(overlap.nx * fy - overlap.ny * fx) * (overlap.depth + 3);
          } else {
            const impact = this.hitVehicle(n.img, n.x, n.y, n.heading, false, n.trip ? n.speed : 0);
            if (impact && impact > 7 * V) {
              n.speed *= .4;
              this.reactToDriver(n);
              this.bump(impact, vector ? [] : undefined);
            }
          }
        }
        n.yielding = (n.yielding ?? 0) + (yielding - (n.yielding ?? 0)) * blend;
        n.img.setPosition(n.x, n.y).setRotation(n.heading);
        const nose = n.img.displayWidth / 2 + 5 * K;
        n.light?.setPosition(n.x + Math.cos(n.img.rotation) * nose, n.y + Math.sin(n.img.rotation) * nose);
        n.beacon?.setPosition(n.x, n.y).setVisible(activePolice)
          .setAlpha(Math.floor(this.clock * 4) % 2 ? (controls.day ? .25 : .66) : .03);
        if (activePolice && this.clock >= this.sirenAt && Math.hypot(playerDx, playerDy) < PO.sirenRange * S) {
          this.sirenAt = this.clock + PO.sirenEverySec;
          hooks.onSound('siren');
        }
      }

      for (const person of this.pedestrians) this.updatePedestrian(person,dt);

      for (const i of this.items) {
        if (!i.taken && Math.hypot(i.x - this.x, i.y - this.y) < 84 * K) {
          // Raccolte consecutive senza mancarne una né urtare: la serie moltiplica il premio.
          i.taken = true; this.combo++; const gain = Math.round(i.credits * (1 + tune.bonus / 100)) * Math.min(3, 1 + Math.floor((this.combo - 1) / 3));
          this.total += gain; hooks.onPickup(gain, this.total, this.combo);
          this.tweens.killTweensOf(i.img); this.tweens.add({ targets: i.img, scale: i.img.scale * 2.2, alpha: 0, duration: 260 });
          this.float(fillText(UI.hud.pickup, { crediti: gain }), P.hud.textHighlight); this.cameras.main.shake(80, 0.003);
          const ring = this.add.circle(i.x, i.y, 44 * K).setStrokeStyle(10 * K, tint(P.hud.pickupRing), 1); this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
        } else if (!i.taken && !i.missed && i.index < this.index - 14) { i.missed = true; this.combo = 0; hooks.onPickup(0, this.total, 0); }
      }

      const speed = Math.hypot(this.vx, this.vy);
      if (this.onFoot || this.rail) {
        this.tyreMarks.breakTrail();
        this.tyreMarks.render(this.skid, K, this.clock);
      }
      if (this.onFoot) this.walker.setPosition(this.x, this.y).setRotation(this.heading);
      else { this.car.setPosition(this.x, this.y).setRotation(this.heading + this.ride.rot); this.carShadow.setPosition(this.x + 9 * K, this.y + 12 * K).setRotation(this.car.rotation); }
      this.halo?.setVisible(!this.onFoot && !(vector && controls.day)).setPosition(this.x + Math.cos(this.heading) * 90 * K, this.y + Math.sin(this.heading) * 90 * K);
      const fx = Math.cos(this.heading), fy = Math.sin(this.heading);
      if (this.beams) {
        let reach = 355 * K;
        if (vector && !this.onFoot) {
          for (let distance = 80 * K; distance < reach; distance += 14 * K) {
            if (this.solid(this.x + fx * distance, this.y + fy * distance)) { reach = distance; break; }
          }
        }
        this.beamsReach += (reach - this.beamsReach) * (1 - Math.exp(-13 * dt));
        this.beams.setDisplaySize(370 * K, this.beamsReach).setVisible(!this.onFoot && !(vector && controls.day))
          .setPosition(this.x + fx * (vector ? 3.8 : 0), this.y + fy * (vector ? 3.8 : 0)).setRotation(this.heading + Math.PI / 2);
      }
      if (this.rearGlow) {
        const brake = controls.brake || controls.handbrake || readPad().brake > .15;
        const alpha = Phaser.Math.Linear(this.rearGlow.alpha, brake ? .65 : .16, 1 - Math.exp(-18 * dt));
        this.rearGlow.setVisible(!this.onFoot && (!controls.day || brake)).setPosition(this.x - fx * 1.65 * worldPerMetre, this.y - fy * 1.65 * worldPerMetre).setAlpha(alpha);
      }
      const cam = this.cameras.main;
      const speedRatio = Math.min(1, speed / TOP);
      const bend = vector && !this.onFoot && !this.rail && speed > 8 * worldPerMetre / 3.6
        && Math.hypot(this.x - main[this.index].x, this.y - main[this.index].y) < roadWidth * .65
        ? turns.find(t => t.index >= this.index && (t.index - this.index) * routeStep < CAM.turnAheadM * worldPerMetre) : undefined;
      const zoom = vector ? this.eurZoom(toKmh(speed), !!bend) : L.zoom * (this.onFoot ? 1.45 : .95 - .25 * speedRatio);
      const cameraDt = vector ? Math.min(.1, real) : dt;
      const zoomRate = vector ? (zoom < cam.zoom ? CAM.openRate : CAM.closeRate) : 4;
      cam.setZoom(cam.zoom + (zoom - cam.zoom) * (1 - Math.exp(-zoomRate * cameraDt)));
      // Lo spostamento segue la direzione in cui l'auto si muove, anche in retromarcia.
      const screenLimit = (vector ? CAM.leadLimit : .32) * Math.min(cam.width, cam.height) / cam.zoom;
      const leadTime = vector ? (this.onFoot ? CAM.footLeadSec : CAM.leadSec) : .45;
      const reach = Math.min(screenLimit, leadTime * speed) / (speed || 1);
      const ease = 1 - Math.exp(-3 * cameraDt);
      const afterBend = bend && main[Math.min(last, bend.index + 6)];
      const steerLook = afterBend && this.under(this.x, this.y) === ROAD ? CAM.turnLook : 0;
      const aimX = this.vx * reach + (afterBend ? (afterBend.x - this.x) * steerLook : 0);
      const aimY = this.vy * reach + (afterBend ? (afterBend.y - this.y) * steerLook : 0);
      const limit = Math.min(1, screenLimit / (Math.hypot(aimX, aimY) || 1));
      this.lookX += (aimX * limit - this.lookX) * ease;
      this.lookY += (aimY * limit - this.lookY) * ease;
      cam.setFollowOffset(-this.lookX, -this.lookY);
      const left = Math.hypot(end.x - this.x, end.y - this.y);
      const surface = this.under(this.x, this.y);
      if (this.footGoal) {
        if (this.rail && (this.p>=1 || (controls.timed && this.elapsed>=driveDeadline))) {
          this.x=end.x; this.y=end.y;
          this.car.setPosition(this.x,this.y);
          this.rail=false;
          this.alight();
          this.walkAssist=true;
          // L'assistente parte dal punto già verificato per il passaggio a piedi se il lato della portiera è chiuso.
          if (!this.clearWalk(this.x,this.y,this.footGoal)) {
            this.x=end.x; this.y=end.y;
            this.walker.setPosition(this.x,this.y);
          }
        }
        this.arrived=this.onFoot && Math.hypot(this.footGoal.x-this.x,this.footGoal.y-this.y)<GD.walkArriveM*worldPerMetre;
        if (this.walkAssist && controls.timed && this.elapsed>=deadline+.4) this.arrived=true;
        this.footMarker?.setVisible(this.onFoot || left<arriveRadius*1.4);
      } else {
        this.arrived=(left<=arriveRadius && this.index>last*.8 && (!vector || surface===ROAD || surface===CURB))
          || (this.rail && this.p>=1) || (controls.timed && this.elapsed>=deadline+1);
      }

      const guidance = this.guidance(dt, speed, left);

      // La traccia rosa mostra il percorso. Il tratteggio arancione è il rientro, se il passaggio è libero.
      const ahead = main.slice(this.index, Math.min(last, this.index + 170) + 1).map(p => new Phaser.Math.Vector2(p.x, p.y));
      this.gps.clear();
      if (this.onFoot) {
        if (this.footGoal && this.clearWalk(this.x,this.y,this.footGoal,36*S)) {
          const mx=this.footGoal.x-this.x,my=this.footGoal.y-this.y;
          const count=Math.ceil(Math.hypot(mx,my)/(1.25*worldPerMetre));
          this.gps.fillStyle(tint(P.hud.footPath),.92);
          for (let i=2;i<count;i++) this.gps.fillCircle(this.x+mx*i/count,this.y+my*i/count,.14*worldPerMetre);
        }
      } else if (vector) {
        this.gps.lineStyle(1.05, tint(P.hud.gps), .9);
        for (let i = 1; i < ahead.length; i++) {
          if (!clearGps[this.index + i]) continue;
          const a = ahead[i - 1], b = ahead[i];
          this.gps.lineBetween(a.x, a.y, b.x, b.y);
        }
      } else {
        this.gps.lineStyle((44 - 17 * L.relief) * K, tint(P.classic.gpsCasing), .55).strokePoints(ahead, false);
        this.gps.lineStyle((26 - 12 * L.relief) * K, tint(P.classic.gps), .95).strokePoints(ahead, false);
      }
      if (guidance?.kind === 'rejoin' && this.rejoinPoint && this.rejoinDirect) {
        const dx = this.rejoinPoint.x - this.x, dy = this.rejoinPoint.y - this.y;
        const dashes = Math.min(60, Math.ceil(Math.hypot(dx, dy) / (26 * K)));
        this.gps.fillStyle(tint(P.hud.rejoin), .95);
        for (let i = 3; i <= dashes; i++) this.gps.fillCircle(this.x + dx * i / dashes, this.y + dy * i / dashes, 5 * K);
        this.gps.lineStyle(6 * K, tint(P.hud.rejoin)).strokeCircle(this.rejoinPoint.x, this.rejoinPoint.y, 26 * K);
      }

      const chat=this.onFoot && this.footSpeech && this.footSpeech.line.until>this.clock ? this.footSpeech.line : undefined;
      const speech=chat ?? this.speaking?.line;
      hooks.onMove({ speech: speech && speech.until > this.clock && !this.rail ? speech : undefined, clock: this.clock, practiced: this.practiced, device: controls.device, guidance, notice: this.streetNotice && this.clock < this.streetNotice.until ? this.streetNotice : undefined, slip: this.onFoot || this.rail ? 0 : this.skidAmount,
        police: pursuit && this.police ? { x: this.police.x / S, y: this.police.y / S } : undefined, x: this.x / S, y: this.y / S, heading: this.heading,
        assisted: this.rail, kmh: Math.round(toKmh(speed)), progress: this.arrived ? 1 : Math.min(.99, this.index / last),
        meters: this.arrived ? 0 : (guidance?.kind==='walk' ? guidance.meters : toMeters(left)), footGoal: this.footGoal && {x:this.footGoal.x/S,y:this.footGoal.y/S}, towing: this.towing, onFoot: this.onFoot, prompt: this.prompt, quest: !!this.nearQuest });
      if (this.arrived) {
        this.say(ST.lines.arrive);
        this.cameras.main.flash(260, ...channels(P.hud.arriveFlash));
        const halo = this.add.circle(end.x, end.y, arriveRadius).setStrokeStyle(16 * K, tint(P.hud.destination), 1);
        this.tweens.add({ targets: halo, scale: 2, alpha: 0, duration: 650 });
      }
    }
  };
}

export function Drive({ project, node, runner, complete, paused, autopilot, auto, diagnostics }: ModuleProps & { diagnostics?: DriveDiagnostics }) {
  const diagnosticsRef = useRef(diagnostics);
  diagnosticsRef.current = diagnostics;
  const sandbox = diagnostics !== undefined;
  // Le sfide di strada compaiono solo se c'è ancora tempo per farle senza sforare la presentazione.
  const route = useMemo(() => { const r = project.routes[node.content!], t = runner.state.game.elapsedSec; return { ...r, quests: r.quests.filter((q) => detourFits(project, t, node.id, q.outcome)) }; }, [project, node]);
  const city = useMemo(() => {
    const world = buildCity(route, project.cities[route.city], project.game.canvas);
    if (world.def.id !== 'eur' || !world.def.look.vectorMap || !world.def.ground) return world;
    setEurRoadWidths(world.def.roads);
    const legal = eurDirections(world.main[0], world.main.at(-1)!, world.def.worldScale);
    if (!legal) return world;
    return { ...world, main: legal.points, mainLength: legal.length, roads: [legal.points, ...world.roads.slice(1)] };
  }, [route, project.cities, project.game.canvas]);
  const host = useRef<HTMLDivElement>(null);
  const speechAnchor = useRef<HTMLDivElement>(null);
  const driveAudio = useRef<ReturnType<typeof engine> | null>(null);
  const [day, setDay] = useState(() => new URLSearchParams(location.search).get('light') === 'day');
  const toggleLight = () => {
    const url = new URL(location.href);
    url.searchParams.set('light', day ? 'night' : 'day');
    if (!sandbox) history.replaceState(history.state, '', url);
    setDay(!day);
  };
  const radioChoice = useStore(runner.store, state => state.game.radio);
  const coachSeen = useStore(runner.store, state => state.driveCoachSeen);
  const [coachReplay, setCoachReplay] = useState(0);
  const [coachOpen, setCoachOpen] = useState(!sandbox && !runner.state.driveCoachSeen && runner.state.mode !== 'autoplay');
  const stations = project.game.audio.radio;
  const stationMusic = radioMusic(project, node, radioChoice);
  const stationLabel = stationTitle(project, stations.find(station => station.music === stationMusic))
    ?? (stationMusic === null ? city.def.ui.radio.off : city.def.ui.radio.name);
  const cycleRadio = (direction: 1 | -1) => {
    const choices = [...stations.map(station => station.music), null];
    const current = choices.findIndex(music => music === stationMusic);
    const next = current < 0 ? (direction > 0 ? 0 : choices.length - 1) : (current + direction + choices.length) % choices.length;
    runner.setRadio(choices[next]);
    sfx('click');
  };
  const timed = runner.state.mode !== 'play'; // in Play decide chi gioca: nessun traino
  const controls = useRef<Controls>({ device: readPad().connected ? 'pad' : matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard', day, wanted: 0, left: false, right: false, gas: false, brake: false, handbrake: false, paused, autopilot: autopilot || auto, timed, action: 0, horn: 0 });
  const wardrobe = useStore(runner.store, state=>state.game);
  const items = Object.values(wardrobe.wear ?? {}).map(id=>project.items[id]);
  const outfit = items.find(item=>item?.walkLook);
  const hat = items.find(item=>item?.walkHat);
  const availableHat = Object.keys(wardrobe.inventory).some(id=>project.items[id]?.walkHat);
  const lastHat=useRef<string>(undefined);
  const clothesTx=useRef(0);
  const toggleHat=()=>{
    if (!controls.current.walking || controls.current.paused) return;
    const game=runner.state.game;
    const current=Object.entries(game.wear ?? {}).find(([,id])=>project.items[id]?.walkHat);
    if (current) {
      const [slot,item]=current;
      lastHat.current=item;
      runner.apply(`walk-hat:${clothesTx.current++}`,[{type:'unwear',slot,item}]);
      sfx('click');
      return;
    }
    const available=lastHat.current && game.inventory[lastHat.current] ? lastHat.current
      : Object.keys(game.inventory).find(id=>project.items[id]?.walkHat);
    const item=available ? project.items[available] : undefined;
    if (item?.slot) {
      runner.apply(`walk-hat:${clothesTx.current++}`,[{type:'wear',slot:item.slot,item:item.id}]);
      sfx('click');
    }
  };
  usePad((button, down) => {
    if (!down) return;
    controls.current.device = 'pad';
    if (button==='x' && controls.current.walking) { toggleHat(); return true; }
    if (button === 'r3' && stations.length) { cycleRadio(1); return true; }
  });
  const [credits, setCredits] = useState(0);
  const [combo, setCombo] = useState(0);
  const [stars, setStars] = useState(0);
  // Le stelle calano da sole se si guida puliti per un po'.
  useEffect(() => { if (!stars) return; const t = setTimeout(() => setStars((n) => Math.max(0, n - 1)), city.def.police.starDecaySec * 1000 / time.scale); return () => clearTimeout(t); }, [stars, city]);
  const [tel, setTel] = useState<Telemetry>({ clock: 0, practiced: 0, device: controls.current.device, slip: 0, x: route.points[0].x, y: route.points[0].y, heading: 0, kmh: 0, progress: 0, meters: 0, towing: false, onFoot: false, prompt: '', quest: false });
  const done = useRef(complete); done.current = complete;
  controls.current.outfit=outfit; controls.current.hat=hat;
  controls.current.day = day; controls.current.wanted = stars;
  controls.current.paused = paused; controls.current.autopilot = autopilot || auto; controls.current.timed = timed;

  useEffect(() => {
    let total = 0, shown = 0, starred = 0, game: Phaser.Game | null = null, gone = false;
    const inEur = city.def.id === 'eur';
    const sounds = city.def.sounds, law = city.def.police;
    const motor = sandbox ? null : engine(inEur && { urls: { engine: assetUrl(project, sounds.engine), skid: assetUrl(project, sounds.skid), horn: assetUrl(project, sounds.horn), impact: assetUrl(project, sounds.impact) },
      engine: sounds.engineVolume, engineRev: sounds.engineRevVolume, skid: sounds.skidVolume });
    driveAudio.current = motor;
    const playVehicleSound: typeof driveSound = sandbox ? () => {} : inEur
      ? (name) => driveSound(name, name === 'bump' ? sounds.impactVolume : name === 'horn' ? sounds.hornVolume : undefined) : sfx;
    // Il font dei titoli deve essere pronto prima che Phaser disegni le scritte.
    const fonts = document.fonts?.load(`40px ${activeTheme(project).fonts.heading ?? activeTheme(project).fonts.body}`).catch(() => []) ?? Promise.resolve([]);
    void fonts.then(() => { if (gone) return; game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, width: project.game.canvas.width, height: project.game.canvas.height,
      backgroundColor: resolvePalette(city.def.palette, activeTheme(project)).hud.backdrop, banner: false, audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE }, input: { keyboard: false, mouse: false, touch: false },
      scene: createScene(project, route, city, controls.current, {
        onPickup: (gain, t, c) => { total = t; setCredits(t); setCombo(c); if (gain && !sandbox) sfx('pickup'); },
        onMove: (t) => { const now = performance.now(); if (t.progress === 1 || now - shown > 90) { shown = now; setTel(t); motor?.set(t.onFoot ? 0 : t.kmh, t.onFoot ? 0 : t.slip, !controls.current.paused && !t.onFoot); } },
        onSpeechPosition: (point) => {
          const anchor = speechAnchor.current;
          if (!anchor) return;
          anchor.toggleAttribute('hidden', !point);
          if (!point) return;
          anchor.style.setProperty('--car-x', `${point.x}px`);
          anchor.style.setProperty('--car-y', `${point.y}px`);
          anchor.toggleAttribute('data-below', point.y < project.game.canvas.height * .29);
        },
        onBump: () => { playVehicleSound('bump'); const now = performance.now(); if (now - starred > law.bumpStarSec * 1000) { starred = now; setStars((n) => Math.min(law.maxStars, n + 1)); } }, // una stella per urto, non per ogni rimbalzo
        onCrime: () => { setStars((n) => Math.min(law.maxStars, n + 1)); },
        onSound: playVehicleSound,
        onQuest: (outcome) => { if (!sandbox) sfx('whoosh'); done.current(outcome, total ? [{ type: 'addCredits', amount: total }] : []); },
        onArrive: () => { if (!sandbox) sfx('arrive'); done.current('arrived', total ? [{ type: 'addCredits', amount: total }] : []); },
      }, { mods: carMods(project, runner.state.game), paint: carPaint(project, runner.state.game), bonus: perk(project, runner.state.game, 'pickupBonus') }, sandbox ? diagnosticsRef : undefined),
    }); });
    const key = (down: boolean) => (e: KeyboardEvent) => {
      const inEditorControl = sandbox && (e.ctrlKey || e.metaKey || e.altKey
        || (e.target instanceof Element && !!e.target.closest('input, select, textarea, button, summary, dialog, [role=separator]')));
      if (down && inEditorControl) return;
      const c = controls.current;
      if (e.key === 'ArrowLeft' || e.key === 'a') c.left = down;
      else if (e.key === 'ArrowRight' || e.key === 'd') c.right = down;
      else if (e.key === 'ArrowUp' || e.key === 'w') c.gas = down;
      else if (e.key === 'ArrowDown' || e.key === 's') c.brake = down;
      else if (e.key === ' ') c.handbrake = down;
      else if (e.key === 'e' || e.key === 'Enter') { if (down && !e.repeat) c.action++; }
      else if (e.key.toLowerCase() === 'u' && c.walking) { if (down && !e.repeat) toggleHat(); }
      else if (e.key === 'c') { if (down && !e.repeat) c.horn++; }
      else return;
      if (down && e.isTrusted) c.device = 'keyboard';
      if (!inEditorControl) e.preventDefault();
    };
    const kd = key(true), ku = key(false);
    const release = () => Object.assign(controls.current, { left: false, right: false, gas: false, brake: false, handbrake: false });
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', release);
      gone = true;
      driveAudio.current = null;
      motor?.stop();
      game?.destroy(true);
    };
  }, [route, city, sandbox]);
  useEffect(() => { if (paused) driveAudio.current?.set(0, 0, false); }, [paused]);

  useEffect(() => {
    if (!stations.length) return;
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'v' || event.repeat || event.ctrlKey || event.metaKey || event.altKey
        || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      cycleRadio(event.shiftKey ? -1 : 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [runner, stations, stationMusic]);
  const hold = (k: 'left' | 'right' | 'gas' | 'brake' | 'handbrake') => {
    const release = () => { controls.current[k] = false; };
    return {
      onPointerDown: (event: { pointerType: string }) => { if (event.pointerType === 'touch') controls.current.device = 'touch'; controls.current[k] = true; },
      onPointerUp: release, onPointerLeave: release, onPointerCancel: release,
    };
  };
  const def = city.def; const dest = route.points.at(-1)!; const map = assetUrl(project, def.background);
  const ui = def.ui, hints = def.street.hints, keys = ui.keys;
  const paint = useMemo(() => resolvePalette(def.palette, activeTheme(project)).hud, [def, project]);
  const line = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');
  // Radar: un cerchio di mappa attorno all'auto; ciò che è fuori resta agganciato al bordo.
  const R = Math.min(def.width, def.height) * 0.14, u = R / 12;
  const edge = (p: { x: number; y: number }) => { const dx = p.x - tel.x, dy = p.y - tel.y, d = Math.hypot(dx, dy), k = d > R * 0.9 ? (R * 0.9) / d : 1; return { x: tel.x + dx * k, y: tel.y + dy * k }; };
  const quests = useMemo(() => route.quests.map((q) => { const p = poseOnRoute(city.main, q.at, 0); return { id: q.id, x: p.x / def.worldScale, y: p.y / def.worldScale }; }), [route, city]);
  const eur = def.id === 'eur' && def.look.vectorMap;
  const patrol = tel.police && edge(tel.police);
  const urgent = tel.guidance?.kind === 'wrong-way' || tel.guidance?.kind === 'boundary'
    || (tel.guidance?.kind === 'turn' && tel.guidance.brake);
  const notice = eur && !urgent ? tel.notice : undefined;
  const speech = tel.speech;
  const cameo = speech?.character ? project.characters[speech.character] : undefined;
  const portrait = assetUrl(project, cameo?.avatar);
  const distance = (meters: number) => meters > def.guidance.hereM ? fillText(ui.hud.distance, { metri: meters }) : ui.guidance.here;
  const finishCoach = () => { setCoachOpen(false); runner.finishDriveCoach(); };
  const coachVisible = !paused && !tel.onFoot && !tel.assisted && !controls.current.autopilot && !urgent && !tel.prompt && !notice && tel.guidance?.kind !== 'park';
  const goal = edge(tel.onFoot && tel.footGoal ? tel.footGoal : dest); const wanted = stars ? def.wantedLines[Math.min(stars, def.wantedLines.length) - 1] : '';
  return (
    <div className={`stage drive${eur ? ' drive-eur' : ''}`} data-light={eur ? (day ? 'day' : 'night') : undefined} style={{ '--vignette': eur && day ? def.camera.dayVignette : def.look.vignette } as CSSProperties} data-testid="drive" data-x={Math.round(tel.x * 10) / 10} data-y={Math.round(tel.y * 10) / 10} data-kmh={tel.kmh} data-progress={Math.floor(tel.progress * 100)} data-towing={tel.towing} data-foot={tel.onFoot} data-walk-look={outfit?.id ?? 'default'} data-walk-hat={hat?.id ?? 'off'}>
      <div ref={host} className="phaser-host" />
      {!eur && <div className="drive-card" key={route.id}><small>{def.title}</small><b>{route.title}</b></div>}
      <div className="drive-hud">
        {(!eur || credits > 0) && <b className="money" data-testid="drive-credits">{fillText(ui.hud.credits, { crediti: credits })}</b>}
        {(!eur || stars > 0) && <div className="stars" aria-label={fillText(ui.hud.stars, { stelle: stars, massimo: def.police.maxStars })}>{Array.from({ length: def.police.maxStars }, (_, i) => <i key={i} className={i < stars ? 'on' : ''}>{ui.hud.star}</i>)}</div>}
        {tel.police ? <span className="drive-police" role="status">{ui.hud.police}</span> : wanted && <span className="wanted" key={stars}>{wanted}</span>}
        {combo >= 3 && <span className="combo" key={combo}>{fillText(ui.hud.combo, { serie: Math.min(3, 1 + Math.floor((combo - 1) / 3)) })}</span>}
      </div>
      {tel.towing && def.towMessage && <div className="tow" data-testid="drive-tow">{def.towMessage}</div>}
      <div className="radar">
        <svg viewBox={`${tel.x - R} ${tel.y - R} ${R * 2} ${R * 2}`}>
          {def.id === 'eur' && def.look.vectorMap ? <>
            <rect width={def.width} height={def.height} fill={paint.radarGround} />
            <g fill="none" stroke={paint.radarRoads} strokeLinecap="round" strokeLinejoin="round">
              {eurRadarRoads().map(({ width, d }) => <path key={width} d={d} strokeWidth={width * .67} />)}
            </g>
          </> : map ? <><image href={map} width={def.width} height={def.height} /><rect width={def.width} height={def.height} fill={def.look.tint} style={{ mixBlendMode: 'multiply' }} /></> : def.streets.map((s) => <polyline key={s.id} className="street" points={line(s.points)} style={{ strokeWidth: u }} />)}
          <polyline className="gps" style={{ strokeWidth: u * 1.3 }} points={line(city.main.filter((_, i) => i % 4 === 0 || i === city.main.length - 1).map((p) => ({ x: p.x / def.worldScale, y: p.y / def.worldScale })))} />
          {def.landmarks.filter((l) => l.featured).map((l) => { const p = edge(l); return <rect key={l.id} className="poi" x={p.x - u} y={p.y - u} width={u * 2} height={u * 2} rx={u * 0.4} style={{ strokeWidth: u * 0.3 }} />; })}
          {quests.map((q) => { const p = edge(q); return <circle key={q.id} className="quest" cx={p.x} cy={p.y} r={u * 1.1} style={{ strokeWidth: u * 0.3 }} />; })}
          {patrol && <circle className="drive-patrol-dot" cx={patrol.x} cy={patrol.y} r={u * 1.07} style={{ strokeWidth: u * .34 }} />}
          <circle className="dest" cx={goal.x} cy={goal.y} r={u * 1.2} style={{ strokeWidth: u * 0.3 }} />
          <path className="me" d={`M0,${-u * 1.7} L${u * 1.2},${u * 1.3} L0,${u * 0.6} L${-u * 1.2},${u * 1.3} Z`} transform={`translate(${tel.x} ${tel.y}) rotate(${(tel.heading * 180) / Math.PI + 90})`} style={{ strokeWidth: u * 0.3 }} />
        </svg>
        <div className="bar"><i style={{ width: `${tel.progress * 100}%` }} /></div>
        {def.id !== 'eur' && def.credit && <small className="credit">{def.credit}</small>}
      </div>
      {eur && <div ref={speechAnchor} className="drive-speech-layer" hidden>
        {speech && <div key={speech.start} className="drive-speech" role="status" data-testid="traffic-speech"
          style={{ '--speech-hold': `${speech.until - speech.start - .24}s`, animationPlayState: paused ? 'paused' : 'running' } as CSSProperties}>
          {portrait && <img className="drive-cameo" src={portrait} alt="" data-testid="traffic-avatar" />}
          <span>{cameo && <b>{cameo.name}</b>}{speech.text}</span>
        </div>}
      </div>}
      {notice && <div key={notice.until} className={`drive-nav street-notice ${notice.kind}`} role="status" data-testid="drive-reaction">
        <span aria-hidden="true" className="drive-nav-arrow">{ui.notices.symbol}</span>
        <span><b>{ui.notices[notice.kind]}</b>
          {notice.text && <small>{notice.text}</small>}</span>
      </div>}
      {!notice && tel.guidance && <div key={tel.guidance.kind === 'turn' ? `${tel.guidance.direction}-${tel.guidance.brake}` : tel.guidance.kind} className={`drive-nav ${tel.guidance.kind}`} data-testid="drive-nav" data-kind={tel.guidance.kind}>
        <span aria-hidden="true" className="drive-nav-arrow" style={tel.guidance.kind === 'turn' || tel.guidance.kind === 'wrong-way' || tel.guidance.kind === 'park' ? undefined : { rotate: `${tel.guidance.bearing * 180 / Math.PI + 90}deg` }}>
          {tel.guidance.kind === 'turn' ? (tel.guidance.direction === 'left' ? ui.guidance.leftSymbol : ui.guidance.rightSymbol) : tel.guidance.kind === 'wrong-way' ? ui.guidance.warningSymbol : tel.guidance.kind === 'park' ? ui.guidance.parkSymbol : ui.guidance.arrowSymbol}
        </span>
        <span><b>{tel.guidance.kind === 'park' ? ui.guidance.park : tel.guidance.kind === 'walk' ? route.walkIn?.label : tel.guidance.kind === 'wrong-way' ? ui.guidance.wrongWay : tel.guidance.kind === 'turn' ? (tel.guidance.direction === 'left' ? ui.guidance.turnLeft : ui.guidance.turnRight) : tel.guidance.kind === 'finish' ? ui.guidance.finish : tel.guidance.kind === 'boundary' ? ui.guidance.boundary : ui.guidance.rejoin}</b>
          {tel.guidance.kind === 'wrong-way'
            ? <small>{tel.guidance.reason === 'oneway' ? ui.guidance.oneway : ui.guidance.opposing}</small>
            : tel.guidance.kind === 'park' ? <small><Glyph pad="y" kbd={keys.action} /> {ui.guidance.parkHint}</small>
            : tel.guidance.kind !== 'boundary' && <small>{tel.guidance.kind === 'turn' && tel.guidance.brake ? fillText(ui.guidance.brake, { distanza: distance(tel.guidance.meters) }) : distance(tel.guidance.meters)}</small>}</span>
      </div>}
      {!tel.onFoot && !tel.assisted && <div className="speedo"><b>{tel.kmh}</b><small>{ui.hud.speedUnit}</small></div>}
      {tel.prompt && <div className={`drive-prompt ${tel.quest ? 'quest' : ''}`} key={tel.prompt} data-testid="drive-prompt"><Glyph pad="y" kbd={keys.action} />{tel.prompt}</div>}
      {eur && <button className="drive-light" type="button" aria-label={ui.light.label} aria-pressed={day}
        onClick={toggleLight}><span aria-hidden="true">{day ? ui.light.daySymbol : ui.light.nightSymbol}</span> {day ? ui.light.day : ui.light.night}</button>}
      {eur ? <div className="objective"><div><small>{tel.onFoot ? ui.hud.onFoot : ui.hud.destination}</small><b>{route.destinationLabel}</b></div><span data-testid="drive-distance">{fillText(ui.hud.distance, { metri: tel.meters })}</span></div>
        : def.objective && <div className="objective">{def.objective.split('{luogo}')[0]}<b>{def.objective.includes('{luogo}') ? route.destinationLabel : ''}</b>{def.objective.split('{luogo}')[1] ?? ''} <span data-testid="drive-distance">{fillText(ui.hud.distance, { metri: tel.meters })}</span></div>}
      {eur && coachOpen && (!coachSeen || coachReplay > 0) && <DriveCoach key={coachReplay}
        elapsed={tel.clock} practiced={tel.practiced} device={tel.device} visible={coachVisible} onDone={finishCoach} coach={ui.coach} />}
      {(stations.length > 0 || eur) && <div className="drive-tools">
        {eur && <button className="drive-tool-help" type="button" aria-label={ui.controls.help}
          onClick={() => { setCoachReplay(value => value + 1); setCoachOpen(true); }}>{ui.controls.helpSymbol}</button>}
        {stations.length > 0 && <div className="drive-radio" aria-label={ui.radio.name}>
          <button type="button" aria-label={ui.radio.previous} onClick={() => cycleRadio(-1)}>{ui.radio.previousSymbol}</button>
          <div className="drive-station" aria-live="polite" data-testid="drive-station" data-station={stationMusic ?? 'off'}>
            <small>{ui.radio.short} <kbd>{tel.device === 'pad' ? keys.radioPad : tel.device === 'keyboard' ? keys.radio : ''}</kbd></small>
            <b>{stationLabel}</b>
          </div>
          <button type="button" aria-label={ui.radio.next} onClick={() => cycleRadio(1)}>{ui.radio.nextSymbol}</button>
        </div>}
      </div>}
      <div className="drive-pad">
        {tel.onFoot && (hat || availableHat) && <button className="wide" type="button" onClick={toggleHat}
          aria-pressed={!!hat} data-testid="walk-hat"><Glyph pad="x" kbd={keys.hat} />{hat ? hints.hatOff : hints.hatOn}</button>}
        {def.street.onFoot && !controls.current.autopilot && <button className="wide" data-testid="drive-action" disabled={tel.onFoot && !tel.prompt && !tel.quest} onClick={() => { controls.current.action++; }}>{tel.onFoot ? tel.prompt || hints.enter : hints.exit}<kbd>{keys.action}</kbd></button>}
        {!tel.onFoot && <button className="wide drive-touch" onClick={() => { controls.current.horn++; }}>{hints.horn}<kbd>{keys.horn}</kbd></button>}
        {!tel.onFoot && <button {...hold('handbrake')} aria-label={hints.handbrake} className="wide drive-touch">{hints.handbrake}</button>}
        <button className="drive-touch" {...hold('left')} aria-label={ui.controls.left}>{ui.controls.leftSymbol}</button>
        <button className="drive-touch" {...hold('brake')} aria-label={ui.controls.brake}>{ui.controls.brakeSymbol}</button>
        <button className="drive-touch" {...hold('gas')} aria-label={ui.controls.gas}>{ui.controls.gasSymbol}</button>
        <button className="drive-touch" {...hold('right')} aria-label={ui.controls.right}>{ui.controls.rightSymbol}</button>
      </div>
    </div>
  );
}
