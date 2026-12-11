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
  expect(await node(page)).toBe('autoradio');
  await expect(page.getByTestId('radio-display')).toContainText('Radio Aò!');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('radio-display')).toContainText('Raccordo e Rallento');
  await page.getByTestId('radio-start').click();
  expect(await node(page)).toBe('copy-guida');
  await expect(page.getByTestId('drive-station')).toContainText('Raccordo e Rallento');
  await expect(page.getByTestId('mission-banner')).toContainText('GG Copy');

  // Guida: l'arrivo è garantito; acceleriamo.
  await expect(page.getByTestId('drive')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => node(page), { timeout: 40_000 }).toBe('copy-dialogo');
  await page.keyboard.up('ArrowUp');
  const afterDrive = (await game(page)).credits;
  expect(afterDrive).toBeGreaterThan(20);

  // Dialogo: il primo clic completa la battuta che si sta scrivendo, il secondo avanza.
  // A metà c'è una scelta dentro la conversazione: elenco col cursore, risposta della copia, piccolo premio.
  const xp = (await game(page)).xp;
  await page.getByTestId('dialogue-next').click(); await page.getByTestId('dialogue-next').click();
  await page.getByTestId('dialogue-next').click();
  await page.getByTestId('choice-conta').click();
  await expect(page.getByTestId('choice-reply')).toContainText('Quarantatré');
  for (let i = 0; i < 12 && (await node(page)) === 'copy-dialogo'; i++) await page.locator('.vn-box').click();
  expect(await node(page)).toBe('copy-quiz');
  expect((await game(page)).xp).toBe(xp + 5);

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
  await page.getByTestId('dir-checkpoint').selectOption({ label: '4. Copy · Incontro' });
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

  // Associazione.
  await page.goto('/?mode=play&from=analytics-puzzle');
  for (const id of ['visite', 'tempo', 'rimbalzo', 'conversione']) { await page.getByTestId(`puzzle-item-${id}`).click(); await page.getByTestId(`puzzle-right-${id}`).click(); }
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('I numeri tornano');

  // Garage e casa: senza un'auto all'altezza la casa resta bloccata; montati i ricambi giusti si compra.
  const give = (n: number) => page.evaluate((amount) => (window as any).__runner.apply(`t${Math.random()}`, [{ type: 'addCredits', amount }]), n);
  await page.goto('/?mode=play&from=analytics-shop'); await expect(page.getByTestId('shop')).toBeVisible(); await give(200);
  await page.getByTestId('buy-casa-fungo').click();
  await expect(page.getByTestId('shop-line')).toContainText('40 punti auto');
  expect((await game(page)).inventory['casa-fungo']).toBeUndefined();
  await page.goto('/?mode=play&from=design-shop'); await expect(page.getByTestId('car-score')).toContainText('0'); await give(200);
  await page.getByTestId('shop-tab-Reparto speciale').click(); await page.getByTestId('buy-marmitta').click();
  await page.getByTestId('shop-tab-Dal meccanico').click(); await page.getByTestId('buy-ammortizzatori').click();
  await expect(page.getByTestId('car-score')).toContainText('63');
  await expect(page.getByTestId('hud-car')).toContainText('63');
  const saved = (await game(page)).car; expect(saved).toEqual({ Scarico: 'marmitta', Sospensioni: 'ammortizzatori' });
  // lo stato passa alla scena dopo: la casa ora si compra e compare tra i traguardi
  await page.evaluate(() => (window as any).__runner.store.setState((s: any) => ({ game: { ...s.game, currentNode: 'analytics-shop', visit: s.game.visit + 1 } })));
  await page.getByTestId('buy-casa-fungo').click();
  await expect(page.getByTestId('hud-home')).toContainText('Monolocale sul Fungo');

  // Scelta: l'opzione è l'outcome registrato.
  await page.goto('/?mode=play&from=social-scelta');
  await page.getByTestId('choice-gif').click();
  await expect(page.getByTestId('choice-reply')).toContainText('cuori');
  // Come nei dialoghi: il primo clic completa la risposta che si sta scrivendo, il secondo prosegue.
  for (let i = 0; i < 4 && (await node(page)) === 'social-scelta'; i++) await page.getByTestId('choice-continue').click();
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
  await expect.poll(() => node(page)).toBe('finale-scena');
  expect(problems).toEqual([]);
});

test('Guida libera: si guida a mano, si urta senza bloccarsi, il GPS porta comunque a destinazione', async ({ page }) => {
  const problems = watch(page);
  const drive = page.getByTestId('drive');
  const pos = async () => ({ x: Number(await drive.getAttribute('data-x')), y: Number(await drive.getAttribute('data-y')), kmh: Number(await drive.getAttribute('data-kmh')) });
  // Play: l'auto è ferma finché non si accelera, poi va dove la si porta (anche fuori strada e contro i palazzi).
  await page.goto('/?mode=play&from=copy-guida');
  await expect(drive).toBeVisible(); await page.waitForTimeout(1200);
  const start = await pos(); expect(start.kmh).toBe(0);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(2000);
  const moving = await pos();
  expect(moving.kmh).toBeGreaterThan(7);
  expect(moving.kmh).toBeLessThan(20);
  expect(moving.y).toBeLessThan(start.y);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(4000); await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowUp');
  expect(await node(page)).toBe('copy-guida'); // nessun traino in Play: decide chi gioca
  expect((await pos()).x).not.toBe(start.x);

  // Si scende, si prende in prestito il mezzo di un altro (una stella e una protesta), si riparte.
  await page.goto('/?mode=play&from=copy-guida');
  await expect(drive).toBeVisible(); await page.waitForTimeout(1500);
  await page.keyboard.press('e'); await expect(drive).toHaveAttribute('data-foot', 'true');
  await page.evaluate(() => { const s = (window as any).__drive; const n = s.npcs.find((x: any) => x.kind === 'bus'); n.speed = n.cruise = 0; s.x = n.x + 6; s.y = n.y + 6; });
  await expect(page.locator('.drive-prompt')).toContainText('Prendi in prestito');
  await page.getByTestId('drive-action').click(); await expect(drive).toHaveAttribute('data-foot', 'false');
  await expect(page.locator('.stars i.on')).toHaveCount(1);
  const taken = await pos();
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => {
    const rolling = await pos();
    return Math.hypot(rolling.x - taken.x, rolling.y - taken.y);
  }).toBeGreaterThan(2);
  await page.keyboard.up('ArrowUp');

  // Un arrivo a piedi non scatta passando sul segnale in auto.
  await page.evaluate(() => {
    const s = (window as any).__drive;
    s.x = s.footGoal.x; s.y = s.footGoal.y; s.vx = 0; s.vy = 0;
  });
  await expect(page.getByTestId('drive-nav')).toHaveAttribute('data-kind', 'park');
  expect(await node(page)).toBe('copy-guida');
  await page.keyboard.press('e');
  await expect(drive).toHaveAttribute('data-foot', 'true');
  await expect.poll(() => node(page)).toBe('copy-dialogo');

  // Show con il volante in mano e senza toccare nulla: il GPS prende il controllo e si arriva entro il margine.
  await page.goto('/?mode=show&from=copy-guida&speed=3');
  await expect(drive).toBeVisible(); await page.keyboard.press('o');
  await expect(page.getByTestId('drive-tow')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => node(page), { timeout: 15_000 }).toBe('copy-dialogo');
  expect((await game(page)).elapsedSec).toBeLessThan(26);
  expect(problems).toEqual([]);
});

test('Audio: la musica della scena suona, non satura e il muto la spegne', async ({ page }) => {
  await page.goto('/?mode=show&from=copy-dialogo');
  await page.mouse.click(8, 8); // i browser sbloccano l'audio al primo gesto
  const level = () => page.evaluate(() => (window as any).__audioLevel?.() ?? { state: 'assente', peak: 0, rms: 0 });
  let peak = 0;
  await expect.poll(async () => { const l = await level(); peak = Math.max(peak, l.peak); return l.rms; }, { timeout: 10_000 }).toBeGreaterThan(0.002);
  expect(peak).toBeLessThan(0.95);
  await page.keyboard.press('m');
  await expect.poll(async () => (await level()).rms, { timeout: 5_000 }).toBeLessThan(0.0005);
});

/** Joypad finto: il browser di test non ne ha uno, ma il gioco legge `navigator.getGamepads` come farebbe con uno vero. */
async function fakePad(page: Page) {
  await page.addInitScript(() => {
    const pad = { connected: true, id: 'test', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    (window as any).__pad = pad; navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
  const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];
  return async (name: string) => {
    const i = NAMES.indexOf(name);
    // Tenuto premuto finché il gioco non l'ha letto (due fotogrammi), poi rilasciato allo stesso modo: niente attese a tempo.
    const frames = () => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    await page.evaluate((k) => { (window as any).__pad.buttons[k].value = 1; }, i); await frames();
    await page.evaluate((k) => { (window as any).__pad.buttons[k].value = 0; }, i); await frames();
  };
}

test('Sfida di strada e prova a domande, tutto da joypad', async ({ page }) => {
  const problems = watch(page);
  const press = await fakePad(page);
  await page.goto('/?mode=play&from=copy-guida');
  const drive = page.getByTestId('drive'); await expect(drive).toBeVisible(); await page.waitForTimeout(1500);
  // Ci si ferma accanto a chi aspetta sul marciapiede: compare l'invito, Y accetta.
  await page.evaluate(() => { const s = (window as any).__drive; const q = s.quests[0]; s.x = q.x + 40; s.y = q.y + 40; s.vx = 0; s.vy = 0; });
  await expect(page.getByTestId('drive-prompt')).toContainText('Matteo ti sfida');
  await press('y');
  expect(await node(page)).toBe('copy-sfida');
  await expect(page.getByTestId('trial-intro')).toContainText('Ma tu lo sai cosa facciamo?');
  await press('a');
  // Le risposte stanno su X, Y, A, B nell'ordine in cui sono scritte: prima giusta (Y), seconda sbagliata (X), terza giusta (X).
  await expect(page.getByTestId('trial-question')).toContainText('Contrasto minimo');
  await press('y'); await expect(page.getByTestId('trial-verdict')).toContainText('4,5 a 1'); await press('a');
  await expect(page.getByTestId('trial-question')).toContainText('design system');
  await press('x'); await expect(page.getByTestId('trial-verdict')).toContainText('Sbagliata'); await press('a');
  await expect(page.getByTestId('trial-question')).toContainText('testo alternativo');
  await press('x'); await expect(page.getByTestId('trial-score')).toContainText('2'); await press('a');
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'true');
  const before = (await game(page)).credits;
  await press('a');
  expect(await node(page)).toBe('copy-dialogo'); // dopo la sfida si riprende la missione
  expect((await game(page)).credits).toBe(before + 40);

  // Negozio da joypad: giù sul secondo scaffale, A compra, B esce.
  await page.goto('/?mode=play&from=copy-shop'); await expect(page.getByTestId('shop')).toBeVisible();
  await press('down'); await press('a');
  expect((await game(page)).credits).toBe(10); // 20 di partenza − 10 del caffè
  await press('b');
  expect(await node(page)).toBe('copy-premio');
  expect(problems).toEqual([]);
});

test('La sfida di Daniele: persa a mani ferme non blocca, in Autoplay si vince e si prosegue', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=design-sfida&speed=4');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-bike')).toBeVisible();
  await expect(page.getByTestId('trial-boxing')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'false', { timeout: 15_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('design-dialogo');
  expect((await game(page)).xp).toBe(5); // premio di consolazione

  await page.goto('/?mode=autoplay&from=design-sfida&speed=4');
  await expect.poll(() => game(page).then((g) => g.choices['design-sfida']), { timeout: 30_000 }).toBe('passed');
  expect(problems).toEqual([]);
});

test('Boutique: i cappelli si prendono e si tolgono indipendentemente dagli outfit', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=social-shop'); await expect(page.getByTestId('shop')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await node(page)).toBe('social-shop'); // la porta resta chiusa
  await expect(page.getByTestId('shop-line')).toContainText('cappello');
  expect((await game(page)).wear.Testa).toBeUndefined();
  await page.getByTestId('buy-cappello-natale').click();
  await expect(page.getByTestId('fitting')).toHaveAttribute('data-hat', 'on');
  expect((await game(page)).wear.Testa).toBe('cappello-natale');
  // Click una seconda volta: resta nello zaino e il manichino mostra il capo realmente indossato.
  await page.getByTestId('buy-cappello-natale').click();
  await expect(page.getByTestId('fitting')).toHaveAttribute('data-hat', 'off');
  expect((await game(page)).inventory['cappello-natale']).toBe(1);
  await page.getByTestId('buy-cappellino-blu').click();
  await expect(page.getByTestId('fitting')).toHaveAttribute('data-hat', 'on');
  expect((await game(page)).wear.Testa).toBe('cappellino-blu');
  // Si può passare da un cappello all'altro e toglierlo con il comando Indossa/Togli.
  await page.getByTestId('buy-cappello-natale').click();
  expect((await game(page)).wear.Testa).toBe('cappello-natale');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fitting')).toHaveAttribute('data-hat', 'off');
  // Reparto abiti: quello gratuito si compra e si indossa in un colpo, e la figura cambia.
  await page.keyboard.press('Tab');
  await page.getByTestId('buy-outfit-01').click();
  await expect(page.getByTestId('fitting')).toHaveAttribute('data-look', 'outfit.luigi.pose.01');
  expect((await game(page)).wear.Outfit).toBe('outfit-01');
  await page.keyboard.press('Escape');
  expect(await node(page)).toBe('social-premio');
  expect(problems).toEqual([]);
});

test('Gran Premio Lundquist: sfidante in sala, a mani ferme non si vince, in Autoplay si arriva primi', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=analytics-gp&speed=4');
  await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'false');
  await page.keyboard.press('k'); await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'true');
  await page.keyboard.press('k'); await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'false');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-race')).toBeVisible();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'false', { timeout: 30_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('analytics-dialogo'); // perdere non blocca

  await page.goto('/?mode=autoplay&from=analytics-gp&speed=4');
  await expect.poll(() => game(page).then((g) => g.choices['analytics-gp']), { timeout: 40_000 }).toBe('passed');
  expect(problems).toEqual([]);
});
