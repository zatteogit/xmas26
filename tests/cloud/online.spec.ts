/**
 * Copia online: lo Studio salva e carica come commit su GitHub, il gioco legge i contenuti del ramo.
 * Il Worker è quello vero (wrangler dev); GitHub è finto e parte dai contenuti del repository.
 */
import { expect, test } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const HUB = 'http://127.0.0.1:8799';

test('Studio online → commit su GitHub → gioco online', async ({ context, request }) => {
  const problems: string[] = [];
  const open = async (path: string) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
    await page.goto(path); return page;
  };
  const anna = await open('/studio/');
  await expect(anna.getByTestId('scene-prologo')).toBeVisible();
  await expect(anna.getByTestId('where')).toHaveText('● GitHub');
  const subtitle = (p: typeof anna) => p.locator('[data-testid=inspector-game] [data-field=subtitle] input').first();

  // Salvare = un commit sul ramo, con il file giusto.
  await anna.getByTestId('tab-gioco').click(); await subtitle(anna).fill('Salvato da Cloudflare');
  await anna.getByTestId('save').click(); await anna.getByTestId('save-confirm').click();
  await expect(anna.getByTestId('status')).toContainText('Salvato su GitHub');
  let hub = await (await request.get(`${HUB}/__state`)).json();
  expect(hub.log[0]).toBe('Studio: game.json');
  expect(JSON.parse(hub.files['content/game.json']).subtitle).toBe('Salvato da Cloudflare');

  // Caricare un'immagine = un commit con sorgente, copia per il gioco e manifesto; l'anteprima si vede subito.
  await anna.getByTestId('tab-asset').click(); await anna.getByTestId('import-toggle').click();
  await anna.getByTestId('import-id').fill('prop.prova-online');
  await anna.getByTestId('import-input').setInputFiles({ name: 'prova.png', mimeType: 'image/png', buffer: PNG });
  const thumb = anna.getByTestId('asset-prop.prova-online'); await expect(thumb).toBeVisible();
  const src = new URL((await thumb.locator('img').getAttribute('src'))!, anna.url()).href;
  const img = await anna.request.get(src); expect(img.status()).toBe(200); expect(img.headers()['content-type']).toBe('image/png');
  hub = await (await request.get(`${HUB}/__state`)).json();
  expect(hub.log[0]).toBe('Studio: asset prop.prova-online');
  expect(hub.files['assets/sorgenti-gioco/inbox/prop.prova-online.png']).toBeTruthy();
  expect(JSON.parse(hub.files['content/assets.manifest.json']).assets['prop.prova-online'].path).toBe('caricati/prop.prova-online.png');

  // Un agente fa un commit direttamente sul repository: lo Studio aperto se ne accorge.
  const game = JSON.parse(hub.files['content/game.json']);
  await request.post(`${HUB}/__push`, { data: { path: 'content/game.json', text: JSON.stringify({ ...game, subtitle: 'Cambiato da un agente' }), message: 'agente' } });
  await anna.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(anna.getByTestId('status')).toContainText('qualcun altro ha salvato');
  await anna.getByTestId('tab-gioco').click(); await expect(subtitle(anna)).toHaveValue('Cambiato da un agente');

  // Il gioco online usa i contenuti del ramo, non quelli della build.
  const play = await open('/');
  await expect(play.getByText('Cambiato da un agente')).toBeVisible();
  expect(problems).toEqual([]);
});
