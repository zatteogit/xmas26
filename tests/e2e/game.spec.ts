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

test('Autoplay percorre tutto il gioco da solo (tempo accelerato ×6)', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=autoplay&speed=6');
  await expect.poll(() => node(page), { timeout: 200_000, intervals: [1000] }).toBe('finale');
  const g = await game(page);
  expect(g.completedMissions).toEqual(['copy', 'design', 'social', 'analytics']);
  expect(Object.keys(g.choices)).toContain('tributo');
  expect(g.elapsedSec).toBeGreaterThan(450); // il tributo non è stato saltato
  expect(g.elapsedSec).toBeLessThan(600);
  expect(problems).toEqual([]);
});

test('Show: missione Copy a mano, errore non bloccante, acquisto e regia', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.getByTestId('start-show').click();
  expect(await node(page)).toBe('prologo');

  // Regia: pausa ferma il tempo, salta passa oltre.
  await page.keyboard.press('h');
  await page.getByTestId('dir-pause').click();
  const t0 = (await game(page)).elapsedSec; await page.waitForTimeout(1200);
  expect((await game(page)).elapsedSec).toBe(t0);
  await page.getByTestId('dir-pause').click();
  await page.getByTestId('dir-skip').click();
  expect(await node(page)).toBe('copy-guida');
  await expect(page.getByTestId('mission-banner')).toContainText('GG Copy');

  // Guida: l'arrivo è garantito; acceleriamo.
  await expect(page.getByTestId('drive')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => node(page), { timeout: 40_000 }).toBe('copy-dialogo');
  await page.keyboard.up('ArrowUp');
  const afterDrive = (await game(page)).credits;
  expect(afterDrive).toBeGreaterThan(20);

  // Dialogo: il primo clic completa la battuta che si sta scrivendo, il secondo avanza.
  for (let i = 0; i < 12 && (await node(page)) === 'copy-dialogo'; i++) await page.getByTestId('dialogue-next').click();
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

test('Puzzle, scelta e tributo giocati a mano', async ({ page }) => {
  const problems = watch(page);
  // Ordinamento: scambi fino all'ordine giusto.
  await page.goto('/?mode=play&from=design-puzzle');
  const want = ['capire', 'schizzo', 'prototipo', 'prova', 'rifinitura'];
  for (let i = 0; i < want.length; i++) {
    const ids = await page.locator('[data-testid^=puzzle-item-]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('puzzle-item-', '')));
    if (ids[i] !== want[i]) { await page.getByTestId(`puzzle-item-${ids[i]}`).click(); await page.getByTestId(`puzzle-item-${want[i]}`).click(); }
  }
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('Prima capire');
  const before = (await game(page)).credits;
  await page.getByTestId('puzzle-continue').click();
  expect((await game(page)).credits).toBe(before + 30);
  expect(await node(page)).toBe('design-shop');

  // Selezione sbagliata: nessun premio, ma si va avanti.
  await page.goto('/?mode=play&from=social-puzzle');
  await page.getByTestId('puzzle-item-b').click();
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('comunicato');
  await page.getByTestId('puzzle-continue').click();
  expect((await game(page)).credits).toBe(20);
  expect(await node(page)).toBe('social-premio');

  // Associazione.
  await page.goto('/?mode=play&from=analytics-puzzle');
  for (const id of ['visite', 'tempo', 'rimbalzo', 'conversione']) { await page.getByTestId(`puzzle-item-${id}`).click(); await page.getByTestId(`puzzle-right-${id}`).click(); }
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('I numeri tornano');

  // Scelta: l'opzione è l'outcome registrato.
  await page.goto('/?mode=play&from=social-scelta');
  await page.getByTestId('choice-gif').click();
  await expect(page.getByTestId('choice-reply')).toContainText('cuori');
  await page.getByTestId('choice-continue').click();
  expect((await game(page)).choices['social-scelta']).toBe('gif');

  // Tributo: la regia non può saltarlo; si può solo scorrere fino in fondo.
  await page.goto('/?mode=show&from=tributo');
  await page.keyboard.press('h');
  await expect(page.getByTestId('dir-skip')).toBeDisabled();
  await page.keyboard.press('n');
  expect(await node(page)).toBe('tributo');
  for (let i = 0; i < 10; i++) await page.getByTestId('gallery-next').click();
  await expect(page.getByTestId('gallery-avatar-10')).toBeVisible();
  await page.getByTestId('gallery-next').click(); await page.getByTestId('gallery-next').click();
  await expect.poll(() => node(page)).toBe('finale');
  expect(problems).toEqual([]);
});
