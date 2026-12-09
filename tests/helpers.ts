import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const CONTENT = path.resolve(import.meta.dirname, '../content');
export function readContent(dir = CONTENT) {
  const files: Record<string, unknown> = {};
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json')) files[path.relative(dir, p).replaceAll('\\', '/')] = JSON.parse(readFileSync(p, 'utf8'));
  } };
  walk(dir); return files;
}
