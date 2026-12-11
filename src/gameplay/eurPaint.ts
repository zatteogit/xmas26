import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';
import { roadContact, type Footprint } from './roadContact';

export type Crossing = Footprint;

/** Larghezza della fascia dipinta nel verso di marcia, in coordinate mappa. */
const zebraLength = 1.9;
export const eurCrossings: Crossing[] = [];
for (const [x, y, heading, width] of geometry.crossings) {
  const stripe = { x, y, heading, width: width * .88, length: zebraLength };
  // Più nodi OSM possono descrivere lo stesso attraversamento negli incroci complessi.
  // Una zebra già presente ha priorità su una sagoma sovrapposta.
  if (!eurCrossings.some(existing => roadContact({ ...stripe, length: zebraLength + .55 }, existing))) {
    eurCrossings.push(stripe);
  }
}

const cell = 18;
const grid = new Map<string, Crossing[]>();
for (const zebra of eurCrossings) {
  const reach = zebra.width / 2 + 2;
  for (let x = Math.floor((zebra.x - reach) / cell); x <= Math.floor((zebra.x + reach) / cell); x++) {
    for (let y = Math.floor((zebra.y - reach) / cell); y <= Math.floor((zebra.y + reach) / cell); y++) {
      const key = `${x}:${y}`;
      const items = grid.get(key);
      if (items) items.push(zebra);
      else grid.set(key, [zebra]);
    }
  }
}

export function paintAtCrossing(x: number, y: number) {
  return grid.get(`${Math.floor(x / cell)}:${Math.floor(y / cell)}`)?.some(zebra => {
    const dx = x - zebra.x, dy = y - zebra.y;
    const cos = Math.cos(zebra.heading), sin = Math.sin(zebra.heading);
    return Math.abs(dx * cos + dy * sin) <= zebra.length / 2 + .75
      && Math.abs(-dx * sin + dy * cos) <= zebra.width / 2 + .2;
  }) ?? false;
}
