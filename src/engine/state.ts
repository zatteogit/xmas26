import { CAR_STATS, SCHEMA_VERSION, type CarStat, type Condition, type Effect, type Project } from '../../schemas';

/** Stato di gioco: serializzabile, nessun riferimento a DOM o Phaser. */
export type GameState = {
  schemaVersion: number;
  currentNode: string;
  visit: number; // contatore di ingressi: rende unici gli ID di transazione
  credits: number;
  xp: number;
  inventory: Record<string, number>;
  flags: Record<string, boolean>;
  choices: Record<string, string>;
  completedMissions: string[];
  /** Ricambi montati: posto sull'auto → oggetto. */
  car: Record<string, string>;
  /** Capi indossati: dove (Outfit, Testa…) → oggetto. */
  wear: Record<string, string>;
  /** Stazione memorizzata. Null rappresenta la radio spenta. */
  radio?: string | null;
  elapsedSec: number;
  appliedTx: string[];
};

export const initialState = (p: Project, nodeId = p.game.sequence[0]): GameState => ({
  schemaVersion: SCHEMA_VERSION, currentNode: nodeId, visit: 0,
  credits: p.game.start.credits, xp: p.game.start.xp,
  inventory: {}, flags: {}, choices: {}, completedMissions: [], car: {}, wear: {}, elapsedSec: 0, appliedTx: [],
});

export function applyEffect(s: GameState, e: Effect): GameState {
  switch (e.type) {
    case 'addCredits': return { ...s, credits: Math.max(0, s.credits + e.amount) };
    case 'addXp': return { ...s, xp: Math.max(0, s.xp + e.amount) };
    case 'addItem': return { ...s, inventory: { ...s.inventory, [e.item]: (s.inventory[e.item] ?? 0) + 1 } };
    case 'removeItem': {
      const left = (s.inventory[e.item] ?? 0) - 1; const inv = { ...s.inventory };
      if (left > 0) inv[e.item] = left; else delete inv[e.item];
      return { ...s, inventory: inv };
    }
    case 'setFlag': return { ...s, flags: { ...s.flags, [e.flag]: e.value } };
    case 'installPart': return { ...s, car: { ...s.car, [e.slot]: e.item } };
    case 'wear': return { ...s, wear: { ...s.wear, [e.slot]: e.item } };
    case 'unwear': {
      if (s.wear?.[e.slot] !== e.item) return s;
      const wear = { ...s.wear };
      delete wear[e.slot];
      return { ...s, wear };
    }
    case 'completeMission': return s.completedMissions.includes(e.mission) ? s : { ...s, completedMissions: [...s.completedMissions, e.mission] };
  }
}

/** Transazione atomica e idempotente: lo stesso txId non viene applicato due volte. */
export function applyTx(s: GameState, txId: string, effects: Effect[]): GameState {
  if (s.appliedTx.includes(txId)) return s;
  return { ...effects.reduce(applyEffect, s), appliedTx: [...s.appliedTx, txId] };
}

/** Somma di ciò che i ricambi montati cambiano, prestazione per prestazione. */
export function carMods(p: Project, s: Pick<GameState, 'car'>): Record<CarStat, number> {
  const out = Object.fromEntries(CAR_STATS.map((k) => [k, 0])) as Record<CarStat, number>;
  for (const id of Object.values(s.car ?? {})) { const m = p.items[id]?.mods; if (m) for (const k of CAR_STATS) out[k] += m[k]; }
  return out;
}
/** Punteggio dell'auto: la somma di tutte le prestazioni guadagnate. */
export const carScore = (p: Project, s: Pick<GameState, 'car'>) => Object.values(carMods(p, s)).reduce((a, b) => a + b, 0);
export const carPaint = (p: Project, s: Pick<GameState, 'car'>) => Object.values(s.car ?? {}).map((id) => p.items[id]?.paint).findLast(Boolean);
/** Vantaggi degli oggetti posseduti: si sommano. */
export const perk = (p: Project, s: GameState, key: 'discount' | 'pickupBonus') => Object.keys(s.inventory).reduce((a, id) => a + (p.items[id]?.[key] ?? 0), 0);

export function check(s: GameState, c: Condition, p: Project): boolean {
  switch (c.type) {
    case 'flag': return (s.flags[c.flag] ?? false) === c.value;
    case 'hasItem': return (s.inventory[c.item] ?? 0) > 0;
    case 'creditsGte': return s.credits >= c.amount;
    case 'missionDone': return s.completedMissions.includes(c.mission);
    case 'xpGte': return s.xp >= c.amount;
    case 'carScoreGte': return carScore(p, s) >= c.amount;
    case 'partInstalled': return Object.values(s.car ?? {}).includes(c.item);
    case 'wearing': return Object.values(s.wear ?? {}).includes(c.item);
  }
}
