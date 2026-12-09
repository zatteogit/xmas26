/** Stato dello Studio. Il documento è lo stesso Project del gioco; qui si aggiungono solo selezione, cronologia e salvataggio. */
import { create } from 'zustand';
import { COLLECTION_NAMES, type CollectionName, type Project } from '../../schemas';
import { buildProject, projectToFiles, type Issue } from '../content/project';
import { validateProject } from '../content/validate';

export type Selection = { nodeId?: string; elementId?: string; clipId?: string; game?: boolean; doc?: { collection: CollectionName; id: string } };
type Studio = {
  project: Project | null;
  disk: Record<string, string>; // testo dei file come sono su disco
  past: Project[]; future: Project[]; mergeKey?: string;
  sel: Selection; t: number; playing: boolean; preview: boolean; draft: Record<string, string> | null; status: string;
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
const LIMIT = 200;
const toProject = (files: Record<string, string>, manifest: unknown) =>
  buildProject({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, JSON.parse(v)])), 'assets.manifest.json': manifest }).project;

export const useStudio = create<Studio>((set, get) => ({
  project: null, disk: {}, past: [], future: [], sel: {}, t: 0, playing: false, preview: false, draft: null, status: '',
  async load() {
    const raw = await (await fetch('/api/content')).json();
    const { project } = buildProject(raw);
    const disk = projectToFiles(project);
    let draft: Record<string, string> | null = null;
    try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'); if (d && JSON.stringify(d) !== JSON.stringify(disk)) draft = d; } catch { /* nessuna bozza */ }
    const keep = get().sel.nodeId && project.nodes[get().sel.nodeId!] ? get().sel : { nodeId: project.game.sequence[0] };
    set({ project, disk, past: [], future: [], draft, sel: keep, status: '' });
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
    const { write, remove } = diffFiles(s.disk, projectToFiles(s.project));
    const res = await fetch('/api/save', { method: 'POST', body: JSON.stringify({ write, remove }) });
    const out = await res.json();
    if (!res.ok) { set({ status: `Errore di salvataggio: ${out.error}` }); return; }
    localStorage.removeItem(DRAFT_KEY);
    set({ disk: projectToFiles(s.project), draft: null, status: `Salvato: ${out.saved} file${out.removed ? `, ${out.removed} rimossi` : ''}${out.backup ? ` · backup ${out.backup}` : ''}` });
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
