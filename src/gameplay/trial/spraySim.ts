/** Bomboletta spray: regole della prova, senza disegno.
 *  Un post finito sui social ha delle parole sbagliate: si sceglie la parola e si tiene premuto per coprirla.
 *  Coprire una parola giusta fa perdere tempo e vernice (errore comico, non blocca). */
import type { Trial } from '../../../schemas';

export type SprayWord = { text: string; fix?: string };
export type SprayCfg = Trial['spray'];

/** «Buon [Nattale|Natale]!» → parole; quelle tra quadre sono da correggere. La punteggiatura attaccata resta attaccata. */
export function parsePost(text: string): SprayWord[] {
  const out: SprayWord[] = [];
  const re = /([^\s[\]]*)\[([^\]|]+)\|([^\]]+)\]([^\s[]*)|[^\s]+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[2] !== undefined) out.push({ text: `${m[1]}${m[2].trim()}${m[4]}`, fix: `${m[1]}${m[3].trim()}${m[4]}` });
    else out.push({ text: m[0] });
  }
  return out;
}

/** Quali post toccano in questa partita: `ask` post, a rotazione secondo il seme. */
export function pickPosts(cfg: SprayCfg, seed: number) {
  const all = cfg.posts.filter((p) => parsePost(p.text).some((w) => w.fix));
  if (!all.length) return [];
  const n = Math.min(cfg.ask, all.length), from = Math.abs(seed) % all.length;
  return Array.from({ length: n }, (_, i) => all[(from + i) % all.length]);
}

export type WordState = 'da-fare' | 'corretta' | 'sprecata';
const NEXT_POST_MS = 900;

export function spraySim(cfg: SprayCfg, seed = 1) {
  const posts = pickPosts(cfg, seed).map((p) => ({ ...p, words: parsePost(p.text) }));
  const total = posts.reduce((n, p) => n + p.words.filter((w) => w.fix).length, 0);
  const fresh = (i: number) => ({ cover: posts[i]?.words.map(() => 0) ?? [], state: (posts[i]?.words.map(() => 'da-fare') ?? []) as WordState[] });
  const s = {
    t: 0, post: 0, cursor: 0, ...fresh(0), paint: cfg.paint, fixed: 0, wasted: 0, spraying: false,
    over: posts.length === 0, won: posts.length === 0, msg: undefined as undefined | { text: string; ok: boolean; at: number; n: number }, nextAt: undefined as number | undefined, endAt: undefined as number | undefined,
  };
  const words = () => posts[s.post]?.words ?? [];
  const leftHere = () => words().filter((w, i) => w.fix && s.state[i] === 'da-fare').length;
  const say = (list: string[], ok: boolean, n: number) => { if (list.length) s.msg = { text: list[n % list.length], ok, at: s.t, n }; };
  const finish = () => { s.over = true; s.spraying = false; s.won = total > 0 && s.fixed / total >= cfg.passAt; };
  return {
    s, posts, total,
    words,
    move(dir: -1 | 1) { if (s.over || s.nextAt !== undefined || s.endAt !== undefined) return; s.cursor = Math.max(0, Math.min(words().length - 1, s.cursor + dir)); },
    point(i: number) { if (s.over || s.nextAt !== undefined || s.endAt !== undefined) return; if (i >= 0 && i < words().length) s.cursor = i; },
    /** Un passo: `spray` = il pulsante è tenuto premuto. */
    step(dtMs: number, spray: boolean) {
      if (s.over) return;
      s.t += dtMs;
      if (s.endAt !== undefined) { s.spraying = false; if (s.t >= s.endAt) finish(); return; } // l'ultima correzione resta un attimo sul muro
      if (s.nextAt !== undefined) { // pausa tra un post e l'altro
        s.spraying = false;
        if (s.t >= s.nextAt) { s.nextAt = undefined; s.post++; s.cursor = 0; Object.assign(s, fresh(s.post)); }
        return;
      }
      const i = s.cursor, w = words()[i];
      s.spraying = spray && !!w && s.state[i] === 'da-fare' && s.paint > 0;
      if (s.spraying) {
        s.paint = Math.max(0, s.paint - dtMs / 1000);
        s.cover[i] = Math.min(1, s.cover[i] + dtMs / cfg.holdMs);
        if (s.cover[i] >= 1) {
          if (w.fix) { s.state[i] = 'corretta'; s.fixed++; say(cfg.labels.fixed, true, s.fixed - 1); }
          else { s.state[i] = 'sprecata'; s.wasted++; s.t += cfg.wastePenaltySec * 1000; say(cfg.labels.wasted, false, s.wasted - 1); }
          s.spraying = false;
        }
      }
      if (leftHere() === 0) { if (s.post + 1 < posts.length) s.nextAt = s.t + NEXT_POST_MS; else { s.endAt = s.t + NEXT_POST_MS; return; } }
      if (s.t >= cfg.durationSec * 1000) return finish();
      if (s.paint <= 0) { s.msg = { text: cfg.labels.empty, ok: false, at: s.t, n: 0 }; return finish(); }
    },
    /** Autoplay: va sull'errore più vicino e lo copre. Restituisce cosa fare in questo fotogramma. */
    bot(): { move: -1 | 0 | 1; spray: boolean } {
      const ws = words(); let best = -1;
      ws.forEach((w, i) => { if (w.fix && s.state[i] === 'da-fare' && (best < 0 || Math.abs(i - s.cursor) < Math.abs(best - s.cursor))) best = i; });
      if (best < 0) return { move: 0, spray: false };
      return best === s.cursor ? { move: 0, spray: true } : { move: best > s.cursor ? 1 : -1, spray: false };
    },
  };
}
