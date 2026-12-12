import { describe, expect, it } from 'vitest';
import { COLLECTIONS, Game } from '../../schemas';
import { applyDump } from '../../src/figma/applyDump';
import { missingSlots, SLOTS, slotsOf } from '../../src/content/templates';
import { slotStyle, uiPlace } from '../../src/render/slots';
import { loadBag } from '../../scripts/figma/lib';
import { buildProject } from '../../src/content/project';
import { validateProject } from '../../src/content/validate';
import { readContent } from '../helpers';

const parse = (c: string, d: unknown) => (c === 'game' ? Game : (COLLECTIONS as Record<string, { schema: { parse: (d: unknown) => any } }>)[c].schema).parse(d);
const project = () => buildProject(readContent()).project;

describe('modelli delle schermate VS e quiz', () => {
  it('il gioco ha i due modelli, con tutti i posti', () => {
    const p = project();
    for (const kind of Object.keys(SLOTS) as (keyof typeof SLOTS)[]) {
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

describe('modello dell’interfaccia: barra, fumetto, premio, sottotitoli', () => {
  it('con i valori di partenza i pezzi stanno dove li mette il foglio di stile', () => {
    const p = project();
    // i valori di partenza della barra (il contenuto si può spostare da Figma: qui conta il calcolo, non il contenuto di oggi)
    Object.assign(p.layouts['modello-interfaccia'].elements.find((e) => e.id === 'barra')!, { x: 1820, y: 24, width: 766, height: 57 });
    expect(uiPlace(p, 'fumetto')).toEqual({ left: 260, width: 1400, bottom: 42 });
    expect(uiPlace(p, 'sottotitoli')).toEqual({ left: 960, bottom: 60, maxWidth: 1500 });
    expect(uiPlace(p, 'premio')).toEqual({ left: 960, top: 540, width: 900 });
    expect(uiPlace(p, 'barra')).toEqual({ right: 100, top: 24 });
  });

  it('spostare o allargare il posto in Figma sposta il pezzo nel gioco; senza modello vale il foglio di stile', () => {
    const p = project(), el = p.layouts['modello-interfaccia'].elements.find((e) => e.id === 'fumetto')!;
    Object.assign(el, { x: 100, y: 900, width: 1000, opacity: 0.8 });
    expect(uiPlace(p, 'fumetto')).toEqual({ left: 100, width: 1000, bottom: 180, opacity: 0.8 });
    p.game.trials.templates.interface = undefined;
    expect(uiPlace(p, 'fumetto')).toBeUndefined();
  });
});

describe('modelli di negozio, autoradio, tributo, schermata iniziale e fine', () => {
  it('con i valori di partenza i pezzi stanno dove li mette il foglio di stile', () => {
    const p = project();
    expect(uiPlace(p, 'insegna', 'shop')).toEqual({ left: 0, top: 96 });
    expect(uiPlace(p, 'portafoglio', 'shop')).toEqual({ right: 80, top: 104 });
    expect(uiPlace(p, 'vetrina', 'shop')).toEqual({ left: 0, top: 200, width: 600, height: 880, right: 'auto', bottom: 'auto' });
    expect(uiPlace(p, 'scaffale', 'shop')).toEqual({ left: 650, top: 210, width: 700, height: 780, right: 'auto', bottom: 'auto' });
    expect(uiPlace(p, 'scheda', 'shop')).toEqual({ left: 1390, top: 290, width: 460, height: 690, right: 'auto', bottom: 'auto' });
    expect(uiPlace(p, 'comandi', 'shop')).toEqual({ left: 650, right: 'auto', width: 700, bottom: 22 });
    expect(uiPlace(p, 'uscita', 'shop')).toEqual({ '--uscita-r': '70px', '--uscita-b': '22px' });
    expect(uiPlace(p, 'console', 'radio')).toEqual({ left: 960, top: 497, width: 618 });
    expect(uiPlace(p, 'comandi', 'radio')).toEqual({ left: 960, top: 756, width: 618 });
    expect(uiPlace(p, 'scheda', 'gallery')).toEqual({ left: 160, top: 160, width: 1600, height: 760, right: 'auto', bottom: 'auto' });
    expect(uiPlace(p, 'navigazione', 'gallery')).toEqual({ left: 960, bottom: 70 });
    expect(uiPlace(p, 'avanzamento', 'gallery')).toEqual({ left: 0, top: 1072, width: 1920, height: 8, right: 'auto', bottom: 'auto' });    expect(uiPlace(p, 'titolo', 'title')).toEqual({ left: 160, top: 254, width: 1600 });
    expect(uiPlace(p, 'sottotitolo', 'title')).toEqual({ left: 160, top: 505, width: 1600 });
    expect(uiPlace(p, 'pulsanti', 'title')).toEqual({ left: 160, top: 612, width: 1600 });
    expect(uiPlace(p, 'tasti', 'title')).toEqual({ left: 960, top: 744, width: 'max-content', maxWidth: 1600, transform: 'translateX(-50%)' });
    expect(uiPlace(p, 'ricomincia', 'end')).toEqual({ left: 660, right: 'auto', width: 600, bottom: 140 });
  });

  it('da Figma rientra lo spostamento di un pezzo, e il gioco lo segue', () => {
    const bag = loadBag();
    const r = applyDump(bag, { scenes: [{ layout: 'modello-negozio', element: 'scheda', set: { x: 1300, y: 250, width: 520 } }] }, parse);
    expect(r.problems).toEqual([]);
    const files = readContent() as any, key = Object.keys(files).find((k) => k.endsWith('modello-negozio.json'))!;
    files[key] = bag.layouts['modello-negozio'];
    const p = buildProject(files).project;
    expect(uiPlace(p, 'scheda', 'shop')).toMatchObject({ left: 1300, top: 250, width: 520 });
    p.game.trials.templates.shop = undefined;
    expect(uiPlace(p, 'scheda', 'shop')).toBeUndefined();
  });
});
