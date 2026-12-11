/** Stato dello Studio. Il documento è lo stesso Project del gioco; qui si aggiungono solo selezione, cronologia e salvataggio. */
import { create } from 'zustand';
import { loadContent, saveContent, storage, watchShared, type Where } from './backend';
import { COLLECTION_NAMES, type CollectionName, type Project } from '../../schemas';
import { buildProject, projectToFiles, type Issue } from '../content/project';
import { validateProject } from '../content/validate';

export type Selection = { nodeId?: string; elementId?: string; clipId?: string; assetId?: string; game?: boolean; doc?: { collection: CollectionName; id: string } };
type Studio = {
  project: Project | null;
  disk: Record<string, string>; // testo dei file come sono su disco
  past: Project[]; future: Project[]; mergeKey?: string;
  sel: Selection; t: number; playing: boolean; preview: boolean; tryTrial?: string; draft: Record<string, string> | null; status: string;
  where: Where; remote: boolean; // dove si salva; «remote» = qualcun altro ha salvato mentre qui ci sono modifiche aperte
  load: () => Promise<void>;
  commit: (next: Project, mergeKey?: string) => void;
  endMerge: () => void;
  undo: () => void; redo: () => void;
  select: (sel: Selection) => void;
  set: (patch: Partial<Studio>) => void;
  save: () => Promise<void>;
  restoreDraft: () => void; discardDraft: () => void;
};

const DRAFT_KEY = 'xmas26.studio.draft';
let watching = false;
const LIMIT = 200;
const toProject = (files: Record<string, string>, manifest: unknown) =>
  buildProject({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v)])), 'assets.manifest.json': manifest }).project;

export const useStudio = create<Studio>((set, get) => ({
  project: null, disk: {}, past: [], future: [], sel: {}, t: 0, playing: false, preview: false, draft: null, status: '', where: storage(), remote: false,
  async load() {
    const raw = await loadContent();
    const { project } = buildProject(raw);
    const disk = projectToFiles(project);
    let draft: Record<string, string> | null = null;
    try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'); if (d && JSON.stringify(d) !== JSON.stringify(disk)) draft = d; } catch { /* nessuna bozza */ }
    const requested = new URLSearchParams(location.search).get('scene');
    const keep = get().sel.nodeId && project.nodes[get().sel.nodeId!] ? get().sel
      : { nodeId: requested && project.nodes[requested] ? requested : project.game.sequence[0] };
    set({ project, disk, past: [], future: [], draft, sel: keep, status: '', where: storage(), remote: false });
    if (!watching) { watching = true; void watchShared((apply) => {
      const s = get(); if (!s.project) return;
      // Stesso punto di partenza di chi ha salvato: i contenuti su disco di questa sessione più i documenti condivisi.
      const base = { ...Object.fromEntries(Object.entries(s.disk).map(([k, v]) => [k, JSON.parse(v)])), 'assets.manifest.json': s.project.manifest };
      const merged = apply(base); const built = buildProject(merged).project; const theirs = projectToFiles(built);
      const manifest = built.manifest; const same = JSON.stringify(theirs) === JSON.stringify(s.disk);
      if (same) { if (JSON.stringify(manifest) !== JSON.stringify(s.project.manifest)) set({ project: { ...s.project, manifest }, status: 'Nuovi asset caricati da qualcun altro' }); return; }
      const dirty = JSON.stringify(projectToFiles(s.project)) !== JSON.stringify(s.disk);
      if (dirty) set({ remote: true, project: { ...s.project, manifest }, status: 'Qualcun altro ha salvato: «Ricarica» per vedere le sue modifiche (le tue non salvate andrebbero perse)' });
      else set({ project: built, disk: theirs, past: [], future: [], status: 'Aggiornato: qualcun altro ha salvato' });
    }); }
  },
  commit(next, mergeKey) {
    const s = get(); if (!s.project || next === s.project) return;
    // Un trascinamento è una sola voce di cronologia: stessa mergeKey → si sostituisce l'ultimo stato.
    const merging = mergeKey !== undefined && mergeKey === s.mergeKey;
    set({ project: next, past: merging ? s.past : [...s.past, s.project].slice(-LIMIT), future: [], mergeKey });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(projectToFiles(next))); } catch { /* bozza non salvabile */ }
  },
  endMerge: () => set({ mergeKey: undefined }),
  undo() { const s = get(); const prev = s.past.at(-1); if (prev && s.project) set({ project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], mergeKey: undefined }); },
  redo() { const s = get(); const next = s.future[0]; if (next && s.project) set({ project: next, past: [...s.past, s.project], future: s.future.slice(1), mergeKey: undefined }); },
  select: (sel) => set({ sel }),
  set: (patch) => set(patch),
  async save() {
    const s = get(); if (!s.project) return;
    const all = projectToFiles(s.project); const { write, remove } = diffFiles(s.disk, all);
    const out = await saveContent(all, write, remove);
    if (!out.ok) { set({ status: out.message }); return; }
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignora */ }
    set({ disk: all, draft: null, status: out.message, remote: false });
  },
  restoreDraft() { const s = get(); if (s.draft && s.project) { get().commit(toProject(s.draft, s.project.manifest)); set({ draft: null }); } },
  discardDraft() { localStorage.removeItem(DRAFT_KEY); set({ draft: null }); },
}));

export function diffFiles(disk: Record<string, string>, now: Record<string, string>) {
  const write: Record<string, string> = {};
  for (const [f, text] of Object.entries(now)) if (disk[f] !== text) write[f] = text;
  return { write, remove: Object.keys(disk).filter((f) => !(f in now)) };
}

/** Errori di schema + validazione semantica del documento in modifica. */
export function issuesOf(project: Project): Issue[] {
  const files = Object.fromEntries(Object.entries(projectToFiles(project)).map(([k, v]) => [k, JSON.parse(v)]));
  const built = buildProject({ ...files, 'assets.manifest.json': project.manifest });
  return built.issues.length ? built.issues : validateProject(built.project);
}

/* ---- Modifiche immutabili al documento ---- */
export const setDoc = <C extends CollectionName>(p: Project, c: C, doc: Project[C][string]): Project => ({ ...p, [c]: { ...p[c], [doc.id]: doc } });
export const removeDoc = (p: Project, c: CollectionName, id: string): Project => { const next = { ...(p[c] as Record<string, unknown>) }; delete next[id]; return { ...p, [c]: next } as Project; };
export const newId = (prefix: string, taken: Iterable<string>) => { const set = new Set(taken); let i = 1; while (set.has(`${prefix}-${i}`)) i++; return `${prefix}-${i}`; };

/** Dove è usato un ID (per avvisare prima di eliminare). */
export function usagesOf(p: Project, id: string, skip?: { collection: CollectionName; id: string }): string[] {
  const out: string[] = []; const needle = JSON.stringify(id);
  for (const c of COLLECTION_NAMES) for (const doc of Object.values(p[c] as Record<string, { id: string }>)) {
    if (skip && skip.collection === c && skip.id === doc.id) continue;
    const { id: _own, ...rest } = doc as any;
    if (JSON.stringify(rest).includes(needle)) out.push(`${c}/${doc.id}`);
  }
  if (p.game.sequence.includes(id)) out.push('game.json');
  return out;
}
