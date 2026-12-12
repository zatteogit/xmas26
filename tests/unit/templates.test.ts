import { describe, expect, it } from 'vitest';
import { COLLECTIONS, Game } from '../../schemas';
import { applyDump } from '../../src/figma/applyDump';
import { missingSlots, SLOTS, slotsOf } from '../../src/content/templates';
import { slotStyle } from '../../src/render/slots';
import { loadBag } from '../../scripts/figma/lib';
import { buildProject } from '../../src/content/project';
import { validateProject } from '../../src/content/validate';
import { readContent } from '../helpers';

const parse = (c: string, d: unknown) => (c === 'game' ? Game : (COLLECTIONS as Record<string, { schema: { parse: (d: unknown) => any } }>)[c].schema).parse(d);
const project = () => buildProject(readContent()).project;

describe('modelli delle schermate VS e quiz', () => {
  it('il gioco ha i due modelli, con tutti i posti', () => {
    const p = project();
    for (const kind of ['versus', 'questions'] as const) {
      const slots = slotsOf(p, kind)!;
      expect(slots).toBeDefined();
      expect(Object.keys(slots)).toEqual(expect.arrayContaining([...SLOTS[kind]]));
      expect(missingSlots(p, kind)).toEqual([]);
    }
  });

  it('un posto è il riquadro dell’elemento, con l’aggancio, il corpo e il colore solo per i testi', () => {
    const p = project(), name = slotsOf(p, 'versus')!['nome-sfidante']!;
    const st = slotStyle({ ...name, color: '#ff0000' });
    expect(st.left).toBe(name.x - name.width / 2);
    expect(st.top).toBe(name.y - name.height); // aggancio in basso
    expect(st.fontSize).toBe(name.fontSize);
    expect(st.color).toBe('#ff0000');
    expect(slotStyle({ ...slotsOf(p, 'questions')!.risposte!, color: '#ff0000' }).color).toBeUndefined();
  });

  it('la validazione segnala un posto mancante', () => {
    const files = readContent() as any, key = Object.keys(files).find((k) => k.endsWith('modello-quiz.json'))!;
    files[key] = { ...files[key], elements: files[key].elements.filter((e: any) => e.id !== 'verdetto') };
    const issues = validateProject(buildProject(files).project);
    expect(issues.some((i) => i.level === 'error' && /verdetto/.test(i.message))).toBe(true);
  });

  it('da Figma rientrano posizione, misure e corpo del testo di un posto', () => {
    const bag = loadBag();
    const r = applyDump(bag, { scenes: [{ layout: 'modello-vs', element: 'titolo', set: { y: 300, height: 140, fontSize: 110 } }] }, parse);
    const el = bag.layouts['modello-vs'].elements.find((e: any) => e.id === 'titolo');
    expect(r.problems).toEqual([]);
    expect([el.y, el.height, el.fontSize]).toEqual([300, 140, 110]);
    expect(() => parse('layouts', bag.layouts['modello-vs'])).not.toThrow();
  });
});
