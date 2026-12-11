/** Geometria del percorso guida: spezzata con angoli arrotondati, campionata a passo costante. Niente Phaser: serve anche allo Studio e ai test. */
export type Pt = { x: number; y: number };

/** Le strade di una città girano ad angolo: ogni vertice interno diventa una curva di raggio `corner`. */
export function sampleRoute(points: Pt[], steps = 400, corner = 50): Pt[] {
  if (points.length < 2) return points;
  const raw: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const la = Math.hypot(b.x - a.x, b.y - a.y) || 1, lc = Math.hypot(c.x - b.x, c.y - b.y) || 1, r = Math.min(corner, la / 2, lc / 2);
    const p1 = { x: b.x + ((a.x - b.x) / la) * r, y: b.y + ((a.y - b.y) / la) * r }, p2 = { x: b.x + ((c.x - b.x) / lc) * r, y: b.y + ((c.y - b.y) / lc) * r };
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; raw.push({ x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, y: u * u * p1.y + 2 * u * t * b.y + t * t * p2.y }); }
  }
  raw.push(points.at(-1)!);
  // Riparametrizzazione per lunghezza d'arco: velocità costante lungo la curva.
  const len = [0]; for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  const total = len.at(-1)!; const out: Pt[] = []; let j = 0;
  for (let i = 0; i <= steps; i++) {
    const d = (i / steps) * total; while (j < len.length - 2 && len[j + 1] < d) j++;
    const k = (d - len[j]) / Math.max(1e-6, len[j + 1] - len[j]);
    out.push({ x: raw[j].x + (raw[j + 1].x - raw[j].x) * k, y: raw[j].y + (raw[j + 1].y - raw[j].y) * k });
  }
  return out;
}

/** Posizione e direzione a progress p (0–1) con scostamento laterale in px. */
export function poseOnRoute(samples: Pt[], p: number, lateral = 0) {
  const f = Math.max(0, Math.min(1, p)) * (samples.length - 1), i = Math.min(samples.length - 2, Math.floor(f)), k = f - i;
  const a = samples[i], b = samples[i + 1];
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: a.x + dx * k + (-dy / l) * lateral, y: a.y + dy * k + (dx / l) * lateral, angle: Math.atan2(dy, dx) };
}

export type RouteTurn = { index: number; direction: 'left' | 'right'; angle: number };

/** Raggruppa i campioni della stessa manovra e ne conserva il punto di massima curvatura. */
export function routeTurns(path: Pt[], span = 8): RouteTurn[] {
  const turns: RouteTurn[] = [];
  let active: RouteTurn | undefined;
  for (let index = span; index < path.length - span; index++) {
    const a = path[index - span], b = path[index], c = path[index + span];
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    const next = Math.atan2(c.y - b.y, c.x - b.x);
    const delta = Math.atan2(Math.sin(next - heading), Math.cos(next - heading));
    const direction = delta < 0 ? 'left' : 'right';
    const angle = Math.abs(delta);
    if (angle < Math.PI / 6 || (active && active.direction !== direction)) {
      if (active) turns.push(active);
      active = undefined;
    }
    if (angle >= Math.PI / 6 && (!active || angle > active.angle)) active = { index, direction, angle };
  }
  if (active) turns.push(active);
  return turns;
}
