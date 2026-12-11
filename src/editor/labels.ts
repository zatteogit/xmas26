/**
 * Parole dello Studio: come chiamare, per chi non programma, campi e valori che negli schemi hanno nomi tecnici.
 * Riguarda solo l'interfaccia dell'editor: nei file restano i nomi originali.
 * Un campo con `label` nello schema usa quello; qui si coprono i campi senza etichetta e i valori degli elenchi.
 */

/** Etichette per i campi senza `label` nello schema (chiave → nome leggibile). */
export const KEY_LABELS: Record<string, string> = {
  // Gioco
  start: 'Si parte con', credits: 'Crediti', xp: 'Esperienza (XP)', budget: 'Durata della presentazione', nominalSec: 'Durata prevista (s)', maxSec: 'Durata massima (s)',
  width: 'Larghezza', height: 'Altezza', canvas: 'Formato', schemaVersion: 'Versione',
  // Auto e ricambi
  topSpeed: 'Velocità massima', acceleration: 'Accelerazione', steering: 'Sterzo', grip: 'Tenuta', suspension: 'Sospensioni', style: 'Stile',
  // Negozio: testi dei tasti e delle etichette
  buy: 'Compra', fit: 'Monta', buyFit: 'Compra e monta', fitted: 'Montato', owned: 'Già tuo', soldOut: 'Esaurito', locked: 'Bloccato', sell: 'Vendi', exit: 'Esci', aisle: 'Reparto',
  wallet: 'Portafoglio', fittedNow: 'Appena montato', empty: 'Quando non c’è nulla', price: 'Prezzo', free: 'Gratis', wear: 'Indossa', unwear: 'Togli', buyWear: 'Compra e indossa',
  worn: 'Addosso', wornNow: 'Appena indossato', must: 'Da prendere per forza', nothing: 'Niente', discount: 'Sconto', pickup: 'Bonus raccolta',
  // Argomenti delle prove
  lavoro: 'Il nostro lavoro', fisica: 'Fisica', bilancio: 'Bilancio', sport: 'Prova fisica', altro: 'Altro',
  // Prove: testi a schermo
  versus: 'Contro', accept: 'Accetta la sfida', next: 'Avanti', question: 'Domanda', timeUp: 'Tempo scaduto', streak: 'Serie', right: 'Giusta', wrong: 'Sbagliata', score: 'Punteggio',
  passed: 'Prova superata', failed: 'Prova non superata', pedal: 'Pedala', sprint: 'Scatto', draft: 'Scia', breath: 'Fiato', cadence: 'Cadenza', finish: 'Traguardo', hill: 'Salita',
  dodge: 'Schiva', block: 'Para', punch: 'Colpo', power: 'Colpo speciale', open: 'Scoperto', down: 'Al tappeto', round: 'Ripresa', stars: 'Stelline', questHint: 'Suggerimento della missione',
  liveJoin: 'Sfida dal vivo: invito', liveKey: 'Sfida dal vivo: tasto', liveOn: 'Sfida dal vivo: attiva', liveP1: 'Giocatore 1', liveP2: 'Giocatore 2', tie: 'Pareggio',
  lights: 'Semafori', go: 'Via!', gas: 'Gas', brake: 'Freno', lane: 'Corsia', slip: 'Scia', lap: 'Giro', place: 'Posizione', lastLap: 'Ultimo giro', chicane: 'Chicane', pit: 'Pit stop',
  pitDone: 'Pit stop fatto', tooFast: 'Troppo veloce', first: 'Primo', notFirst: 'Non primo', falseStart: 'Falsa partenza', rocket: 'Partenza a razzo', wide: 'Largo in curva',
  overtake: 'Sorpasso fatto', overtaken: 'Sorpasso subito', hint: 'Suggerimento', errors: 'Errori', paint: 'Vernice', time: 'Tempo', wasted: 'Vernice sprecata', fixed: 'Corretta', summary: 'Riepilogo',
  // Effetti, layout e timeline
  type: 'Tipo', flag: 'Segnalino', value: 'Valore', amount: 'Quantità', x: 'X', y: 'Y', scale: 'Scala', opacity: 'Opacità', rotation: 'Rotazione (°)', blur: 'Sfocatura (px)',
  elements: 'Elementi', tracks: 'Tracce', name: 'Nome', kind: 'Tipo', volume: 'Volume', muted: 'Disattivata', clips: 'Clip',
  // Guardaroba
  pattern: 'Fantasia', shorts: 'Pantaloncini', glasses: 'Occhiali',
};

/** Valori degli elenchi a scelta: per ogni campo, valore → nome leggibile. `*` vale per qualunque campo. */
export const VALUE_LABELS: Record<string, Record<string, string>> = {
  '*': {
    // tipi di scena
    cutscene: 'Filmato', radio: 'Autoradio', drive: 'Guida', dialogue: 'Dialogo', quiz: 'Quiz', puzzle: 'Puzzle', choice: 'Scelta', shop: 'Negozio', reward: 'Premio', gallery: 'Galleria', trial: 'Prova', end: 'Finale',
    // clip
    show: 'Mostra', tween: 'Movimento', caption: 'Sottotitolo', audio: 'Audio',
    // elementi
    image: 'Immagine', text: 'Testo', rect: 'Forma',
    // puzzle
    order: 'Metti in ordine', match: 'Associa', select: 'Seleziona',
    // prove
    domande: 'Domande', bici: 'Bici', pugilato: 'Pugilato', 'bici-pugilato': 'Bici, poi pugilato', 'gran-premio': 'Gran premio', spray: 'Bomboletta', domanda: 'Domanda al volo',
    // negozi e oggetti
    negozio: 'Negozio', garage: 'Garage', boutique: 'Boutique', oggetto: 'Oggetto', ricambio: 'Ricambio', casa: 'Casa', vestito: 'Vestito',
    // città
    water: 'Acqua', park: 'Parco', plaza: 'Piazza', circle: 'Cerchio',
    // allineamenti e lati
    left: 'Sinistra', center: 'Centro', right: 'Destra',
    // andamento dei movimenti
    linear: 'Costante', in: 'Parte piano', out: 'Arriva piano', inOut: 'Morbido', back: 'Con rimbalzo',
    // argomenti
    lavoro: 'Il nostro lavoro', fisica: 'Fisica', bilancio: 'Bilancio', sport: 'Prova fisica', altro: 'Altro',
    // suono
    sine: 'Morbida (sinusoide)', triangle: 'Dolce (triangolare)', square: 'Squadrata', sawtooth: 'Ruvida (dente di sega)',
    // cappelli e fantasie
    santa: 'Babbo Natale', cap: 'Cappellino', plain: 'Tinta unita', floral: 'Floreale', stripe: 'A righe', camo: 'Mimetica', check: 'A quadri', baroque: 'Barocca',
    sinistro: 'Sinistro', destro: 'Destro', montante: 'Montante',
    'dialogo-sinistra': 'Posto a sinistra nel dialogo', 'dialogo-destra': 'Posto a destra nel dialogo',
    'campo-lungo': 'Campo lungo', 'a-due': 'A due', 'primo-piano': 'Primo piano', dettaglio: 'Dettaglio', confronto: 'Confronto',
    civilta: 'Palazzo della Civiltà', congressi: 'Palazzo dei Congressi', fungo: 'Fungo', obelisco: 'Obelisco',
    approvato: 'Approvato', 'da-sistemare': 'Da sistemare', placeholder: 'Segnaposto',
  },
  model: { sport: 'Palazzo dello Sport' },
  kind: { chicane: 'Chicane', pit: 'Pit stop' },
};

const pretty = (v: string) => { const s = v.replace(/[-_]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
/** Nome leggibile di un valore di elenco. */
export const valueLabel = (field: string | undefined, value: string) => VALUE_LABELS[field ?? '']?.[value] ?? VALUE_LABELS['*'][value] ?? pretty(value);
/** Nome leggibile di un campo senza etichetta. */
export const keyLabel = (key: string) => KEY_LABELS[key] ?? pretty(key);

/**
 * Divide un'etichetta lunga in nome breve e spiegazione: il nome sta accanto al campo, la spiegazione sotto, in piccolo.
 * «Poi vai a (per le scene fuori sequenza)» → «Poi vai a» + «per le scene fuori sequenza».
 * Le unità di misura restano nel nome: «Durata (s)», «Sfocatura (px)».
 */
export function splitLabel(title: string): { label: string; hint?: string } {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  // unità o precisazione corta tra parentesi: resta nel nome
  const paren = /^(.*?)\s*\(([^()]{9,})\)\s*(.*)$/.exec(title);
  // «Nome: spiegazione lunga» → la spiegazione va sotto; «Gran premio: posizione» resta com'è
  const colon = (t: string) => /^(.{3,}?(?:\([^()]{1,8}\))?):\s+(.{36,})$/.exec(t);
  if (paren && paren[1].length >= 3) {
    const [, head, inside, tail] = paren; const c = colon(head.trim());
    return { label: c ? c[1].trim() : head.trim(), hint: cap([c?.[2], inside, tail.replace(/^[:.·]\s*/, '')].filter(Boolean).join('. ')) };
  }
  const c = colon(title);
  return c ? { label: c[1].trim(), hint: cap(c[2]) } : { label: title };
}
