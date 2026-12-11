// Impacchetta un JSON in un SVG da caricare in Figma (upload_assets): è il modo per dare dati grandi a uno script
// use_figma senza incollarli nel codice. In Figma diventa un frame «<nome>» con livelli di testo «data-N».
//   node scripts/figma/data-svg.mjs .studio/figma/motion.json .studio/figma/motion-data.svg
// Lo script che li usa li rilegge così:  JSON.parse(decodeURIComponent(<testi data-N in ordine, uniti>))
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out] = process.argv.slice(2);
const enc = encodeURIComponent(JSON.stringify(JSON.parse(readFileSync(src, 'utf8')))), SIZE = 6000, parts = [];
for (let i = 0; i < enc.length; i += SIZE) parts.push(enc.slice(i, i + SIZE));
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${parts.length * 4 + 8}">${parts.map((p, i) => `<text id="data-${i}" x="0" y="${i * 4 + 4}" font-family="Inter" font-size="2">${p}</text>`).join('')}</svg>`);
console.log(out, parts.length, 'parti,', enc.length, 'caratteri');
