/**
 * Studio pubblicato online: ciò che una persona salva o carica lo vedono le altre.
 * L'archivio della pagina (window.claude) è simulato: due schede condividono lo stesso archivio, come due persone.
 */
import { expect, test } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('salvataggi e caricamenti sono condivisi fra chi apre lo Studio', async ({ context }) => {
  const store: Record<string, unknown> = {}; const problems: string[] = [];
  await context.exposeFunction('__dbAll', () => JSON.stringify(store));
  await context.exposeFunction('__dbSet', (path: string, json: string) => { store[path] = JSON.parse(json); });
  await context.route('**/_blob/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await context.addInitScript(() => {
    const w = window as any; let n = 0;
    const docs = async (name: string) => Object.entries(JSON.parse(await w.__dbAll())).filter(([k]) => k.startsWith(`${name}/`)).map(([, v]) => ({ data: () => v }));
    const db = {
      doc: (path: string) => ({ set: (v: unknown) => w.__dbSet(path, JSON.stringify(v)) }),
      collection: (name: string) => ({
        get: async () => ({ docs: await docs(name) }),
        onSnapshot: (cb: (s: unknown) => void) => { let last = ''; const t = setInterval(async () => { const d = await docs(name); const sig = JSON.stringify(d.map((x) => x.data())); if (sig !== last) { last = sig; cb({ docs: d }); } }, 300); return () => clearInterval(t); },
      }),
    };
    const assets = { upload: async (b: Blob) => ({ id: `prova${++n}`, url: `/_blob/prova${n}`, sizeBytes: b.size, contentType: b.type }) };
    w.claude = { use: async (name: string) => (name === 'db' ? db : name === 'assets' ? assets : null) };
    localStorage.clear();
  });
  const open = async () => {
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await page.goto('http://localhost:5174/studio.html'); await expect(page.getByTestId('scene-prologo')).toBeVisible();
    await expect(page.getByTestId('where')).toHaveText('● Condiviso');
    return page;
  };
  const anna = await open(), bruno = await open();
  const subtitle = (p: typeof anna) => p.locator('[data-testid=inspector-game] [data-field=subtitle] input').first();

  // Anna cambia il sottotitolo e salva: Bruno, che non stava modificando nulla, lo vede senza ricaricare.
  await anna.getByTestId('tab-gioco').click(); await subtitle(anna).fill('Una storia condivisa');
  await anna.getByTestId('save').click(); await anna.getByTestId('save-confirm').click();
  await expect(anna.getByTestId('status')).toContainText('Salvato per tutti');
  await expect(bruno.getByTestId('status')).toContainText('qualcun altro ha salvato');
  await bruno.getByTestId('tab-gioco').click(); await expect(subtitle(bruno)).toHaveValue('Una storia condivisa');

  // Anna carica un'immagine: compare fra gli asset di Bruno.
  await anna.getByTestId('tab-asset').click(); await anna.getByTestId('import-toggle').click();
  await anna.getByTestId('import-id').fill('prop.prova-online');
  await anna.getByTestId('import-input').setInputFiles({ name: 'prova.png', mimeType: 'image/png', buffer: PNG });
  await expect(anna.getByTestId('asset-prop.prova-online')).toBeVisible();
  await bruno.getByTestId('tab-asset').click(); await expect(bruno.getByTestId('asset-prop.prova-online')).toBeVisible();

  // Chi arriva dopo trova tutto: modifiche e asset.
  const carla = await open();
  await carla.getByTestId('tab-gioco').click(); await expect(subtitle(carla)).toHaveValue('Una storia condivisa');
  await carla.getByTestId('tab-asset').click(); await expect(carla.getByTestId('asset-prop.prova-online')).toBeVisible();
  expect(problems).toEqual([]);
});
