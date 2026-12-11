/**
 * Figma → gioco dalla pagina /invia, come la apre il plugin: il pacchetto arriva nell'indirizzo (dopo #), compresso.
 * Worker vero (wrangler dev), GitHub finto con i contenuti del repository.
 */
import { deflateRawSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { codeOf } from '../../worker/figma';

const HUB = 'http://127.0.0.1:8799';
const pack = (p: unknown) => deflateRawSync(Buffer.from(JSON.stringify(p))).toString('base64url');

test('la pagina di invio scrive nel gioco, una volta sola, e rifiuta ciò che non va', async ({ page, request }) => {
  const id = 'provafigma000001', dump = { scenes: [{ layout: 'viale-europa', element: 'luigi', set: { opacity: 0.9 } }] };
  await page.goto(`/invia#z=${pack({ id, dump })}`);
  await expect(page.locator('#state')).toContainText('✓ Fatto: 1 file aggiornato');
  await expect(page.locator('#code')).toHaveText(codeOf(id));
  await expect(page.locator('#list')).toContainText('layouts/viale-europa.json');
  expect(page.url()).not.toContain('#'); // il pacchetto non resta nell'indirizzo
  let hub = await (await request.get(`${HUB}/__state`)).json();
  expect(hub.log[0]).toContain(`Figma-Package: ${id}`);
  expect(JSON.parse(hub.files['content/layouts/viale-europa.json']).elements.find((e: any) => e.id === 'luigi').opacity).toBe(0.9);
  expect(await (await request.get(`/api/figma/esito?id=${id}`)).json()).toMatchObject({ applied: true });

  // di nuovo lo stesso pacchetto: nessun secondo commit
  const commits = hub.log.length;
  await page.goto('/'); await page.goto(`/invia#z=${pack({ id, dump })}`);
  await expect(page.locator('#state')).toContainText('era già nel gioco');
  hub = await (await request.get(`${HUB}/__state`)).json();
  expect(hub.log).toHaveLength(commits);

  // senza pacchetto si incolla; uno inaccettabile non scrive nulla
  await page.goto('/'); await page.goto('/invia');
  await expect(page.locator('#paste')).toBeVisible();
  await page.locator('#box').fill(JSON.stringify({ id: 'provafigma000002', dump: { scenes: [{ layout: 'viale-europa', element: 'nessuno', set: { x: 1 } }] } }));
  await page.locator('#go').click();
  await expect(page.locator('#state')).toContainText('Niente è stato scritto');
  await expect(page.locator('#list li')).toHaveCount(1);
  hub = await (await request.get(`${HUB}/__state`)).json();
  expect(hub.log).toHaveLength(commits);
});
