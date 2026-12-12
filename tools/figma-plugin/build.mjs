// Dal sorgente del plugin (code.ts) ricava, in .studio/figma/, gli stessi strumenti per un agente (use_figma):
//   scan.figma.js      legge le modifiche: torna conteggio, registro e pacchetto
//   aligned.figma.js   da lanciare dopo il rientro: Figma riparte da ciò che è stato riportato, pacchetto svuotato, stato aggiornato
//   plugin.code.ts     code.ts senza le righe di solo commento: è quello da pubblicare (update_generative_plugin
//                      accetta richieste fino a 100 KiB, code.ts coi commenti non ci sta). ui.html si pubblica com'è.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { transform } from 'esbuild';
const dir = new URL('.', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8'), OUT = '.studio/figma/';
mkdirSync(OUT, { recursive: true });
const core = (await transform(read('code.ts').split('// —— Pannello ——')[0], { loader: 'ts' })).code;
writeFileSync(OUT + 'scan.figma.js', core + "\nconst R = await scan({ content: true, scenes: true, motions: true });\nreturn { count: countOf(R.dump), log: R.log, dump: R.dump };\n");
// Dopo il rientro fatto da un agente: riallinea Figma a ciò che c'era nel pacchetto, poi lo svuota.
writeFileSync(OUT + 'aligned.figma.js', core + "\nconst P = await readPackage();\nif (P) await realign(P.dump); else { const G = await gamePages(), M = hidden(G, MOTION_BASE); await hiddenText(M ? M.page : G[0], MOTION_BASE, JSON.stringify(await readMotions())); await hiddenText(await pageNamed('Inizia qui'), PACKAGE, ''); }\nawait setStatus('✓ Allineato col gioco · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC');\nreturn { realigned: P ? countOf(P.dump) : 0 };\n");
// Stesso codice, solo senza le righe che sono interamente commento: esbuild deve dare lo stesso risultato.
const src = read('code.ts'), slim = src.split('\n').filter((l) => !/^\s*\/\/(?!\s*@ts)/.test(l)).join('\n');
const same = async (t) => (await transform(t, { loader: 'ts', minify: true })).code;
if ((await same(src)) !== (await same(slim))) throw new Error('plugin.code.ts non equivale a code.ts');
writeFileSync(OUT + 'plugin.code.ts', slim);
const kb = Buffer.byteLength(JSON.stringify(slim)) / 1024;
if (kb > 95) throw new Error(`plugin.code.ts pesa ${kb.toFixed(1)} KiB in JSON: oltre i 95 KiB non entra in update_generative_plugin`);
console.log('scan.figma.js, aligned.figma.js, plugin.code.ts (' + kb.toFixed(1) + ' KiB in JSON) →', OUT);
