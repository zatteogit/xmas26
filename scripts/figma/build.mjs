// Compone i documenti HTML autonomi (uno ogni N schermate) da shots.json.
import { readFileSync, writeFileSync } from 'node:fs';
const OUT = '.studio/figma/';
const { css, shots } = JSON.parse(readFileSync(OUT + (process.argv[2] ?? 'shots.json'), 'utf8'));
const per = Number(process.argv[3] ?? 10), prefix = process.argv[4] ?? 'doc';
const fixed = css.replace(/html,\s*body,\s*#root\s*\{[^}]*\}/, '');
const files = [];
for (let i = 0; i < shots.length; i += per) {
  const part = shots.slice(i, i + per);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${fixed}
html, body { margin: 0; background: #111; height: auto; overflow: visible; }
.shot { position: relative; width: 1920px; height: 1080px; overflow: hidden; margin: 0 0 80px; }

.mission-banner { display: none !important; }
.shot *, .shot *::before, .shot *::after { animation: none !important; transition: none !important; }
</style></head><body>${part.map((s) => `<div class="shot" data-name="${s.id} · ${s.label}" style="${s.rootStyle.replace(/"/g, '&quot;')}">${s.html}</div>`).join('\n')}</body></html>`;
  const f = `${OUT}${prefix}-${String(i / per + 1).padStart(2, '0')}.html`; writeFileSync(f, html); files.push(f);
  console.log(f, (html.length / 1048576).toFixed(1) + 'MB', part.length);
}
