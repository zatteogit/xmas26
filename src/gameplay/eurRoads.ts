import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';
import { CITY_DEFAULTS, type City } from '../../schemas';
import { sampleRoute, type Pt } from './route';

type RawRoad = [number, number[], boolean, number, number[], number, number, number, boolean];
export type RoadWidths = Pick<City['roads'], 'majorScale' | 'majorMin' | 'minorScale' | 'minorMin'>;
export type EurRoad = readonly [width: number, points: number[], major: boolean, marked: number, junctions: number[], forward: number, backward: number, middle: number, shared: boolean];

type Segment = {
  a: Pt; b: Pt; dx: number; dy: number; length: number; width: number;
  forward: number; backward: number; middle: number; shared: boolean;
};
type Arc = { segment: Segment; from: Pt; to: Pt; dx: number; dy: number; lanes: number; offset: number };
export type TrafficTrip = { points: Pt[]; length: number };
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const key = (x: number, y: number) => `${x}:${y}`;
const nodeKey = (p: Pt) => key(p.x, p.y);
const cell = 24;

function push<T>(map: Map<string, T[]>, at: string, value: T) {
  const values = map.get(at);
  if (values) values.push(value);
  else map.set(at, [value]);
}

/** Rete stradale con le larghezze di carreggiata scelte nei contenuti della città. */
function buildNetwork(widths: RoadWidths) {
  const roads: EurRoad[] = (geometry.roads as RawRoad[]).map(([width, points, major, marked, junctions, forward, backward, middle, shared]) =>
    [Math.max(major ? widths.majorMin : widths.minorMin, width * (major ? widths.majorScale : widths.minorScale)), points, major, marked, junctions, forward, backward, middle, shared] as const);
  const arcs: Arc[] = [];
  const exits = new Map<string, Arc[]>();
  const grid = new Map<string, Segment[]>();
  const junctionGrid = new Map<string, Pt[]>();
  for (const [width, flat, , , junctions, forward, backward, middle, shared] of roads) {
    const points = Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2], y: flat[i * 2 + 1] }));
    for (const i of junctions) {
      const p = points[i];
      push(junctionGrid, key(Math.floor(p.x / cell), Math.floor(p.y / cell)), p);
    }
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < .03) continue;
      const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
      const segment = { a, b, dx, dy, length, width, forward, backward, middle, shared };
      const reach = width / 2 + 2;
      for (let x = Math.floor((Math.min(a.x, b.x) - reach) / cell); x <= Math.floor((Math.max(a.x, b.x) + reach) / cell); x++) {
        for (let y = Math.floor((Math.min(a.y, b.y) - reach) / cell); y <= Math.floor((Math.max(a.y, b.y) + reach) / cell); y++) {
          push(grid, key(x, y), segment);
        }
      }
      const add = (from: Pt, to: Pt, dir: 1 | -1, lanes: number) => {
        if (!lanes) return;
        const total = forward + backward + middle;
        // Mezzeria della corsia più a destra, anche sulle carreggiate con più corsie per verso.
        const offset = shared ? width * .17 : width * (.5 - .5 / total);
        const arc = { segment, from, to, dx: dx * dir, dy: dy * dir, lanes, offset };
        arcs.push(arc);
        push(exits, nodeKey(from), arc);
      };
      add(a, b, 1, forward);
      add(b, a, -1, backward);
    }
  }
  return { roads, arcs, exits, grid, junctionGrid };
}

const signature = (w: RoadWidths) => [w.majorScale, w.majorMin, w.minorScale, w.minorMin].join('|');
let current = signature(CITY_DEFAULTS.roads);
let network = buildNetwork(CITY_DEFAULTS.roads);

/** La città in scena decide le larghezze: la rete si ricostruisce solo quando cambiano. */
export function setEurRoadWidths(widths: RoadWidths) {
  const next = signature(widths);
  if (next === current) return;
  current = next;
  network = buildNetwork(widths);
}

/** Le strade con la larghezza in uso. L'elenco cambia identità quando cambiano le larghezze. */
export const eurRoadList = () => network.roads;

function nearbyJunction(x: number, y: number, range: number) {
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
    if (network.junctionGrid.get(key(i, j))?.some(p => Math.hypot(x - p.x, y - p.y) < range)) return true;
  }
  return false;
}

/** Contromano si valuta sulla direzione del moto e sul lato della carreggiata. */
export function eurWrongWay(x: number, y: number, heading: number) {
  const fx = Math.cos(heading), fy = Math.sin(heading);
  let nearest: { segment: Segment; side: number; alignment: number; score: number } | undefined;
  for (const segment of network.grid.get(key(Math.floor(x / cell), Math.floor(y / cell))) ?? []) {
    const { a, dx, dy, length, width } = segment;
    const d = clamp((x - a.x) * dx + (y - a.y) * dy, 0, length);
    const px = x - a.x - dx * d, py = y - a.y - dy * d;
    const distance = Math.hypot(px, py), alignment = dx * fx + dy * fy;
    if (distance > width * .50 || Math.abs(alignment) < .75) continue;
    const score = distance + (1 - Math.abs(alignment)) * 2;
    if (!nearest || score < nearest.score) nearest = { segment, side: dx * py - dy * px, alignment, score };
  }
  if (!nearest || nearbyJunction(x, y, nearest.segment.width * .62 + 1.1)) return;
  const { segment, side, alignment } = nearest;
  if (!segment.forward || !segment.backward) {
    if (alignment * (segment.forward ? 1 : -1) < 0) return 'oneway';
    return;
  }
  if (segment.shared) return;
  const laneWidth = segment.width / (segment.forward + segment.backward + segment.middle);
  const split = (segment.backward + segment.middle / 2) * laneWidth - segment.width * .5;
  const tolerance = Math.max(.7, laneWidth * segment.middle * .5 + .35);
  if (Math.abs(side - split) > tolerance && (side - split) * alignment < 0) return 'opposing';
}

function closestArcs(p: Pt) {
  return network.arcs.map(arc => {
    const d = clamp((p.x - arc.from.x) * arc.dx + (p.y - arc.from.y) * arc.dy, 0, arc.segment.length);
    return { arc, d, distance: Math.hypot(p.x - arc.from.x - d * arc.dx, p.y - arc.from.y - d * arc.dy) };
  }).sort((a, b) => a.distance - b.distance);
}

function arcPoint(arc: Arc, at: number) {
  return {
    x: arc.from.x + arc.dx * at - arc.dy * arc.offset,
    y: arc.from.y + arc.dy * at + arc.dx * arc.offset,
  };
}

function stitch(path: Arc[], scale: number, first = 0, last = path.at(-1)!.segment.length): TrafficTrip {
  const raw: Pt[] = [];
  for (let i = 0; i < path.length; i++) {
    const arc = path[i];
    const a = i === 0 ? first : 0;
    const b = i === path.length - 1 ? last : arc.segment.length;
    const inset = Math.min(2.6, (b - a) * .28);
    if (i === 0) raw.push(arcPoint(arc, a));
    if (b - a > .1) raw.push(arcPoint(arc, a + inset), arcPoint(arc, b - inset));
    if (i === path.length - 1) raw.push(arcPoint(arc, b));
  }
  const sparse = raw.filter((p, i) => i === 0 || Math.hypot(raw[i - 1].x - p.x, raw[i - 1].y - p.y) > .04);
  const approx = sparse.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - sparse[i].x, p.y - sparse[i].y), 0);
  const points = sampleRoute(sparse, Math.ceil(clamp(approx * 1.35, 40, 1200)), 1.9).map(p => ({ x: p.x * scale, y: p.y * scale }));
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
  return { points, length };
}

/** Cerca una catena di archi percorribili, con costo leggermente maggiore sulle strade locali strette. */
function directedPath(start: Arc, goal: Arc) {
  if (start === goal) return [start];
  const target = nodeKey(goal.from), first = nodeKey(start.to);
  const cost = new Map([[first, 0]]);
  const cameFrom = new Map<string, Arc>();
  const open = new Set([first]);
  while (open.size) {
    let candidate = '', best = Infinity;
    for (const p of open) {
      const current = cost.get(p)!;
      if (current < best) { best = current; candidate = p; }
    }
    if (candidate === target) {
      const path = [goal];
      for (let u = target; u !== first;) {
        const arc = cameFrom.get(u)!;
        path.push(arc);
        u = nodeKey(arc.from);
      }
      return [start, ...path.reverse()];
    }
    open.delete(candidate);
    for (const arc of network.exits.get(candidate) ?? []) {
      if (nodeKey(arc.to) === nodeKey(start.from) && candidate === first) continue;
      const next = nodeKey(arc.to), after = best + arc.segment.length + (arc.segment.shared ? 2 : 0);
      if (after >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, after);
      cameFrom.set(next, arc);
      open.add(next);
    }
  }
}

export function eurDirections(from: Pt, to: Pt, scale: number) {
  const starts = closestArcs({ x: from.x / scale, y: from.y / scale }).filter(x => x.distance < 10).slice(0, 4);
  const ends = closestArcs({ x: to.x / scale, y: to.y / scale }).filter(x => x.distance < 12).slice(0, 5);
  let trip: TrafficTrip | undefined;
  for (const start of starts) for (const end of ends) {
    if (start.arc === end.arc && start.d >= end.d) continue;
    const path = directedPath(start.arc, end.arc);
    if (!path) continue;
    const candidate = stitch(path, scale, start.d, end.d);
    if (candidate.length > 1 && (!trip || candidate.length < trip.length)) trip = candidate;
  }
  return trip;
}

/** Genera un tragitto di pattuglia senza inversioni obbligate al termine di ogni strada. */
export function eurTrafficTrip(anchor: Pt, scale: number, random: () => number, wide = false) {
  const p = { x: anchor.x / scale, y: anchor.y / scale };
  const nearby = closestArcs(p).filter(({ arc, distance }) => distance > 9 && distance < 140
    && arc.segment.length > 2 && (!wide || !arc.segment.shared)).slice(0, 45);
  let longest: TrafficTrip | undefined;
  for (let attempt = 0; attempt < 5; attempt++) {
    const start = nearby[Math.floor(random() * nearby.length)]?.arc;
    if (!start) break;
    const path = [start];
    const visited = new Set([nodeKey(start.from)]);
    let length = start.segment.length;
    while (path.length < 65 && length < 330) {
      const last = path.at(-1)!;
      const nextKey = nodeKey(last.to);
      const candidates = (network.exits.get(nextKey) ?? []).filter(a => !visited.has(nodeKey(a.to)) && (!wide || !a.segment.shared));
      visited.add(nextKey);
      if (!candidates.length) break;
      const ranked = candidates.map(arc => ({ arc, score: arc.dx * last.dx + arc.dy * last.dy + random() * 1.6 }))
        .sort((a, b) => b.score - a.score);
      const next = ranked[0].arc;
      path.push(next);
      length += next.segment.length;
    }
    const trip = stitch(path, scale);
    if (length >= 70) return trip;
    if (!longest || trip.length > longest.length) longest = trip;
  }
  return longest;
}
