/** Città della guida libera: strade dai dati, palazzi e alberi generati attorno. Niente Phaser: serve anche ai test. */
import type { City as CityDef, Route } from '../../schemas';
import { sampleRoute, type Pt } from './route';

export type Rect = { x: number; y: number; w: number; h: number; tone: number };
export type Landmark = { id: string; label: string; shape: 'rect' | 'circle' | 'water'; x: number; y: number; w: number; h: number; color: string; image?: string; featured?: boolean };
export type World = {
  def: CityDef; width: number; height: number; roadWidth: number;
  /** Luoghi riconoscibili in coordinate mondo; x e y sono il centro. */
  landmarks: Landmark[];
  /** Acqua, parchi e piazze in coordinate mondo. */
  areas: { id: string; label: string; kind: 'water' | 'park' | 'plaza'; points: Pt[]; center: Pt }[];
  /** Percorso GPS campionato, in coordinate mondo. */
  main: Pt[]; mainLength: number;
  /** Tutte le strade (GPS compreso), in coordinate mondo. */
  roads: Pt[][];
  /** Palazzi generati più i luoghi rettangolari: tutto ciò contro cui si urta. */
  buildings: Rect[]; trees: (Pt & { r: number })[];
  /** Distanza dal centro della strada più vicina (Infinity se lontana). */
  roadDist: (x: number, y: number) => number;
};

const SIDEWALK = 34, CELL = 300, REACH = 560;

/** Punto dentro un poligono (regola pari-dispari). */
export function inside(poly: Pt[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit; }
  return hit;
}

/** Generatore deterministico: stessa variante, stessa città. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const dense = (pts: Pt[], step: number) => {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step)); for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }); }
  out.push(pts.at(-1)!); return out;
};

export function buildCity(route: Route, def: CityDef, canvas: { width: number; height: number }): World {
  const S = def.worldScale, width = (def.width || canvas.width) * S, height = (def.height || canvas.height) * S, roadWidth = def.laneWidth * S;
  const scale = (pts: Pt[]) => pts.map((p) => ({ x: p.x * S, y: p.y * S }));
  const main = scale(sampleRoute(route.points, 600, def.laneWidth * 0.9));
  let mainLength = 0; for (let i = 1; i < main.length; i++) mainLength += Math.hypot(main[i].x - main[i - 1].x, main[i].y - main[i - 1].y);
  const roads = [main, ...def.streets.map((s) => scale(sampleRoute(s.points, Math.max(40, s.points.length * 24), def.laneWidth * 0.9)))];
  const landmarks: Landmark[] = def.landmarks.map((l) => ({ ...l, x: l.x * S, y: l.y * S, w: l.w * S, h: l.h * S }));

  // Indice spaziale dei punti strada: la distanza si chiede a ogni fotogramma.
  const buckets = new Map<number, Pt[]>(); const key = (cx: number, cy: number) => cx * 4096 + cy;
  for (const r of roads) for (const p of dense(r, 28)) { const k = key(Math.floor(p.x / CELL), Math.floor(p.y / CELL)); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(p); }
  const roadDist = (x: number, y: number) => {
    let best = Infinity; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of buckets.get(key(cx + i, cy + j)) ?? []) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) best = d; }
    return Math.sqrt(best);
  };

  const areas = def.areas.map((a) => { const points = scale(a.points); return { id: a.id, label: a.label, kind: a.kind, points, center: { x: points.reduce((n, p) => n + p.x, 0) / points.length, y: points.reduce((n, p) => n + p.y, 0) / points.length } }; });
  const inArea = (x: number, y: number) => areas.some((a) => inside(a.points, x, y));
  const buildings: Rect[] = []; const trees: World['trees'] = [];
  if (def.buildings && !def.ground) {
    const rand = rng(hash(def.id) + def.seed); const clear = roadWidth / 2 + SIDEWALK;
    const free = (x: number, y: number, w: number, h: number) => {
      for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) if (roadDist(x + (w * i) / 2, y + (h * j) / 2) < clear) return false;
      if (inArea(x, y) || inArea(x + w, y) || inArea(x, y + h) || inArea(x + w, y + h) || inArea(x + w / 2, y + h / 2)) return false;
      // Solo lungo le strade: i palazzi lontani non si vedrebbero mai e peserebbero sul disegno.
      return roadDist(x + w / 2, y + h / 2) < REACH && x > 20 && y > 20 && x + w < width - 20 && y + h < height - 20;
    };
    // Riempimento a tappeto: a ogni passo si prova il palazzo più grande che sta tra strade e palazzi già posati.
    const STEP = 120, GAP = 22; const taken = new Map<number, Rect[]>();
    const cells = (r: { x: number; y: number; w: number; h: number }) => { const out: number[] = []; for (let cx = Math.floor((r.x - GAP) / CELL); cx <= Math.floor((r.x + r.w + GAP) / CELL); cx++) for (let cy = Math.floor((r.y - GAP) / CELL); cy <= Math.floor((r.y + r.h + GAP) / CELL); cy++) out.push(key(cx, cy)); return out; };
    const overlaps = (r: { x: number; y: number; w: number; h: number }) => cells(r).some((k) => (taken.get(k) ?? []).some((b) => r.x < b.x + b.w + GAP && r.x + r.w + GAP > b.x && r.y < b.y + b.h + GAP && r.y + r.h + GAP > b.y));
    // I luoghi riconoscibili occupano il loro posto prima dei palazzi generati.
    for (const l of landmarks) { const box = { x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h, tone: -1 }; for (const k of cells(box)) (taken.get(k) ?? taken.set(k, []).get(k)!).push(box); }
    for (let gy = 0; gy < height; gy += STEP) for (let gx = 0; gx < width; gx += STEP) {
      const roll = rand(), tone = Math.floor(rand() * 4), ratio = 0.75 + rand() * 0.5;
      if (roll < 0.1) { const t = { x: gx + rand() * STEP, y: gy + rand() * STEP, r: 34 + rand() * 26 }; if (roadDist(t.x, t.y) > clear + t.r && roadDist(t.x, t.y) < REACH && !inArea(t.x, t.y) && !overlaps({ x: t.x - t.r, y: t.y - t.r, w: t.r * 2, h: t.r * 2 })) { trees.push(t); const box = { x: t.x - t.r, y: t.y - t.r, w: t.r * 2, h: t.r * 2, tone: -1 }; for (const k of cells(box)) (taken.get(k) ?? taken.set(k, []).get(k)!).push(box); } continue; }
      for (const size of [260, 200, 150, 105]) {
        const b = { x: gx, y: gy, w: size, h: Math.round(size * ratio), tone };
        if (free(b.x, b.y, b.w, b.h) && !overlaps(b)) { buildings.push(b); for (const k of cells(b)) (taken.get(k) ?? taken.set(k, []).get(k)!).push(b); break; }
      }
    }
  }
  if (!def.ground) for (const l of landmarks) if (l.shape === 'rect') buildings.push({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h, tone: -1 });
  return { def, width, height, roadWidth, landmarks, areas, main, mainLength, roads, buildings, trees, roadDist };
}

export const ROAD = 1, WATER = 2, SOLID = 3, CURB = 4;
/** Legge strade e acqua dai colori della mappa: chiaro e poco colorato è strada, molto più blu che rosso è acqua, i colori elencati sono edifici. Un valore per pixel. */
export function groundMask(rgba: ArrayLike<number>, w: number, h: number, d: CityDef['detect']): Uint8Array {
  const out = new Uint8Array(w * h), road = d.tolerance ? new Uint8Array(w * h) : out;
  const solid = d.solid.map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)));
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], lo = Math.min(r, g, b);
    if (lo >= d.minLight && Math.max(r, g, b) - lo <= d.maxSpread) road[i] = 1;
    else if (d.waterMargin > 0 && b - r >= d.waterMargin) out[i] = WATER;
    else if (solid.some((c) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) <= 22)) out[i] = SOLID;
  }
  // Margine: le strade sottili restano guidabili anche con una ruota sul bordo.
  const t = d.tolerance;
  if (!t) return out;
  const row = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let hit = 0; for (let k = Math.max(0, x - t); k <= Math.min(w - 1, x + t) && !hit; k++) hit = road[y * w + k]; row[y * w + x] = hit; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let hit = 0; for (let k = Math.max(0, y - t); k <= Math.min(h - 1, y + t) && !hit; k++) hit = row[k * w + x]; if (hit) out[y * w + x] = ROAD; }
  return out;
}

/** Urto cerchio–rettangolo: restituisce di quanto spingere fuori il cerchio e in che direzione, o null. */
export function hitRect(x: number, y: number, r: number, b: Rect): { nx: number; ny: number; depth: number } | null {
  const px = Math.max(b.x, Math.min(x, b.x + b.w)), py = Math.max(b.y, Math.min(y, b.y + b.h));
  let dx = x - px, dy = y - py; const d = Math.hypot(dx, dy);
  if (d >= r) return null;
  if (d < 1e-6) { // centro dentro il palazzo: si esce dal lato più vicino
    const l = x - b.x, rr = b.x + b.w - x, t = y - b.y, bo = b.y + b.h - y, m = Math.min(l, rr, t, bo);
    if (m === l) return { nx: -1, ny: 0, depth: l + r }; if (m === rr) return { nx: 1, ny: 0, depth: rr + r };
    if (m === t) return { nx: 0, ny: -1, depth: t + r }; return { nx: 0, ny: 1, depth: bo + r };
  }
  dx /= d; dy /= d; return { nx: dx, ny: dy, depth: r - d };
}

/** Indice del campione del percorso più vicino, cercando attorno a quello precedente (o ovunque se `around` è < 0). */
export function nearestIndex(main: Pt[], x: number, y: number, around: number, back = 30, ahead = 80) {
  const from = around < 0 ? 0 : Math.max(0, around - back), to = around < 0 ? main.length - 1 : Math.min(main.length - 1, around + ahead);
  let best = from, bd = Infinity;
  for (let i = from; i <= to; i++) { const d = (main[i].x - x) ** 2 + (main[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
  return { index: best, dist: Math.sqrt(bd) };
}
