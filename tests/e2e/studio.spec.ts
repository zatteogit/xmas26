/**
 * Test di accettazione del designer (docs/game-authoring.md): tutto dallo Studio, nessun file toccato a mano.
 * Il test scrive davvero in content/: prima fa una copia, alla fine la ripristina.
 */
import { expect, test } from '@playwright/test';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CONTENT = path.resolve(import.meta.dirname, '../../content');
const json = (f: string) => JSON.parse(readFileSync(path.join(CONTENT, f), 'utf8'));
let backup = '';
test.beforeAll(() => { backup = mkdtempSync(path.join(tmpdir(), 'xmas26-content-')); cpSync(CONTENT, backup, { recursive: true }); });
test.afterAll(() => { rmSync(CONTENT, { recursive: true, force: true }); cpSync(backup, CONTENT, { recursive: true }); rmSync(backup, { recursive: true, force: true }); });

test('un designer modifica grafica, timeline e contenuti senza codice', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => localStorage.removeItem('xmas26.studio.draft'));
  await page.goto('/studio.html');
  await expect(page.getByTestId('scene-prologo')).toBeVisible();
  await page.screenshot({ path: 'test-results/studio-prima.png' });
  const field = (scope: string, name: string, tag = 'input') => page.locator(`[data-testid=${scope}] [data-field=${name}] ${tag}`).first();

  // 1. Sostituire un personaggio: stesso elemento, stesso ID, altro asset.
  await page.getByTestId('scene-prologo').click();
  await page.getByTestId('layer-paolo').click();
  await page.getByTestId('tab-asset').click();
  await page.getByTestId('asset-char.gianni.pose.saluto').click();
  await expect(page.locator('[data-el=paolo]')).toHaveAttribute('src', /char\/gianni\/pose\/saluto/);

  // 2. Spostarlo e ridimensionarlo direttamente sul canvas.
  const x0 = Number(await field('inspector-element', 'x').inputValue());
  const h0 = Number(await field('inspector-element', 'height').inputValue());
  const box = (await page.locator('[data-el=paolo]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
  const x1 = Number(await field('inspector-element', 'x').inputValue());
  expect(x1).toBeLessThan(x0);
  const handle = (await page.locator('.handle.nw').boundingBox())!;
  await page.mouse.move(handle.x + 4, handle.y + 4); await page.mouse.down();
  await page.mouse.move(handle.x + 4, handle.y + 90, { steps: 5 }); await page.mouse.up();
  const h1 = Number(await field('inspector-element', 'height').inputValue());
  expect(h1).toBeLessThan(h0);

  // 3. Cambiare un colore globale.
  await page.getByTestId('tab-tema').click();
  await page.getByTestId('inspector-search').fill('accent'); // il tema si apre come indice: la ricerca porta al colore
  const accent = page.locator('.record-row').filter({ has: page.locator('input.key[value="accent"]') }).locator('.color-field input').nth(1);
  await accent.fill('#00c2a8');
  await expect(page.locator('.pane-center .canvas')).toHaveCSS('--c-accent', '#00c2a8');

  // 4. Cambiare una battuta e la relativa posa: si vede subito nell'anteprima del modulo.
  await page.getByTestId('tab-scene').click();
  await page.getByTestId('scene-copy-dialogo').click();
  await field('content-form', 'text', 'textarea').fill('Battuta modificata dallo Studio.');
  await field('content-form', 'pose', 'select').selectOption('saluto');
  await expect(page.getByTestId('module-ghost').getByTestId('dialogue-line')).toHaveText('Battuta modificata dallo Studio.');

  // 5. Riordinare due scene, e poi una tappa intera: il blocco «Gang Analisi» passa dopo «Gang Copy» con tutte le sue scene.
  await page.getByTestId('scene-down-copy-dialogo').click();
  await page.getByTestId('block-down-analytics').click();
  // 6. Accorciare un clip trascinandone il bordo.
  await page.getByTestId('scene-prologo').click();
  const end = (await page.getByTestId('clip-sub-1-end').boundingBox())!;
  await page.mouse.move(end.x + 3, end.y + 8); await page.mouse.down();
  await page.mouse.move(end.x - 87, end.y + 8, { steps: 5 }); await page.mouse.up();
  // 7. Modificare una domanda, un prezzo, il post della bomboletta e una scritta dell'interfaccia.
  await page.getByTestId('scene-analytics-sfida').click();
  await page.locator('[data-testid=content-form] [data-field=text] :is(input, textarea)').first().fill('Domanda riscritta?');
  await page.getByTestId('scene-copy-garage').click();
  await field('content-form', 'price').fill('7');
  await page.getByTestId('scene-social-spray').click();
  await page.locator('[data-testid=content-form] [data-field=text] :is(input, textarea)').first().fill('Buone [fesste|feste] dallo Studio!');
  await page.getByTestId('tab-gioco').click();
  await page.getByTestId('inspector-search').fill('Gioca'); // si cerca il testo che si vuole cambiare
  await page.locator('[data-testid=inspector-game] [data-field=play] input[value="Gioca"]').first().fill('Si parte');
  await page.getByTestId('tab-scene').click();

  // 8. Salvare: prima il riepilogo delle modifiche, poi la scrittura su disco.
  await expect(page.getByTestId('issues')).not.toContainText('errori');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('save-dialog')).toContainText('content/dialogues/copy-incontro.json');
  await page.getByTestId('save-confirm').click();
  await expect(page.getByTestId('save')).toHaveText('Salvato');
  expect(json('layouts/cascatelle.json').elements.find((e: any) => e.id === 'paolo')).toMatchObject({ assetId: 'char.gianni.pose.saluto', x: x1, height: h1 });
  expect(json('themes/default.json').colors.accent).toBe('#00c2a8');
  expect(json('dialogues/copy-incontro.json').lines[0]).toMatchObject({ text: 'Battuta modificata dallo Studio.', pose: 'saluto' });
  const saved = json('game.json'), seq = saved.sequence; expect(seq.indexOf('copy-gp')).toBeLessThan(seq.indexOf('copy-dialogo'));
  expect(seq.indexOf('copy-chiusura')).toBeLessThan(seq.indexOf('analytics-guida')); // la tappa si è spostata intera
  expect(saved.missions.map((m: any) => m.id).slice(0, 2)).toEqual(['copy', 'analytics']);
  expect(saved.ui.title.play).toBe('Si parte');
  expect(json('timelines/prologo.json').tracks.flatMap((t: any) => t.clips).find((c: any) => c.id === 'sub-1').durationMs).toBeLessThan(4200);
  expect(json('trials/bilancio.json').questions[0].text).toBe('Domanda riscritta?');
  expect(json('shops/garage.json').entries[0].price).toBe(7);
  expect(json('trials/spray-metro.json').spray.posts[0].text).toBe('Buone [fesste|feste] dallo Studio!');

  // 9. Riaprire: le modifiche ci sono.
  await page.reload();
  await page.getByTestId('scene-copy-garage').click();
  await expect(field('content-form', 'price')).toHaveValue('7');

  // 10. Annullare una modifica (e ripeterla).
  await field('content-form', 'price').fill('99');
  await expect(page.getByTestId('save')).toHaveText('Salva (1)');
  await page.getByTestId('undo').click();
  await expect(field('content-form', 'price')).toHaveValue('7');
  await expect(page.getByTestId('save')).toHaveText('Salvato');
  await page.getByTestId('redo').click();
  await expect(field('content-form', 'price')).toHaveValue('99');
  await page.getByTestId('undo').click();

  // 11. Giocare la versione aggiornata: nello Studio e nel gioco vero.
  await page.getByTestId('scene-copy-dialogo').click();
  await page.getByTestId('preview').click();
  await expect(page.locator('.pane-center').getByTestId('dialogue-line')).toHaveText('Battuta modificata dallo Studio.');
  await page.screenshot({ path: 'test-results/studio-dopo.png' });
  // Il server di sviluppo rilegge i file appena salvati: se serve si riapre la pagina.
  await expect(async () => { await page.goto('/?mode=play&from=copy-garage'); await expect(page.getByTestId('buy-carburatore')).toContainText('7 crediti', { timeout: 3000 }); }).toPass({ timeout: 30_000 });
  // Anche le scritte dell'interfaccia e i contenuti delle prove arrivano dal JSON appena salvato.
  await page.goto('/'); await expect(page.getByTestId('start-play')).toContainText('Si parte');
  await page.goto('/?mode=play&from=social-spray'); await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-spray')).toContainText('fesste');
  expect(problems).toEqual([]);
});

test('trova e sostituisci, bozza automatica e validazione in linea', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => { if (!sessionStorage.getItem('once')) { localStorage.removeItem('xmas26.studio.draft'); sessionStorage.setItem('once', '1'); } });
  await page.goto('/studio.html');
  await page.getByTestId('tab-contenuti').click();
  await page.getByTestId('find').fill('GG Copy'); await page.getByTestId('replace').fill('GG Testi');
  await page.getByTestId('replace-all').click();
  await expect(page.getByTestId('status')).toContainText('occorrenze sostituite');
  // Chiudendo senza salvare resta una bozza, che si può ripristinare.
  await page.reload();
  await page.getByTestId('draft-restore').click();
  await page.getByTestId('tab-contenuti').click();
  await page.getByTestId('content-collection').selectOption('characters');
  await expect(page.getByTestId('doc-characters-gg-copy')).toContainText('GG Testi');
  // Un riferimento rotto compare come errore e blocca il salvataggio.
  await page.getByTestId('tab-scene').click();
  await page.getByTestId('scene-analytics-sfida').click();
  await page.locator('[data-testid=content-form] [data-field=correct] input').nth(2).uncheck();
  await expect(page.getByTestId('issues')).toContainText('errori');
  await expect(page.getByTestId('save')).toBeDisabled();
});

test('importa un asset dal computer e dalla galleria senza toccare file a mano', async ({ page }) => {
  const ROOT = path.resolve(CONTENT, '..'); const made = ['assets/sorgenti-gioco/inbox/prop.prova-file.png', 'assets/sorgenti-gioco/inbox/prop.prova-galleria.png', 'assets/game/prop/prova-file.webp', 'assets/game/prop/prova-galleria.webp'];
  try {
    await page.addInitScript(() => localStorage.removeItem('xmas26.studio.draft'));
    await page.goto('/studio.html');
    await page.getByTestId('tab-asset').click(); await page.getByTestId('import-toggle').click();
    // Dal computer: un PNG vero.
    const png = readFileSync(path.join(ROOT, 'assets/figma-attuale/ok/Riccardo/avatar/avatar.png'));
    await page.getByTestId('import-id').fill('prop.prova-file');
    await page.getByTestId('import-input').setInputFiles({ name: 'prova.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByTestId('asset-prop.prova-file')).toBeVisible({ timeout: 30_000 });
    expect(json('assets.manifest.json').assets['prop.prova-file'].source.origin).toBe('assets/sorgenti-gioco/inbox/prop.prova-file.png');
    // Dalla galleria: una grafica già nel repository.
    await page.getByTestId('import-tab-gallery').click(); await page.getByTestId('import-gallery-q').fill('.png');
    await page.locator('[data-testid=import-box] .asset').first().click();
    await page.getByTestId('import-id').fill('prop.prova-galleria'); await page.getByTestId('import-gallery-go').click();
    await expect(page.getByTestId('asset-prop.prova-galleria')).toBeVisible({ timeout: 30_000 });
    // Un file illeggibile viene rifiutato e non resta nell'inbox.
    await page.getByTestId('import-tab-file').click(); await page.getByTestId('import-id').fill('prop.prova-rotto');
    await page.getByTestId('import-input').setInputFiles({ name: 'rotto.png', mimeType: 'image/png', buffer: Buffer.from('non sono un png') });
    await expect(page.getByTestId('import-error')).toContainText('non è stato importato', { timeout: 30_000 });
    // Un ID sbagliato viene rifiutato con una spiegazione, senza scrivere nulla.
    await page.getByTestId('import-tab-url').click(); await page.getByTestId('import-id').fill('senzapunto'); await page.getByTestId('import-url-field').fill('https://example.invalid/a.png');
    await page.getByTestId('import-url-go').click(); await expect(page.getByTestId('import-error')).toContainText('ID non valido');
  } finally { for (const f of made) rmSync(path.join(ROOT, f), { force: true }); }
});

test('le prove stanno tutte in una scheda: si filtrano per argomento, si modificano e si provano subito', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => localStorage.removeItem('xmas26.studio.draft'));
  await page.goto('/studio.html');
  await page.getByTestId('tab-prove').click();
  for (const id of ['trials-fisica', 'trials-bilancio', 'trials-lavoro', 'trials-sfida-daniele', 'trials-spray-metro', 'trials-gran-premio-lundquist', 'quizzes-copy-prova', 'puzzles-design-prova']) await expect(page.getByTestId(`doc-${id}`)).toBeVisible();
  await page.getByTestId('topic-bilancio').click();
  await expect(page.getByTestId('doc-trials-bilancio')).toBeVisible(); await expect(page.getByTestId('doc-trials-fisica')).toHaveCount(0);
  await page.getByTestId('doc-trials-bilancio').click();
  await expect(page.locator('.pane-right')).toContainText('Utile netto del 2025');
  await page.getByTestId('try-bilancio').click();
  await expect(page.getByTestId('trial-intro')).toContainText('I conti in ordine');
  await expect(page.getByTestId('trial-roster')).toBeVisible(); // lo sfidante si sceglie anche nella prova fatta dallo Studio
  expect(problems).toEqual([]);
});

test('i posti del dialogo si spostano sul canvas dello Studio e in gioco non si vedono i segnaposto', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => localStorage.removeItem('xmas26.studio.draft'));
  await page.goto('/studio.html');
  await page.getByTestId('scene-design-dialogo').click();
  const mark = page.locator('[data-el=posto-sinistra]');
  await expect(mark).toHaveAttribute('data-role', 'dialogo-sinistra');
  await page.getByTestId('layer-posto-sinistra').click();
  const x = page.locator('[data-testid=inspector-element] [data-field=x] input').first();
  const x0 = Number(await x.inputValue());
  const box = (await mark.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
  expect(Number(await x.inputValue())).toBeGreaterThan(x0);
  expect(problems).toEqual([]);

  // In gioco: nessun segnaposto, e chi parla ha i piedi dove dice il layout salvato (838 px su 1080).
  await page.goto('/?mode=play&from=design-dialogo');
  await expect(page.getByTestId('actor-left')).toBeAttached();
  await expect(page.locator('[data-role]')).toHaveCount(0);
  await page.waitForTimeout(1200);
  const feet = await page.evaluate(() => { const c = document.querySelector('.canvas')!.getBoundingClientRect(), a = document.querySelector('[data-testid=actor-left]')!.getBoundingClientRect(); return ((a.bottom - c.top) / c.height) * 1080; });
  expect(Math.abs(feet - 838)).toBeLessThan(6);
});
