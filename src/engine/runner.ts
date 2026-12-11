/** StoryRunner: unico punto in cui lo stato di gioco cambia. */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Effect, Project } from '../../schemas';
import { END, nextNodeId } from './graph';
import { applyTx, check, initialState, type GameState } from './state';

export type Mode = 'play' | 'show' | 'autoplay';
export type RunnerState = {
  game: GameState;
  checkpoints: GameState[]; // uno per ogni ingresso in scena
  mode: Mode;
  paused: boolean;
  muted: boolean;
  driveCoachSeen?: boolean;
  autopilot: boolean;
  ended: boolean;
};

const SAVE_KEY = 'xmas26.save.v1';

export class StoryRunner {
  readonly store: StoreApi<RunnerState>;
  constructor(public project: Project, opts: { mode?: Mode; from?: string; state?: GameState; persist?: boolean } = {}) {
    const mode = opts.mode ?? 'play';
    const game = opts.state ?? initialState(project, opts.from);
    this.store = createStore<RunnerState>(() => ({ game, checkpoints: [game], mode, paused: false, muted: false, autopilot: mode !== 'play', ended: false }));
    this.persist = opts.persist ?? false;
    this.skipIfNeeded();
  }
  private persist: boolean;
  get state() { return this.store.getState(); }
  get node() { return this.project.nodes[this.state.game.currentNode]; }
  /** ID di transazione legato alla visita corrente: rieseguire la stessa scena non duplica i premi di una visita già conclusa. */
  txId(suffix: string) { const g = this.state.game; return `${g.currentNode}#${g.visit}:${suffix}`; }

  private set(patch: Partial<RunnerState>) {
    this.store.setState(patch);
    if (this.persist && patch.game) try { localStorage.setItem(SAVE_KEY, JSON.stringify(patch.game)); } catch { /* salvataggio non disponibile */ }
  }
  static loadSave(): GameState | undefined {
    try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; }
  }
  static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignora */ } }

  /** Applica effetti una sola volta (acquisti, premi). */
  apply(suffix: string, effects: Effect[]) { this.set({ game: applyTx(this.state.game, this.txId(suffix), effects) }); }
  choose(key: string, value: string) { this.set({ game: { ...this.state.game, choices: { ...this.state.game.choices, [key]: value } } }); }

  /** Conclude la scena corrente con un outcome ed eventuali effetti, poi avanza. */
  complete(outcome?: string, effects: Effect[] = []) {
    const node = this.node; if (!node || this.state.ended) return;
    const o = outcome ?? node.fallback;
    let game = applyTx(this.state.game, this.txId(`complete`), effects);
    game = { ...game, choices: { ...game.choices, [node.id]: o } };
    this.enter(nextNodeId(this.project, node.id, o), game);
  }
  private enter(nodeId: string, game: GameState) {
    if (nodeId === END) { this.set({ game, ended: true }); return; }
    // Varco: senza i requisiti si finisce nella scena di recupero (che poi riporta qui o prosegue).
    const gate = this.project.nodes[nodeId];
    if (gate?.orElse && this.project.nodes[gate.orElse] && !(gate.orElse in game.choices) && !gate.requires.every((c) => check(game, c, this.project))) nodeId = gate.orElse;
    const next = { ...game, currentNode: nodeId, visit: game.visit + 1 };
    this.set({ game: next, checkpoints: [...this.state.checkpoints, next], ended: false });
    this.skipIfNeeded();
  }
  private skipIfNeeded() {
    const n = this.node;
    if (n && n.skipIf.length && n.skipIf.every((c) => check(this.state.game, c, this.project))) this.complete(n.fallback);
  }

  /* ---- Regia ---- */
  skip() { if (this.node?.skippable) this.complete(this.node.fallback); return !!this.node?.skippable; }
  restartNode() { const cp = this.state.checkpoints.at(-1)!; this.set({ game: { ...cp, visit: this.state.game.visit + 1 }, ended: false }); }
  restartGame() { const g = initialState(this.project); this.set({ game: g, checkpoints: [g], ended: false }); }
  /** Torna a un checkpoint: lo stato torna quello di allora. */
  goToCheckpoint(index: number) {
    const cps = this.state.checkpoints.slice(0, index + 1); const cp = cps.at(-1); if (!cp) return;
    this.set({ game: { ...cp, visit: this.state.game.visit + 1 }, checkpoints: cps, ended: false });
  }
  tick(dtSec: number) { if (!this.state.paused && !this.state.ended) this.store.setState({ game: { ...this.state.game, elapsedSec: this.state.game.elapsedSec + dtSec } }); }
  setMode(mode: Mode) { this.set({ mode, autopilot: mode !== 'play' }); }
  setRadio(music: string | null) {
    if (music !== this.state.game.radio) this.set({ game: { ...this.state.game, radio: music } });
  }
  finishDriveCoach() { this.set({ driveCoachSeen: true }); }
  toggle(key: 'paused' | 'muted' | 'autopilot') { this.set({ [key]: !this.state[key] } as Partial<RunnerState>); }
}
