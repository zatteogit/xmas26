/** Limite di car-following: riserva un intervallo di reazione e spazio per frenare. */
export function trafficSpeed(gap: number, leader: number, cruise: number, deceleration: number, reaction = .75) {
  const lag = deceleration * reaction;
  return Math.min(cruise, Math.max(0, Math.sqrt(lag * lag + leader * leader + 2 * deceleration * Math.max(0, gap)) - lag));
}

export function approachTrafficSpeed(speed: number, target: number, dt: number, acceleration = 115, braking = 410) {
  return speed + Math.max(-braking * dt, Math.min(acceleration * dt, target - speed));
}

/** Posizione sul percorso della pattuglia più vicina all'auto, espressa come distanza dall'inizio della strada. */
export function roadProjection(points: { x: number; y: number }[], x: number, y: number) {
  let nearest = Infinity, at = 0, length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y, span = Math.hypot(dx, dy);
    if (!span) continue;
    const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (y-a.y)*dy) / (span*span)));
    const distance = Math.hypot(x - a.x - dx*t, y - a.y - dy*t);
    if (distance < nearest) { nearest = distance; at = length + span*t; }
    length += span;
  }
  return { distance: nearest, at, length };
}

/** Distanza dal conflitto se due veicoli raggiungerebbero lo stesso incrocio quasi insieme. */
export function crossingYield(a: { x: number; y: number; dx: number; dy: number; speed: number },
  b: { x: number; y: number; dx: number; dy: number; speed: number }, clearance: number) {
  const x = b.x - a.x, y = b.y - a.y;
  const cross = a.dx * b.dy - a.dy * b.dx;
  if (Math.abs(cross) < .57 || b.speed < 2) return;
  const left = (x * b.dy - y * b.dx) / cross;
  const other = (x * a.dy - y * a.dx) / cross;
  if (left < 0 || other < 0) return;
  const myTime = left / Math.max(3, a.speed), otherTime = other / b.speed;
  if (myTime > 2 || otherTime > 2 || Math.abs(myTime - otherTime) > .85) return;
  const comesFromRight = a.dx * y - a.dy * x > 0;
  if (comesFromRight || (other < clearance && other + 2 < left)) return left;
}
