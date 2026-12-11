// Dove lo Studio legge e scrive.
// In locale: il dev server (file in content/). Online (build «demo»), nell'ordine:
// 1. il Worker di Cloudflare, che salva come commit su GitHub (worker/index.ts): lo vedono persone e agenti;
// 2. l'archivio condiviso della pagina, se lo Studio è pubblicato come pagina con archivio;
// 3. solo questo browser.
import type { Asset } from '../../schemas';

export const DEMO = import.meta.env.MODE === 'demo';
export const FIGMA_STUDIO = import.meta.env.MODE === 'figma' || import.meta.env.VITE_FIGMA_STUDIO === '1';
const DEMO_KEY = 'xmas26.studio.demo';
type Files = Record<string, string>;
export type Where = 'disk' | 'github' | 'shared' | 'browser';
export type FileDoc = { path: string; text: string; removed?: boolean };
export type UploadDoc = { entry: string };

let where: Where = DEMO ? 'browser' : 'disk';
export const storage = () => where;

/* ---- Archivio condiviso (capacità «db» e «assets» della pagina pubblicata) ---- */
const timeout = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((ok) => setTimeout(() => ok(fallback), ms))]);
const use = (name: string): Promise<any> => { const c = (window as any).claude; return c?.use ? timeout(Promise.resolve(c.use(name)).catch(() => null), 8000, null) : Promise.resolve(null); };
let caps: Promise<{ db: any; assets: any }> | null = null;
const cloud = () => (caps ??= DEMO ? Promise.all([use('db'), use('assets')]).then(([db, assets]) => ({ db, assets })) : Promise.resolve({ db: null, assets: null }));
const key = (path: string) => path.replaceAll('/', '~');

/** Contenuti di partenza + ciò che è stato salvato e caricato da chiunque. Funzione pura: è quella provata dai test. */
export function mergeShared(base: Record<string, unknown>, files: FileDoc[], uploads: UploadDoc[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const f of files) {
    if (!f?.path || f.path === 'assets.manifest.json') continue;
    if (f.removed) { delete out[f.path]; continue; }
    try { out[f.path] = JSON.parse(f.text); } catch { /* un documento rovinato non blocca gli altri */ }
  }
  const manifest = (out['assets.manifest.json'] ?? { schemaVersion: 1, assets: {} }) as { assets: Record<string, Asset> };
  const assets = { ...manifest.assets };
  for (const u of uploads) { try { const a = JSON.parse(u.entry) as Asset; if (a?.id && /^\/_blob\//.test(a.url ?? '')) assets[a.id] = a; } catch { /* ignora */ } }
  out['assets.manifest.json'] = { ...manifest, assets };
  return out;
}

const bundled = async () => { const b = (await import('./demo-content')).default; return Object.fromEntries(Object.entries(b).map(([k, v]) => [k.replace(/^.*?content\//, ''), v])); };
const readShared = async (db: any) => {
  const [f, u] = await Promise.all([db.collection('files').get(), db.collection('uploads').get()]);
  return { files: f.docs.map((d: any) => d.data() as FileDoc), uploads: u.docs.map((d: any) => d.data() as UploadDoc) };
};

/* ---- Worker su Cloudflare: stessa API dello Studio locale, ma dietro c'è GitHub ---- */
let headSha = '';
const fromWorker = async (): Promise<Record<string, unknown> | null> => {
  try {
    const res = await timeout(fetch('/api/content', { cache: 'no-store' }), 12000, null);
    if (!res?.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    const sha = res.headers.get('x-head'); if (!sha) return null; // solo il Worker dice a che commit è il ramo
    const out = await res.json(); if (!out?.['game.json']) return null;
    headSha = sha; return out;
  } catch { return null; }
};

/** Contenuti come mappa percorso → JSON già interpretato. */
export async function loadContent(): Promise<Record<string, unknown>> {
  if (!DEMO) return (await fetch('/api/content')).json();
  const live = await fromWorker();
  if (live) { where = 'github'; return live; }
  const base = await bundled();
  const { db } = await cloud();
  if (db) {
    const shared = await timeout(readShared(db).catch(() => null), 10000, null);
    if (shared) { where = 'shared'; return mergeShared(base, shared.files, shared.uploads); }
  }
  where = 'browser';
  try {
    const saved: Files | null = JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null');
    if (saved) return { ...Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.parse(v)])), 'assets.manifest.json': base['assets.manifest.json'] };
  } catch { /* niente di salvato */ }
  return base;
}

export async function saveContent(all: Files, write: Files, remove: string[]): Promise<{ ok: boolean; message: string }> {
  if (where === 'shared') {
    const { db } = await cloud();
    try {
      for (const [path, text] of Object.entries(write)) await db.doc(`files/${key(path)}`).set({ path, text, removed: false, at: Date.now() });
      for (const path of remove) await db.doc(`files/${key(path)}`).set({ path, text: '', removed: true, at: Date.now() });
    } catch { return { ok: false, message: 'Non hai il permesso di salvare: chiedi a chi possiede la pagina di aggiungerti come collaboratore.' }; }
    return { ok: true, message: `Salvato per tutti: ${Object.keys(write).length + remove.length} file` };
  }
  if (DEMO && where !== 'github') {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(all)); } catch { return { ok: false, message: 'Questo browser non permette di salvare.' }; }
    return { ok: true, message: 'Salvato solo in questo browser: l’archivio condiviso non è raggiungibile' };
  }
  const res = await fetch('/api/save', { method: 'POST', body: JSON.stringify({ write, remove }) }).catch(() => null);
  const out = await res?.json().catch(() => null);
  if (!res || !out) return { ok: false, message: 'Errore di salvataggio: il server non risponde. Se sei online, ricarica la pagina e rifai l’accesso.' };
  if (!res.ok) return { ok: false, message: `Errore di salvataggio: ${out.error}` };
  if (where === 'github') { if (out.commit) headSha = out.commit; return { ok: true, message: `Salvato su GitHub: ${out.saved + out.removed} file${out.commit ? ` · commit ${String(out.commit).slice(0, 7)}` : ''}` }; }
  return { ok: true, message: `Salvato: ${out.saved} file${out.removed ? `, ${out.removed} rimossi` : ''}${out.backup ? ` · backup ${out.backup}` : ''}` };
}

/** Stessa regola di sync-assets: il ruolo si legge dall'ID. */
const anchorOf = (id: string) => (id.includes('.pose.') ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 });
const sizeOf = (file: Blob) => new Promise<{ width: number; height: number }>((ok) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { ok({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
  img.onerror = () => { ok({ width: 0, height: 0 }); URL.revokeObjectURL(url); };
  img.src = url;
});

/** Online: carica un file nell'archivio condiviso e lo registra come asset. Lo vedono tutti quelli che aprono lo Studio. */
export async function uploadShared(id: string, file: File): Promise<{ asset?: Asset; error?: string }> {
  if (where === 'github') {
    const audio = file.type.startsWith('audio/');
    const size = audio ? { width: 0, height: 0 } : await sizeOf(file);
    if (!audio && !size.width) return { error: 'Il file non è un’immagine leggibile.' };
    const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => ok(''); r.readAsDataURL(file); });
    try {
      const res = await fetch('/api/import', { method: 'POST', body: JSON.stringify({ from: 'file', id, name: file.name, data, ...size }) });
      const out = await res.json();
      if (!res.ok || !out.asset) return { error: out.error ?? 'Caricamento non riuscito' };
      if (out.commit) headSha = out.commit;
      return { asset: out.asset };
    } catch (e) { return { error: `Caricamento non riuscito: ${String((e as Error)?.message ?? e)}` }; }
  }
  const { db, assets } = await cloud();
  if (where !== 'shared' || !db) return { error: 'L’archivio condiviso non è raggiungibile: il caricamento funziona solo dalla pagina pubblicata, con l’accesso fatto.' };
  if (!assets) return { error: 'Non hai il permesso di caricare file: chiedi a chi possiede la pagina di aggiungerti come collaboratore.' };
  const audio = file.type.startsWith('audio/');
  if (!audio && !file.type.startsWith('image/')) return { error: 'Servono immagini (PNG, JPG, WebP, SVG) o audio.' };
  try {
    const size = audio ? { width: 0, height: 0 } : await sizeOf(file);
    if (!audio && !size.width) return { error: 'Il file non è un’immagine leggibile.' };
    const up = await assets.upload(file);
    const asset: Asset = { id, path: '', url: `/_blob/${up.id}`, kind: audio ? 'audio' : 'image', ...size, anchor: anchorOf(id), status: 'da-sistemare', source: { type: 'local', origin: `caricato nello Studio · ${file.name}` }, sha256: String(up.id) };
    await db.doc(`uploads/${id}`).set({ entry: JSON.stringify(asset), at: Date.now() });
    return { asset };
  } catch (e) { return { error: `Caricamento non riuscito: ${String((e as Error)?.message ?? e)}` }; }
}

/** Avvisa quando qualcun altro salva o carica: passa la funzione che, dai contenuti di partenza, dà quelli aggiornati. Restituisce la funzione per smettere di ascoltare. */
export async function watchShared(onChange: (apply: (base: Record<string, unknown>) => Record<string, unknown>) => void): Promise<() => void> {
  if (where === 'github') { // GitHub non avvisa: ogni tanto si chiede qual è l'ultimo commit del ramo
    const tick = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch('/api/head', { cache: 'no-store' }); if (!res.ok) return;
        const { sha } = await res.json(); if (!sha || sha === headSha) return;
        const fresh = await fromWorker(); if (fresh) onChange(() => fresh);
      } catch { /* si riprova al prossimo giro */ }
    };
    const timer = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick); // chi torna sulla scheda vede subito le novità
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }
  const { db } = await cloud(); if (where !== 'shared' || !db) return () => {};
  let files: FileDoc[] | null = null, uploads: UploadDoc[] | null = null, timer = 0;
  const fire = () => { clearTimeout(timer); timer = window.setTimeout(() => { const f = files, u = uploads; if (f && u) onChange((base) => mergeShared(base, f, u)); }, 700); };
  const a = db.collection('files').onSnapshot((s: any) => { files = s.docs.map((d: any) => d.data()); fire(); }, () => {});
  const b = db.collection('uploads').onSnapshot((s: any) => { uploads = s.docs.map((d: any) => d.data()); fire(); }, () => {});
  return () => { clearTimeout(timer); a?.(); b?.(); };
}

/** Torna ai contenuti originali (solo quando si lavora nel browser). */
export const resetDemo = () => { try { localStorage.removeItem(DEMO_KEY); } catch { /* ignora */ } };

/** Conferma prima di un'azione distruttiva. Nella pagina pubblicata i dialoghi del browser sono vietati: lì si procede, c'è «Annulla». */
export const sure = (message: string) => { if (DEMO) return true; try { return window.confirm(message); } catch { return true; } };
