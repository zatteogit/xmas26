/** Geometria del percorso guida: spline Catmull-Rom campionata a passo costante. Niente Phaser: serve anche allo Studio e ai test. */
export type Pt = { x: number; y: number };

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

export function sampleRoute(points: Pt[], steps = 400): Pt[] {
  if (points.length < 2) return points;
  const raw: Pt[] = []; const n = points.length - 1;
  for (let i = 0; i <= steps * 4; i++) {
    const u = (i / (steps * 4)) * n, k = Math.min(n - 1, Math.floor(u)), t = u - k;
    const p = (j: number) => points[Math.max(0, Math.min(n, j))];
    raw.push({ x: cr(p(k - 1).x, p(k).x, p(k + 1).x, p(k + 2).x, t), y: cr(p(k - 1).y, p(k).y, p(k + 1).y, p(k + 2).y, t) });
  }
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
