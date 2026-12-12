/**
 * Dati per scripts/figma/organize.figma.js: Figma ordinato come il gioco. Una pagina per capitolo, una riga per ogni passo
 * della scaletta (e per le diramazioni), con vicino tutto ciò che quel passo usa: card dei contenuti, scena, filmato, schermate.
 * Ciò che non appartiene a un passo (persone, oggetti in comune, musica, tema) va nella pagina dei comuni.
 */
import { loadBag } from './lib';

const bag = loadBag();
const CHAPTERS: [string, string, RegExp][] = [
  ['1 · Intro', 'Intro', /^(sigla-intro|intro-|prologo|autoradio)/],
  ['2 · Analisi', 'Gang Analisi', /^analytics-/],
  ['3 · Copy', 'Gang Copy', /^(copy-|strada-lavoro)/],
  ['4 · Grafica', 'Gang Grafica e Markup', /^(design-|strada-bici)/],
  ['5 · Social', 'Gang Social', /^social-/],
  ['6 · Finale', 'Finale', /^(finale|tributo|varco-)/],
];
const CONTENT = ['dialogues', 'choices', 'quizzes', 'puzzles', 'trials', 'shops', 'rewards', 'routes', 'galleries'];
const INNER = ['quizzes', 'puzzles', 'rewards', 'choices', 'items', 'dialogues'];
const owner = (id: string) => CONTENT.find((c) => bag[c]?.[id]);
const strings = (x: unknown, out: Set<string> = new Set()): Set<string> => { if (typeof x === 'string') out.add(x); else if (x && typeof x === 'object') Object.values(x).forEach((v) => strings(v, out)); return out; };
const taken = new Set<string>(), take = (k: string) => (taken.has(k) ? [] : (taken.add(k), [k]));

// ordine: la scaletta, poi le diramazioni (nodi fuori scaletta) subito dopo il passo da cui partono
const seq: string[] = [...bag.game.sequence];
for (const id of Object.keys(bag.nodes).sort()) if (!seq.includes(id)) {
  const from = seq.findLastIndex((s) => strings(bag.nodes[s]).has(id) || strings(bag[owner(bag.nodes[s].content) ?? '']?.[bag.nodes[s].content]).has(id));
  seq.splice(from >= 0 ? from + 1 : seq.length, 0, id);
}
const chapters = CHAPTERS.map(([page, title]) => ({ page, title, steps: [] as any[] }));
for (const id of seq) {
  const n = bag.nodes[id], ch = CHAPTERS.findIndex(([, , re]) => re.test(id));
  const c = n.content ? owner(n.content) : undefined, cards = [...take('nodes/' + id)];
  if (c) {
    cards.push(...take(c + '/' + n.content));
    const doc = bag[c][n.content], refs = strings(doc);
    for (const k of INNER) for (const r of refs) if (bag[k]?.[r] && !(k === 'dialogues' && c === 'dialogues')) cards.push(...take(k + '/' + r));
  }
  if (n.layout) cards.push(...take('layouts/' + n.layout));
  if (n.timeline) cards.push(...take('timelines/' + n.timeline));
  const frames = n.layout && bag.layouts[n.layout] ? take('frame:' + bag.layouts[n.layout].title).map((k) => k.slice(6)) : [];
  const motions = n.timeline && bag.timelines[n.timeline] ? take('motion:' + bag.timelines[n.timeline].title).map((k) => 'Motion · ' + k.slice(7)) : [];
  chapters[ch < 0 ? chapters.length - 1 : ch].steps.push({ id, title: n.title, branch: !bag.game.sequence.includes(id), cards, frames, motions, route: c === 'routes' ? n.content : undefined, pickers: c === 'trials' && bag.trials[n.content]?.roster?.length ? ['Sfidanti a scelta · ' + n.content] : [] });
}
// Card rimaste fuori (quiz e puzzle di riserva, scelte): nel capitolo del loro prefisso, in fondo.
const PREFIX: [RegExp, number][] = [[/^analytics-/, 1], [/^copy-/, 2], [/^design-/, 3], [/^social-/, 4]];
for (const c of [...CONTENT, 'layouts', 'timelines']) for (const id of Object.keys(bag[c] ?? {}).sort()) {
  const k = c + '/' + id, ch = PREFIX.find(([re]) => re.test(id));
  if (taken.has(k) || !ch) continue;
  let rest = chapters[ch[1]].steps.find((s) => s.id === '@altro');
  if (!rest) chapters[ch[1]].steps.push(rest = { id: '@altro', title: 'Altro di questo capitolo (non in scaletta)', branch: true, cards: [], frames: [], motions: [] });
  rest.cards.push(...take(k));
}
console.log(JSON.stringify({ chapters, common: '0 · Scaletta e comuni' }));
