export type Footprint = { x: number; y: number; heading: number; length: number; width: number };

function axes(angle: number) {
  const x = Math.cos(angle), y = Math.sin(angle);
  return [{ x, y }, { x: -y, y: x }] as const;
}

/** Contatto tra le sagome dal muso alla coda, anche tra veicoli orientati diversamente. */
export function roadContact(a: Footprint, b: Footprint) {
  const dx = a.x - b.x, dy = a.y - b.y;
  if (Math.hypot(dx, dy) >= (Math.hypot(a.length, a.width) + Math.hypot(b.length, b.width)) * .5) return;
  const [ahead, aside] = axes(a.heading), [bhead, bside] = axes(b.heading);
  let nearest: { nx: number; ny: number; depth: number } | undefined;
  for (const axis of [ahead, aside, bhead, bside]) {
    const center = dx * axis.x + dy * axis.y;
    const reach = (Math.abs(axis.x * ahead.x + axis.y * ahead.y) * a.length
      + Math.abs(axis.x * aside.x + axis.y * aside.y) * a.width
      + Math.abs(axis.x * bhead.x + axis.y * bhead.y) * b.length
      + Math.abs(axis.x * bside.x + axis.y * bside.y) * b.width) / 2;
    const depth = reach - Math.abs(center);
    if (depth <= 0) return;
    if (!nearest || depth < nearest.depth) {
      const side = center < 0 ? -1 : 1;
      nearest = { nx: axis.x * side, ny: axis.y * side, depth };
    }
  }
  return nearest;
}
