// Cattura le schermate del gioco come HTML statico autonomo (per html_to_figma).
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const OUT = '.studio/figma/';
const nodes = readdirSync('content/nodes').map((f) => JSON.parse(readFileSync('content/nodes/' + f, 'utf8')));
const want = process.argv[2] ? process.argv[2].split(',') : nodes.filter((n) => n.type !== 'cutscene').map((n) => n.id);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const cache = new Map();
const snap = async () => {
  const canv = await p.$$('#root canvas');
  const shots = [];
  for (const c of canv) { try { shots.push('data:image/jpeg;base64,' + (await c.screenshot({ type: 'jpeg', quality: 82 })).toString('base64')); } catch { shots.push(''); } }
  return p.evaluate((shots) => {
    const root = document.getElementById('root').cloneNode(true);
    const live = [...document.querySelectorAll('#root canvas')], cl = [...root.querySelectorAll('canvas')];
    cl.forEach((c, i) => { const im = document.createElement('img'); im.src = shots[i]; im.setAttribute('style', (c.getAttribute('style') || '') + `;width:${live[i].offsetWidth}px;height:${live[i].offsetHeight}px;display:block`); im.className = c.className; c.replaceWith(im); });
    const urls = new Set();
    root.querySelectorAll('img').forEach((i) => { const u = i.getAttribute('src'); if (u && !u.startsWith('data:')) { urls.add(u); } });
    root.querySelectorAll('[style]').forEach((e) => { for (const m of e.getAttribute('style').matchAll(/url\((["']?)([^)"']+)\1\)/g)) if (!m[2].startsWith('data:')) urls.add(m[2]); });
    for (const e of [...root.querySelectorAll('audio,video,script')]) e.parentNode.removeChild(e);
    let css = '';
    for (const s of document.styleSheets) { try { for (const r of s.cssRules) css += r.cssText + '\n'; } catch {} }
    const cssUrls = new Set(); for (const m of css.matchAll(/url\((["']?)([^)"']+)\1\)/g)) if (!m[2].startsWith('data:')) cssUrls.add(m[2]);
    return { html: root.innerHTML, css, urls: [...urls], cssUrls: [...cssUrls], rootStyle: document.documentElement.getAttribute('style') || '', base: location.href };
  }, shots);
};
const dataOf = async (u) => { if (!cache.has(u)) cache.set(u, await p.evaluate(async (u) => { try { const r = await fetch(u); if (!r.ok) return null; const bl = await r.blob(); return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(bl); }); } catch { return null; } }, u)); return cache.get(u); };
const esc = (s) => s.replace(/&/g, '&amp;');
const shotsOut = []; let css = '';
const take = async (id, label) => {
  const s = await snap(); let html = s.html;
  for (const u of s.urls) { const d = await dataOf(new URL(u, s.base).href); if (d) for (const r of new Set([u, esc(u)])) html = html.split(r).join(d); }
  if (!css) { css = s.css; for (const u of s.cssUrls) { const d = await dataOf(new URL(u, s.base).href); if (d) css = css.split(u).join(d); } }
  shotsOut.push({ id, label, html, rootStyle: s.rootStyle });
  await p.screenshot({ path: `${OUT}ref-${id}-${label}.jpg`, type: 'jpeg', quality: 60 });
  console.log(id, label, Math.round(html.length / 1024) + 'KB');
};
for (const id of want) {
  await p.goto(id === '@titolo' ? 'http://localhost:5199/' : `http://localhost:5199/?mode=play&from=${id}`); await p.waitForTimeout(3200);
  await take(id, '1');
  const before = await p.evaluate(() => document.getElementById('root').innerText);
  const btn = await p.$('.stage button:not([disabled]), .panel button:not([disabled])');
  if (btn) { await btn.click({ timeout: 1500 }).catch(() => {}); } else await p.keyboard.press('Enter');
  await p.waitForTimeout(2200);
  const after = await p.evaluate(() => document.getElementById('root').innerText);
  if (after !== before && after.trim()) await take(id, '2');
}
writeFileSync(OUT + 'shots.json', JSON.stringify({ css, shots: shotsOut }));
await b.close();
