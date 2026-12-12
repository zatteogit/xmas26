// Dal sorgente del plugin (code.ts) ricava, in .studio/figma/, gli stessi strumenti per un agente (use_figma):
//   scan.figma.js      legge le modifiche: torna conteggio, registro e pacchetto
//   aligned.figma.js   da lanciare dopo il rientro: Figma riparte da ciò che è stato riportato, pacchetto svuotato, stato aggiornato
// Il plugin si pubblica con code.ts e ui.html così come sono (update_generative_plugin).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { transform } from 'esbuild';
const dir = new URL('.', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8'), OUT = '.studio/figma/';
mkdirSync(OUT, { recursive: true });
const core = (await transform(read('code.ts').split('// —— Pannello ——')[0], { loader: 'ts' })).code;
writeFileSync(OUT + 'scan.figma.js', core + "\nconst R = await scan({ content: true, scenes: true, motions: true });\nreturn { count: countOf(R.dump), log: R.log, dump: R.dump };\n");
// Dopo il rientro fatto da un agente: riallinea Figma a ciò che c'era nel pacchetto, poi lo svuota.
writeFileSync(OUT + 'aligned.figma.js', core + "\nconst P = await readPackage();\nif (P) await realign(P.dump); else { const G = await gamePages(), M = hidden(G, MOTION_BASE); await hiddenText(M ? M.page : G[0], MOTION_BASE, JSON.stringify(await readMotions())); await hiddenText(await pageNamed('Inizia qui'), PACKAGE, ''); }\nawait setStatus('✓ Allineato col gioco · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC');\nreturn { realigned: P ? countOf(P.dump) : 0 };\n");
console.log('scan.figma.js, aligned.figma.js →', OUT);
