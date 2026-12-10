import type { Project, Shop } from '../../schemas';
import { check, perk, type GameState } from './state';

type Entry = Shop['entries'][number];
/** Sconti attivi in un negozio: quelli a condizione più quelli dati dagli oggetti posseduti. Si sommano, fino al 90%. */
export function discounts(p: Project, s: GameState, shop: Shop) {
  const list = shop.offers.filter((o) => o.when.every((c) => check(s, c, p))).map((o) => ({ label: o.label, percent: o.percent }));
  for (const id of Object.keys(s.inventory)) { const i = p.items[id]; if (i?.discount) list.push({ label: i.name, percent: i.discount }); }
  return { list, percent: Math.min(90, list.reduce((a, o) => a + o.percent, 0)) };
}
export const priceOf = (p: Project, s: GameState, shop: Shop, e: Entry) => Math.round(e.price * (1 - discounts(p, s, shop).percent / 100));
export const unlocked = (p: Project, s: GameState, e: Entry) => e.requires.every((c) => check(s, c, p));
/** Quanto rende l'usato: una percentuale del prezzo pieno. */
export const resaleOf = (shop: Shop, e: Entry) => Math.floor((e.price * shop.buyback) / 100);
export { perk };
