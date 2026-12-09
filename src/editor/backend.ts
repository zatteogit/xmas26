// Dove lo Studio legge e scrive. In locale: il dev server (file in content/). Online (build «demo»): solo il browser.
export const DEMO = import.meta.env.MODE === 'demo';
const DEMO_KEY = 'xmas26.studio.demo';
type Files = Record<string, string>;

/** Contenuti come mappa percorso → JSON già interpretato. */
export async function loadContent(): Promise<Record<string, unknown>> {
  if (!DEMO) return (await fetch('/api/content')).json();
  const bundled = (await import('./demo-content')).default;
  try {
    const saved: Files | null = JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null');
    if (saved) return { ...Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.parse(v)])), 'assets.manifest.json': bundled['/content/assets.manifest.json'] };
  } catch { /* niente di salvato */ }
  return bundled;
}

export async function saveContent(all: Files, write: Files, remove: string[]): Promise<{ ok: boolean; message: string }> {
  if (DEMO) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(all)); } catch { return { ok: false, message: 'Questo browser non permette di salvare.' }; }
    return { ok: true, message: 'Salvato solo in questo browser: è la versione di prova, il repository non cambia' };
  }
  const res = await fetch('/api/save', { method: 'POST', body: JSON.stringify({ write, remove }) });
  const out = await res.json();
  if (!res.ok) return { ok: false, message: `Errore di salvataggio: ${out.error}` };
  return { ok: true, message: `Salvato: ${out.saved} file${out.removed ? `, ${out.removed} rimossi` : ''}${out.backup ? ` · backup ${out.backup}` : ''}` };
}

/** Torna ai contenuti originali della versione di prova. */
export const resetDemo = () => { try { localStorage.removeItem(DEMO_KEY); } catch { /* ignora */ } };
