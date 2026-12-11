import { z } from 'zod';
import { COLLECTION_NAMES, type Project } from '../../schemas';
import { buildProject, projectToFiles } from '../content/project';
import { validateProject } from '../content/validate';
import { diffFiles } from './store';

const change = z.object({ path: z.string(), before: z.string().nullable(), after: z.string().nullable() });
const transfer = z.object({ format: z.literal('xmas26-studio'), version: z.literal(1), changes: z.array(change).max(2000) });
const permitted = (path: string) => {
  if (path === 'game.json') return true;
  const match = /^([a-z]+)\/[a-z0-9][a-z0-9._-]*\.json$/.exec(path);
  return match && (COLLECTION_NAMES as readonly string[]).includes(match[1]);
};

export function exportChanges(base: Record<string, string>, project: Project) {
  const { write, remove } = diffFiles(base, projectToFiles(project));
  return JSON.stringify(transfer.parse({
    format: 'xmas26-studio', version: 1,
    changes: [
      ...Object.entries(write).map(([path, after]) => ({ path, before: base[path] ?? null, after })),
      ...remove.map(path => ({ path, before: base[path], after: null })),
    ],
  }), null, 2);
}

export function importChanges(text: string, project: Project): Project {
  const packet = transfer.safeParse(JSON.parse(text));
  if (!packet.success) throw new Error('Il file non è un pacchetto di modifiche di Xmas26 Studio.');
  const current = projectToFiles(project);
  const seen = new Set<string>();
  const conflicts: string[] = [];
  for (const { path, before, after } of packet.data.changes) {
    if (!permitted(path) || seen.has(path)) throw new Error(`Voce non valida: ${path}`);
    seen.add(path);
    const existing = current[path] ?? null;
    if (existing === after) continue;
    if (existing !== before) { conflicts.push(path); continue; }
    if (after === null) delete current[path];
    else current[path] = after;
  }
  if (conflicts.length) throw new Error(`Questi documenti sono cambiati dopo l’esportazione: ${conflicts.join(', ')}.`);
  const files = Object.fromEntries(Object.entries(current).map(([path, raw]) => [path, JSON.parse(raw)]));
  const built = buildProject({ ...files, 'assets.manifest.json': project.manifest });
  const errors = [...built.issues, ...(built.issues.length ? [] : validateProject(built.project))].filter(issue => issue.level === 'error');
  if (errors.length) throw new Error(`${errors[0].file} · ${errors[0].message}`);
  return built.project;
}

export function downloadChanges(base: Record<string, string>, project: Project) {
  const url = URL.createObjectURL(new Blob([exportChanges(base, project)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'xmas26-modifiche.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
