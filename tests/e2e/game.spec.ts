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

/** Una scena creata al volo: i moduli che la scaletta di oggi non usa (quiz, puzzle, scelta, bottega) restano coperti dai test. */
async function stage(page: Page, node: Record<string, unknown>, query = 'mode=play') {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => !!(window as any).__runner);
  await page.evaluate((n) => {
    const r = (window as any).__runner;
    r.project.nodes[n.id as string] = { title: n.id, targetDurationSec: 10, skippable: true, fallback: 'default', outcomes: {}, skipIf: [], requires: [], ...n };
    r.store.setState((s: any) => ({ game: { ...s.game, currentNode: n.id, visit: s.game.visit + 1 } }));
  }, node);
}

test('Autoplay percorre tutto il gioco da solo (tempo accelerato ×6)', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=autoplay&speed=6');
  await expect.poll(() => node(page), { timeout: 200_000, intervals: [1000] }).toBe('finale');
  const g = await game(page);
  expect(g.completedMissions).toEqual(['analytics', 'copy', 'design', 'social']);
  expect(Object.keys(g.choices)).toContain('tributo');
  expect(Object.keys(g.choices)).not.toContain('varco-chiuso'); // con i quattro Gigi il varco si apre al primo colpo
  expect(g.wear.Testa).toBe('cappello-natale');
  expect(g.elapsedSec).toBeGreaterThan(450); // il tributo non è stato saltato
  expect(g.elapsedSec).toBeLessThan(600);
  expect(problems).toEqual([]);
});

test('Show: intro, prima tappa a mano con lo sfidante scelto, regia e checkpoint', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.getByTestId('start-show').click();
  expect(await node(page)).toBe('sigla-intro');
  await expect(page.locator('[data-el=art-direction]')).toBeVisible();
  await expect(page.getByTestId('hud')).toHaveCount(0);
  await expect(page.locator('[data-el=copywriting-antonella]')).toBeVisible({ timeout: 9_000 });
  await expect.poll(() => node(page), { timeout: 12_000 }).toBe('intro-varco');
  await expect(page.locator('[data-el=varco-negato]')).toBeVisible({ timeout: 10_000 });

  // Regia: pausa ferma il tempo, salta passa oltre.
  await page.keyboard.press('h');
  await page.getByTestId('dir-pause').click();
  const t0 = (await game(page)).elapsedSec; await page.waitForTimeout(1200);
  expect((await game(page)).elapsedSec).toBe(t0);
  await page.getByTestId('dir-pause').click();
  await page.getByTestId('dir-skip').click();
  expect(await node(page)).toBe('prologo');
  await page.getByTestId('dir-skip').click();
  expect(await node(page)).toBe('autoradio');
  await expect(page.getByTestId('radio-display')).toContainText('Magical Sound Shower');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('radio-display')).toContainText('Passing Breeze');
  await page.getByTestId('radio-start').click();
  expect(await node(page)).toBe('analytics-guida');
  await expect(page.getByTestId('drive-station')).toContainText('Passing Breeze');
  await expect(page.getByTestId('mission-banner')).toContainText('Gang Analisi');

  // Guida: l'arrivo è garantito; acceleriamo.
  await expect(page.getByTestId('drive')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => node(page), { timeout: 40_000 }).toBe('analytics-dialogo');
  await page.keyboard.up('ArrowUp');
  const afterDrive = (await game(page)).credits;
  expect(afterDrive).toBeGreaterThan(20);

  // Dialogo: il primo clic completa la battuta che si sta scrivendo, il secondo apre la scelta dentro la conversazione.
  const xp = (await game(page)).xp;
  await page.getByTestId('dialogue-next').click(); await page.getByTestId('dialogue-next').click();
  await page.getByTestId('choice-conta').click();
  await expect(page.getByTestId('choice-reply')).toContainText('far tornare i conti');
  for (let i = 0; i < 12 && (await node(page)) === 'analytics-dialogo'; i++) await page.locator('.vn-box').click();
  expect(await node(page)).toBe('analytics-sfida');
  expect((await game(page)).xp).toBe(xp + 5);

  // Si sceglie chi sfidare tra quelli della gang: cambia lo sfidante e la sua battuta, le domande restano quelle della prova.
  await expect(page.getByTestId('trial-challenger')).toHaveText('Gianni');
  await expect(page.getByTestId('trial-pick-serena')).toBeVisible(); // ogni scheda del selettore in Figma è uno sfidante
  await page.getByTestId('trial-pick-riccardo').click();
  await expect(page.getByTestId('trial-challenger')).toHaveText('Riccardo');
  await expect(page.getByTestId('trial-intro')).toContainText('pivot');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-question')).toContainText('Ricavi del Gruppo');
  await page.getByTestId('answer-c').click(); await expect(page.getByTestId('trial-verdict')).toContainText('13,1 miliardi'); await page.getByTestId('trial-next').click();
  await page.getByTestId('answer-b').click(); await page.getByTestId('trial-next').click();
  // Risposta sbagliata: feedback comico, si prosegue lo stesso.
  await page.getByTestId('answer-a').click(); await expect(page.getByTestId('trial-score')).toContainText('2'); await page.getByTestId('trial-next').click();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'true');
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('analytics-premio');
  expect((await game(page)).credits).toBe(afterDrive + 40);
  await page.getByTestId('reward-continue').click();
  expect((await game(page)).completedMissions).toEqual(['analytics']);
  expect(await node(page)).toBe('analytics-chiusura');

  // Checkpoint: si torna al dialogo con lo stato di allora.
  const checkpoint = page.getByTestId('dir-checkpoint');
  const gianniCheckpoint = await checkpoint.locator('option').filter({ hasText: 'Analisi · Dialogo' }).getAttribute('value');
  await checkpoint.selectOption(gianniCheckpoint!);
  expect(await node(page)).toBe('analytics-dialogo');
  expect((await game(page)).completedMissions).toEqual([]);

  // Garage: comprato un pezzo, «ricomincia scena» annulla l'acquisto.
  await page.goto('/?mode=show&from=copy-garage'); await expect(page.getByTestId('shop')).toBeVisible();
  await page.keyboard.press('h');
  await page.getByTestId('buy-candele').click();
  expect((await game(page)).inventory.candele).toBe(1);
  expect((await game(page)).credits).toBe(5);
  await page.getByTestId('dir-restart').click();
  expect((await game(page)).inventory.candele).toBeUndefined();
  expect((await game(page)).credits).toBe(20);
  expect(problems).toEqual([]);
});

test('Varco di Viale Europa: senza i quattro Gigi non si entra, ma lo spettacolo arriva comunque in fondo', async ({ page }) => {
  const problems = watch(page);
  // Si arriva al varco senza aver fatto le tappe: scena di recupero, abbuono, poi il varco si apre.
  await page.goto('/?mode=show&from=finale-guida&speed=3');
  await expect(page.getByTestId('drive')).toBeVisible();
  await expect.poll(() => node(page), { timeout: 30_000 }).toBe('varco-chiuso');
  await expect(page.locator('[data-el=varco-negato]')).toBeVisible();
  await expect.poll(() => node(page), { timeout: 15_000 }).toBe('varco-abbuono');
  expect((await game(page)).completedMissions).toEqual([]);
  await page.getByTestId('reward-continue').click();
  expect(await node(page)).toBe('finale-varco');
  expect((await game(page)).completedMissions).toEqual(['analytics', 'copy', 'design', 'social']);
  // Il varco non rimanda indietro una seconda volta: da qui si va al tributo.
  await expect.poll(() => node(page), { timeout: 20_000 }).toBe('tributo');

  // Tributo: la regia non può saltarlo; si può solo scorrere fino in fondo.
  await page.goto('/?mode=show&from=tributo');
  await page.keyboard.press('h');
  await expect(page.getByTestId('dir-skip')).toBeDisabled();
  await page.keyboard.press('n');
  expect(await node(page)).toBe('tributo');
  for (let i = 0; i < 10; i++) await page.getByTestId('gallery-next').click();
  await expect(page.getByTestId('gallery-avatar-10')).toBeVisible();
  await page.getByTestId('gallery-next').click(); await page.getByTestId('gallery-next').click();
  await expect.poll(() => node(page)).toBe('finale-ingresso');
  await expect(page.locator('[data-el=varco-ok]')).toBeVisible({ timeout: 10_000 });
  expect(problems).toEqual([]);
});

test('Moduli fuori scaletta (puzzle, quiz, scelta, bottega e casa) giocati a mano', async ({ page }) => {
  const problems = watch(page);
  // Ordinamento: scambi fino all'ordine giusto.
  await stage(page, { id: 'prova-ordina', type: 'puzzle', layout: 'laghetto', content: 'design-prova', fallback: 'failed', next: 'design-boutique' });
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
  expect(await node(page)).toBe('design-boutique');

  // Selezione sbagliata: nessun premio, ma si va avanti.
  await stage(page, { id: 'prova-seleziona', type: 'puzzle', layout: 'fungo', content: 'social-prova', fallback: 'failed', next: 'social-premio' });
  await page.getByTestId('puzzle-item-b').click();
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('comunicato');
  await page.getByTestId('puzzle-continue').click();
  expect((await game(page)).credits).toBe(20);
  expect(await node(page)).toBe('social-premio');

  // Associazione.
  await stage(page, { id: 'prova-associa', type: 'puzzle', layout: 'colosseo-quadrato', content: 'analytics-prova', fallback: 'failed', next: 'analytics-premio' });
  for (const id of ['visite', 'tempo', 'rimbalzo', 'conversione']) { await page.getByTestId(`puzzle-item-${id}`).click(); await page.getByTestId(`puzzle-right-${id}`).click(); }
  await page.getByTestId('puzzle-confirm').click();
  await expect(page.getByTestId('puzzle-feedback')).toContainText('I numeri tornano');

  // Quiz: risposta sbagliata, feedback comico, si prosegue senza premio.
  await stage(page, { id: 'prova-quiz', type: 'quiz', layout: 'obelisco', content: 'copy-prova', fallback: 'wrong', next: 'copy-premio' });
  await page.getByTestId('quiz-a').click();
  await page.getByTestId('quiz-continue').click();
  expect(await node(page)).toBe('copy-premio');
  expect((await game(page)).credits).toBe(20);

  // Scelta: l'opzione è l'outcome registrato.
  await stage(page, { id: 'prova-scelta', type: 'choice', layout: 'fungo', content: 'social-risposta', fallback: 'data', next: 'social-premio' });
  await page.getByTestId('choice-gif').click();
  await expect(page.getByTestId('choice-reply')).toContainText('cuori');
  // Come nei dialoghi: il primo clic completa la risposta che si sta scrivendo, il secondo prosegue.
  for (let i = 0; i < 4 && (await node(page)) === 'prova-scelta'; i++) await page.getByTestId('choice-continue').click();
  expect((await game(page)).choices['prova-scelta']).toBe('gif');

  // Garage e casa: senza un'auto all'altezza la casa resta bloccata; montati i ricambi giusti si compra.
  const give = (n: number) => page.evaluate((amount) => (window as any).__runner.apply(`t${Math.random()}`, [{ type: 'addCredits', amount }]), n);
  await stage(page, { id: 'prova-casa', type: 'shop', layout: 'colosseo-quadrato', content: 'analytics-bottega', next: 'analytics-premio' });
  await expect(page.getByTestId('shop')).toBeVisible(); await give(400);
  await page.getByTestId('buy-casa-fungo').click();
  await expect(page.getByTestId('shop-line')).toContainText('40 punti auto');
  expect((await game(page)).inventory['casa-fungo']).toBeUndefined();
  await page.evaluate(() => (window as any).__runner.store.setState((s: any) => ({ game: { ...s.game, currentNode: 'copy-garage', visit: s.game.visit + 1 } })));
  await expect(page.getByTestId('car-score')).toContainText('0');
  await page.getByTestId('shop-tab-Reparto speciale').click(); await page.getByTestId('buy-marmitta').click();
  await page.getByTestId('shop-tab-Dal meccanico').click(); await page.getByTestId('buy-ammortizzatori').click();
  await expect(page.getByTestId('car-score')).toContainText('63');
  await expect(page.getByTestId('hud-car')).toContainText('63');
  const saved = (await game(page)).car; expect(saved).toEqual({ Scarico: 'marmitta', Sospensioni: 'ammortizzatori' });
  // lo stato passa alla scena dopo: la casa ora si compra e compare tra i traguardi
  await page.evaluate(() => (window as any).__runner.store.setState((s: any) => ({ game: { ...s.game, currentNode: 'prova-casa', visit: s.game.visit + 1 } })));
  await page.getByTestId('buy-casa-fungo').click();
  await expect(page.getByTestId('hud-home')).toContainText('Monolocale sul Fungo');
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
  // In 2 s, partendo da fermo, l'auto fa circa un'unità di mappa: lo spostamento si misura dopo un altro secondo.
  await page.waitForTimeout(1000);
  const later = await pos();
  expect(Math.hypot(later.x - start.x, later.y - start.y)).toBeGreaterThan(1);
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
  await expect.poll(() => node(page)).toBe('copy-garage');

  // Show con il volante in mano e senza toccare nulla: il GPS prende il controllo e si arriva entro il margine.
  await page.goto('/?mode=show&from=copy-guida&speed=3');
  await expect(drive).toBeVisible(); await page.keyboard.press('o');
  await expect(page.getByTestId('drive-tow')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => node(page), { timeout: 15_000 }).toBe('copy-garage');
  expect((await game(page)).elapsedSec).toBeLessThan(26);
  expect(problems).toEqual([]);
});

test('Anteprima di una vignetta: il gioco parte dalla battuta scelta, con Gigi già in scena dall\'altro lato', async ({ page }) => {
  await page.goto('/?mode=show&from=analytics-dialogo&line=l3');
  await expect(page.locator('.vn-box')).toContainText('Chi sbaglia rifà il report');
  // In primo piano chi ascolta esce di campo, ma è in scena: Gigi a sinistra, Gianni a destra.
  await expect(page.getByTestId('actor-left').locator('img').first()).toHaveAttribute('src', /luigi/);
  await expect(page.getByTestId('actor-right').locator('img').first()).toBeVisible();
  await page.getByTestId('dialogue-next').click(); await page.getByTestId('dialogue-next').click();
  await expect.poll(() => node(page)).not.toBe('analytics-dialogo');
  // Il link delle vignette usa il numero della battuta.
  await page.goto('/?mode=show&from=analytics-dialogo&line=2');
  await expect(page.locator('.vn-box')).toContainText('Chi sbaglia rifà il report');
});

test('Audio: la musica della scena suona, non satura e il muto la spegne', async ({ page }) => {
  await page.goto('/?mode=show&from=analytics-dialogo');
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
  expect(await node(page)).toBe('strada-lavoro');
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
  expect(await node(page)).toBe('copy-garage'); // dopo la sfida si riprende la tappa
  expect((await game(page)).credits).toBe(before + 40);

  // Sfidante scelto con la croce: destra passa al secondo dell'elenco, l'ospite, che porta le sue domande (fisica).
  await page.goto('/?mode=play&from=social-sfida'); await expect(page.getByTestId('trial-roster')).toBeVisible();
  await expect(page.getByTestId('trial-challenger')).toHaveText('Fabio');
  await press('right');
  await expect(page.getByTestId('trial-challenger')).toHaveText('Gianluca');
  await press('a');
  await expect(page.getByTestId('trial-question')).toContainText('luce del Sole');

  // Bottega da joypad: giù sul secondo scaffale, A compra, B esce.
  await stage(page, { id: 'prova-bottega', type: 'shop', layout: 'obelisco', content: 'copy-bottega', next: 'copy-premio' }); await expect(page.getByTestId('shop')).toBeVisible();
  await press('down'); await press('a');
  expect((await game(page)).credits).toBe(10); // 20 di partenza − 10 del caffè
  await press('b');
  expect(await node(page)).toBe('copy-premio');
  expect(problems).toEqual([]);
});

test('Daniele: sul ring a mani ferme si perde senza bloccarsi; in bici per strada e in Autoplay si vince', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=design-pugilato&speed=4');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-boxing')).toBeVisible();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'false', { timeout: 20_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('design-premio'); // perdere non blocca la tappa
  expect((await game(page)).xp).toBe(5); // premio di consolazione

  await page.goto('/?mode=autoplay&from=design-pugilato&speed=4');
  await expect.poll(() => game(page).then((g) => g.choices['design-pugilato']), { timeout: 30_000 }).toBe('passed');
  // La sfida in bici è fuori scaletta: ci si arriva fermandosi da Daniele per strada, poi si riprende dalla boutique.
  await page.goto('/?mode=autoplay&from=strada-bici&speed=4');
  await expect(page.getByTestId('trial-bike')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => node(page), { timeout: 40_000 }).toBe('design-boutique');
  expect((await game(page)).choices['strada-bici']).toBe('passed');
  expect(problems).toEqual([]);
});

test('Boutique: i cappelli si prendono e si tolgono indipendentemente dagli outfit', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=design-boutique'); await expect(page.getByTestId('shop')).toBeVisible();
  // Prima il benvenuto di Pierpaolo (testo nei contenuti); Invio entra senza comprare nulla.
  await expect(page.getByTestId('shop-welcome')).toContainText('Benvenuto Gigi');
  await page.keyboard.press('Enter'); await expect(page.getByTestId('shop-welcome')).toBeHidden();
  expect((await game(page)).wear.Testa).toBeUndefined();
  await expect(page.getByTestId('shop-exit')).toContainText('Vai al ring');
  await page.keyboard.press('Escape');
  expect(await node(page)).toBe('design-boutique'); // la porta resta chiusa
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
  expect(await node(page)).toBe('design-dialogo');
  expect(problems).toEqual([]);
});

test('Gran Premio Lundquist: in scaletta Gigi vince comunque; la gara vera a due giri resta una prova che si può perdere', async ({ page }) => {
  const problems = watch(page);
  // In scaletta la vittoria è garantita («Vittoria garantita» sulla scheda della prova): anche a mani ferme si arriva primi.
  await page.goto('/?mode=play&from=copy-gp&speed=4');
  await expect(page.getByTestId('trial-challenger')).toHaveText('Antonella');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-race')).toBeVisible();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'true', { timeout: 40_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('copy-premio');

  // La gara a due giri non è garantita: sfidante in sala col tasto K, a mani ferme non si vince, perdere non blocca.
  await stage(page, { id: 'prova-gp', type: 'trial', content: 'gran-premio-due-giri', fallback: 'failed', next: 'copy-premio' }, 'mode=play&speed=4');
  await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'false');
  await page.keyboard.press('k'); await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'true');
  await page.keyboard.press('k'); await expect(page.getByTestId('trial-live')).toHaveAttribute('data-live', 'false');
  await page.getByTestId('trial-start').click();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'false', { timeout: 40_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('copy-premio');

  await page.goto('/?mode=autoplay&from=copy-gp&speed=4');
  await expect.poll(() => game(page).then((g) => g.choices['copy-gp']), { timeout: 40_000 }).toBe('passed');
  expect(problems).toEqual([]);
});

test('Bomboletta alla Metro P: si copre la parola sbagliata e compare quella giusta; a mani ferme si perde senza bloccarsi', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?mode=play&from=social-spray');
  await page.getByTestId('trial-start').click();
  const wall = page.getByTestId('trial-spray'); await expect(wall).toBeVisible();
  const total = Number(await wall.getAttribute('data-total')); expect(total).toBeGreaterThan(0);
  // Si punta ogni parola sbagliata e si tiene premuto finché la vernice la copre.
  for (let n = 0; n < total; n++) {
    const word = page.getByTestId((await page.locator('[data-testid^=spray-word-][data-error=true][data-state=da-fare]').first().getAttribute('data-testid'))!);
    const box = (await word.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
    await expect(word).toHaveAttribute('data-state', 'corretta', { timeout: 5_000 }); // sotto la vernice compare la parola giusta
    await page.mouse.up();
  }
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'true', { timeout: 10_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('social-premio');

  // Spruzzare una parola giusta spreca vernice e tempo, ma non blocca.
  await page.goto('/?mode=play&from=social-spray&speed=3');
  await page.getByTestId('trial-start').click();
  const good = page.locator('[data-testid^=spray-word-][data-error=false]').first();
  const gb = (await good.boundingBox())!;
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down();
  await expect(good).toHaveAttribute('data-state', 'sprecata', { timeout: 5_000 });
  await page.mouse.up();
  await expect(page.getByTestId('trial-result')).toHaveAttribute('data-passed', 'false', { timeout: 20_000 });
  await page.getByTestId('trial-continue').click();
  expect(await node(page)).toBe('social-premio');

  await page.goto('/?mode=autoplay&from=social-spray&speed=3');
  await expect.poll(() => game(page).then((g) => g.choices['social-spray']), { timeout: 30_000 }).toBe('passed');
  expect(problems).toEqual([]);
});
