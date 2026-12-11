/** Testo dei dialoghi: *enfasi*, _sottovoce_, ~tremolante~. Il resto è testo normale. */
export type Glyph = { ch: string; kind: '' | 'hl' | 'soft' | 'wave' };
const MARK: Record<string, Glyph['kind']> = { '*': 'hl', _: 'soft', '~': 'wave' };

export function parseRich(text: string): Glyph[] {
  const out: Glyph[] = [];
  for (const part of text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/)) {
    const kind = part.length > 2 && part[0] === part.at(-1) ? MARK[part[0]] : undefined;
    for (const ch of kind ? part.slice(1, -1) : part) out.push({ ch, kind: kind ?? '' });
  }
  return out;
}
export const plainText = (text: string) => parseRich(text).map((g) => g.ch).join('');

/** Momento (ms) in cui compare ogni lettera: ritmo costante, con una pausa dopo la punteggiatura. */
export function typeTimes(glyphs: Glyph[], perSecond: number, pauseMs: number): number[] {
  const step = 1000 / perSecond; let t = 0;
  return glyphs.map((g, i) => {
    const at = t; t += step;
    const last = i === glyphs.length - 1 || glyphs[i + 1].ch === ' ';
    if (last && /[.!?…]/.test(g.ch)) t += pauseMs; else if (last && /[,;:—]/.test(g.ch)) t += pauseMs / 2;
    return at;
  });
}
/** Raggruppa le lettere in tratti con lo stesso stile e la stessa visibilità. */
export function runs(glyphs: Glyph[], shown: number) {
  const out: { text: string; kind: Glyph['kind']; hidden: boolean; start: number }[] = [];
  glyphs.forEach((g, i) => {
    const hidden = i >= shown, lastRun = out.at(-1);
    if (lastRun && lastRun.kind === g.kind && lastRun.hidden === hidden) lastRun.text += g.ch; else out.push({ text: g.ch, kind: g.kind, hidden, start: i });
  });
  return out;
}
