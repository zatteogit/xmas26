import { describe, expect, it } from 'vitest';
import { fillNames, nameProblems } from '../../src/content/links';

const characters = { matteo: { name: 'Matteo' }, daniele: { name: 'Daniele' } };

describe('testi collegati: «{nome}»', () => {
  it('prende il nome del personaggio indicato nello stesso oggetto, anche dentro gli elenchi', () => {
    const doc = { keeper: 'matteo', title: 'Garage di {nome}', quests: [{ character: 'daniele', label: '{nome} ti sfida' }] };
    expect(fillNames(doc, characters)).toEqual({ keeper: 'matteo', title: 'Garage di Matteo', quests: [{ character: 'daniele', label: 'Daniele ti sfida' }] });
    expect(doc.title).toBe('Garage di {nome}'); // l'originale non si tocca
  });
  it('lascia stare i segnaposto dell’interfaccia (sotto «ui») e segnala «{nome}» senza personaggio', () => {
    const doc = { ui: { hud: { quest: '{nome} ti aspetta' } }, title: 'Di {nome}' };
    const problems: string[] = [];
    expect(fillNames(doc, characters, problems)).toEqual(doc);
    expect(problems).toEqual(['title: «{nome}» ma qui non è indicato nessun personaggio']);
    expect(nameProblems({ characters, shops: { x: doc } } as any)).toHaveLength(1);
  });
});
