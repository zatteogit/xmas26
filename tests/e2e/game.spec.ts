import { expect, test, type Page } from '@playwright/test';

/** Raccoglie errori di console e richieste verso l'esterno: in entrambi i casi il test fallisce. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith('http://localhost') && !u.startsWith('blob:') && !u.startsWith('data:')) problems.push(`richiesta esterna: ${u}`); });
  return problems;
}
const node = (page: Page) => page.evaluate(() => (window as any).__runner.state.game.currentNode as string);
const game = (page: Page) => page.evaluate(() => (window as any).__runner.state.game);

test('Autoplay arriva al finale da solo, entro il budget', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=autoplay');
  await expect.poll(() => node(page), { timeout: 200_000, intervals: [1000] }).toBe('finale');
  const g = await game(page);
  expect(g.completedMissions).toContain('copy');
  expect(g.credits).toBeGreaterThan(0);
  expect(g.elapsedSec).toBeLessThan(600);
  expect(problems).toEqual([]);
});

test('Show: percorso interattivo, errore non bloccante, acquisto e regia', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.getByTestId('start-show').click();
  expect(await node(page)).toBe('prologo');

  // Regia: pausa ferma il tempo, salta passa oltre, ricomincia ripristina.
  await page.keyboard.press('h');
  await page.getByTestId('dir-pause').click();
  const t0 = (await game(page)).elapsedSec; await page.waitForTimeout(1200);
  expect((await game(page)).elapsedSec).toBe(t0);
  await page.getByTestId('dir-pause').click();
  await page.getByTestId('dir-skip').click();
  expect(await node(page)).toBe('copy-guida');

  // Guida: con l'autopilot l'arrivo è garantito; acceleriamo.
  await expect(page.getByTestId('drive')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => node(page), { timeout: 40_000 }).toBe('copy-dialogo');
  await page.keyboard.up('ArrowUp');
  const afterDrive = (await game(page)).credits;
  expect(afterDrive).toBeGreaterThan(20);

  for (let i = 0; i < 4; i++) await page.getByTestId('dialogue-next').click();
  expect(await node(page)).toBe('copy-quiz');

  // Risposta sbagliata: feedback comico, si prosegue senza premio.
  await page.getByTestId('quiz-a').click();
  await page.getByTestId('quiz-continue').click();
  expect(await node(page)).toBe('copy-shop');
  expect((await game(page)).credits).toBe(afterDrive);

  await page.getByTestId('buy-caffe').click();
  expect((await game(page)).inventory.caffe).toBe(1);
  expect((await game(page)).credits).toBe(afterDrive - 10);
  // Ricomincia scena: l'acquisto viene annullato.
  await page.getByTestId('dir-restart').click();
  expect((await game(page)).inventory.caffe).toBeUndefined();
  expect((await game(page)).credits).toBe(afterDrive);
  await page.getByTestId('buy-caffe').click();
  await page.getByTestId('shop-exit').click();

  await page.getByTestId('reward-continue').click();
  expect((await game(page)).completedMissions).toEqual(['copy']);

  // Checkpoint: si torna al dialogo con lo stato di allora.
  await page.getByTestId('dir-checkpoint').selectOption({ index: 2 });
  expect(await node(page)).toBe('copy-dialogo');
  expect((await game(page)).completedMissions).toEqual([]);
  expect(problems).toEqual([]);
});
