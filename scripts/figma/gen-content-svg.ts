// Contenuti del gioco → tavole SVG per la pagina «Contenuti» di Figma.
// Importando l'SVG in Figma, l'id di ogni <text> diventa il nome del livello: è il puntatore al campo (vedi src/figma/contentMap.ts).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { entries, sequenceText, type Entry } from '../../src/figma/contentMap';
import { keyLabel } from '../../src/editor/labels';

const OUT = '.studio/figma/'; mkdirSync(OUT, { recursive: true });
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const coll = (c: string) => readdirSync(`content/${c}`).filter((f) => f.endsWith('.json')).map((f) => read(`content/${c}/${f}`));
const game = read('content/game.json');
const BOARDS: [string, string[]][] = [
  ['Gioco, messaggi e tema', ['game', 'themes']],
  ['Scaletta e scene', ['@sequence', 'nodes']],
  ['Dialoghi e scelte', ['dialogues', 'choices']],
  ['Prove, quiz e puzzle', ['quizzes', 'puzzles', 'trials']],
  ['Negozi, oggetti e premi', ['shops', 'rewards', 'items']],
  ['Persone, tributo, musica e luoghi', ['characters', 'galleries', 'music', 'cities', 'routes']],
  ['Testi delle scene e sottotitoli', ['layouts', 'timelines']],
];
const NAMES: Record<string, string> = { game: 'Gioco', themes: 'Tema', nodes: 'Scena', dialogues: 'Dialogo', choices: 'Scelta', quizzes: 'Quiz', puzzles: 'Puzzle', trials: 'Prova', shops: 'Negozio', rewards: 'Premio',
  items: 'Oggetto', characters: 'Persona', galleries: 'Galleria', music: 'Musica', cities: 'Città', routes: 'Percorso', layouts: 'Scena · testi', timelines: 'Filmato · sottotitoli' };
// Etichette in italiano per i campi che l'editor non nomina: sulle tavole si leggono al posto delle chiavi del JSON.
const IT: Record<string, string> = { questions: 'Domande', options: 'Risposte', text: 'Testo', entries: 'Voci', title: 'Titolo', correct: 'Giusta (sì/no)', lines: 'Battute', race: 'Gara', stock: 'Pezzi disponibili',
  description: 'Descrizione', role: 'Ruolo', targetDurationSec: 'Durata prevista (s)', label: 'Etichetta', challenges: 'Sfide', rewardEffects: 'Premi', lockedText: 'Testo se bloccato', source: 'Fonte', explain: 'Spiegazione',
  items: 'Oggetti', colors: 'Colori', landmarks: 'Luoghi', intro: 'Apertura', audio: 'Audio', timeoutSec: 'Tempo massimo (s)', successFeedback: 'Messaggio se va bene', failFeedback: 'Messaggio se va male', radio: 'Radio',
  missions: 'Missioni', year: 'Anno', line: 'Battuta', caption: 'Didascalia', effects: 'Effetti', consolationEffects: 'Premio di consolazione', spray: 'Bomboletta', install: 'Montaggio', street: 'Strada', posts: 'Post',
  frequency: 'Frequenza', durationSec: 'Durata (s)', cameos: 'Comparse', bike: 'Bici', walkIn: 'Ingresso', subtitle: 'Sottotitolo', reply: 'Risposta del personaggio', poor: 'Senza crediti', surges: 'Scatti',
  secondsPerQuestion: 'Secondi per domanda', roster: 'Squadra', prompt: 'Consegna', passAt: 'Soglia per passare', match: 'Coppie', greeting: 'Saluto', boxing: 'Pugilato', shuffle: 'Mescola (sì/no)', fonts: 'Caratteri',
  feedback: 'Messaggio', buyback: 'Prezzo di riacquisto', author: 'Autore', taunts: 'Provocazioni', sign: 'Insegna', quests: 'Incarichi', offers: 'Offerte', laps: 'Giri', skippable: 'Si può saltare (sì/no)',
  secondsPerEntry: 'Secondi per voce', requires: 'Richiede', requiredText: 'Testo se manca', percent: 'Percentuale', outro: 'Chiusura', hearts: 'Cuori', heading: 'Titoli', display: 'Titoloni', body: 'Testo',
  bg: 'Sfondo', surface: 'Pannelli', accent: 'Accento', accent2: 'Secondo accento', ok: 'Giusto', ko: 'Sbagliato', road: 'Strada', roadLine: 'Riga della strada', grass: 'Prato', sidewalk: 'Marciapiede',
  building: 'Palazzi', buildingAlt: 'Palazzi (variante)', buildingWarm: 'Palazzi (caldi)', buildingShade: 'Palazzi (ombra)', tree: 'Alberi', landmark: 'Monumenti', water: 'Acqua', park: 'Parco', muted: 'Testo secondario',
  clips: 'Clip', clip: 'Clip', discount: 'Sconto', price: 'Prezzo', amount: 'Quantità', name: 'Nome' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const label = (e: Entry) => e.path.map((k) => (typeof k === 'number' ? String(k + 1) : (IT[k] ?? keyLabel(k)))).join(' › ');
let total = 0;
BOARDS.forEach(([title, parts], bi) => {
  const cards: { name: string; rows: { label: string; pointer: string; value: string }[] }[] = [];
  for (const c of parts) {
    if (c === '@sequence') {
      const titles = Object.fromEntries(coll('nodes').map((n) => [n.id, n.title]));
      cards.push({ name: 'Scaletta · una riga per scena, si riordina spostando le righe', rows: [{ label: 'Ordine delle scene', pointer: '@game#sequence', value: sequenceText(game.sequence, titles).replace(/\n/g, ' ↵ ') }] });
      continue;
    }
    const docs = c === 'game' ? [game] : coll(c);
    for (const d of docs) {
      const es = entries(c, d.id, d).filter((e) => !(c === 'game' && e.path[0] === 'sequence'));
      if (es.length) cards.push({ name: `${NAMES[c]} · ${d.title ?? d.name ?? d.id}  (${c === 'game' ? 'game' : c + '/' + d.id})`, rows: es.map((e) => ({ label: label(e), pointer: e.pointer, value: e.value })) });
    }
  }
  let y = 0; const body: string[] = [];
  for (const card of cards) {
    body.push(`<g id="card:${esc(card.name)}">`);
    for (const r of card.rows) {
      y += 30;
      body.push(`<g id="row"><text id="label" x="24" y="${y}" font-family="Inter" font-size="16" fill="#c9bfe0">${esc(r.label)}</text><text id="${esc(r.pointer)}" x="360" y="${y}" font-family="Inter" font-weight="700" font-size="18" fill="#ffffff">${esc(r.value)}</text></g>`);
      total++;
    }
    body.push('</g>'); y += 30;
  }
  const file = `${OUT}contenuti-${bi + 1}.svg`;
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="${y + 30}" viewBox="0 0 1100 ${y + 30}">\n${body.join('\n')}\n</svg>\n`);
  console.log(file, '·', title, '·', cards.length, 'schede,', cards.reduce((n, c) => n + c.rows.length, 0), 'campi');
});
writeFileSync(OUT + 'contenuti-tavole.json', JSON.stringify(BOARDS.map(([t]) => t)));
console.log('campi in tutto:', total);
