import { SCHEMA_VERSION, type Condition, type Effect, type Project } from '../../schemas';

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
  elapsedSec: number;
  appliedTx: string[];
};

export const initialState = (p: Project, nodeId = p.game.sequence[0]): GameState => ({
  schemaVersion: SCHEMA_VERSION, currentNode: nodeId, visit: 0,
  credits: p.game.start.credits, xp: p.game.start.xp,
  inventory: {}, flags: {}, choices: {}, completedMissions: [], elapsedSec: 0, appliedTx: [],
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
    case 'completeMission': return s.completedMissions.includes(e.mission) ? s : { ...s, completedMissions: [...s.completedMissions, e.mission] };
  }
}

/** Transazione atomica e idempotente: lo stesso txId non viene applicato due volte. */
export function applyTx(s: GameState, txId: string, effects: Effect[]): GameState {
  if (s.appliedTx.includes(txId)) return s;
  return { ...effects.reduce(applyEffect, s), appliedTx: [...s.appliedTx, txId] };
}

export function check(s: GameState, c: Condition): boolean {
  switch (c.type) {
    case 'flag': return (s.flags[c.flag] ?? false) === c.value;
    case 'hasItem': return (s.inventory[c.item] ?? 0) > 0;
    case 'creditsGte': return s.credits >= c.amount;
    case 'missionDone': return s.completedMissions.includes(c.mission);
  }
}
