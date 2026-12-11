// npm run validate — schemi, riferimenti, grafo, asset e budget.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { buildProject } from '../src/content/project';
import { pathDurations, validateProject } from '../src/content/validate';

const ROOT = path.resolve(import.meta.dirname, '..');
export function readContent(dir = path.join(ROOT, 'content')) {
  const files: Record<string, unknown> = {};
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json')) files[path.relative(dir, p).replaceAll('\\', '/')] = JSON.parse(readFileSync(p, 'utf8'));
  } };
  walk(dir); return files;
}

const { project, issues } = buildProject(readContent());
if (!issues.some((i) => i.level === 'error')) issues.push(...validateProject(project));
for (const a of Object.values(project.manifest.assets))
  if (!existsSync(path.join(ROOT, 'assets/game', a.path))) issues.push({ level: 'error', file: 'assets.manifest.json', message: `File mancante: assets/game/${a.path} (esegui npm run sync:assets)` });

for (const i of issues) console.log(`${i.level === 'error' ? '✖' : '⚠'} ${i.file} — ${i.message}`);
const errors = issues.filter((i) => i.level === 'error').length;
const d = project.game ? pathDurations(project) : { nominal: 0, max: 0 };
console.log(`\n${errors} errori, ${issues.length - errors} avvisi · percorso nominale ${d.nominal}s, massimo ${d.max}s (budget ${project.game?.budget.nominalSec}/${project.game?.budget.maxSec}s)`);
process.exit(errors ? 1 : 0);
