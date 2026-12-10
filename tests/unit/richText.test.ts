import { describe, expect, it } from 'vitest';
import { parseRich, plainText, runs, typeTimes } from '../../src/gameplay/richText';

describe('testo dei dialoghi', () => {
  it('toglie i segni e tiene lo stile', () => {
    expect(plainText('Ha detto *A.I.*, _credo_. ~Boh~')).toBe('Ha detto A.I., credo. Boh');
    expect(parseRich('a *b* c').map((g) => g.kind)).toEqual(['', '', 'hl', '', '']);
  });
  it('lascia stare gli asterischi spaiati', () => expect(plainText('3 * 2 = 6')).toBe('3 * 2 = 6'));
  it('fa una pausa dopo il punto', () => {
    const t = typeTimes(parseRich('Sì. No'), 50, 200);
    expect(t[4] - t[3]).toBe(20); expect(t[3] - t[2]).toBe(220);
  });
  it('nasconde quello che non è ancora scritto', () => {
    const r = runs(parseRich('ab *cd*'), 3);
    expect(r.map((x) => [x.text, x.hidden])).toEqual([['ab ', false], ['cd', true]]);
  });
});
