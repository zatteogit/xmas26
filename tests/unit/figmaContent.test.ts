import { describe, expect, it } from 'vitest';
import { EMPTY, apply, entries, figmaText, fingerprint, parsePointer, parseSequence, sequenceText, toHex } from '../../src/figma/contentMap';

const quiz = () => ({ id: 'q', title: 'Prova', passAt: 2, questions: [{ text: 'Uno\ndue', asset: 'img.x', options: [{ text: 'Sì', correct: true }, { text: '', correct: false }] }] });

describe('ponte contenuti ↔ Figma', () => {
  it('espone testi, numeri e interruttori con un puntatore per campo, non i riferimenti', () => {
    const es = entries('quizzes', 'q', quiz()), byPointer = Object.fromEntries(es.map((e) => [e.pointer, e.value]));
    expect(byPointer['@quizzes/q#questions.0.text']).toBe('Uno ↵ due');
    expect(byPointer['@quizzes/q#questions.0.options.0.correct']).toBe('sì');
    expect(byPointer['@quizzes/q#questions.0.options.1.text']).toBe(EMPTY);
    expect(byPointer['@quizzes/q#passAt']).toBe('2');
    expect(Object.keys(byPointer).some((p) => p.endsWith('asset') || p.endsWith('#id'))).toBe(false);
    expect(figmaText('Uno ↵ due')).toBe('Uno\ndue');
  });
  it('riporta le modifiche rispettando il tipo del campo', () => {
    const d = quiz();
    expect(apply(d, 'questions.0.text', 'Tre\nquattro')).toEqual({ changed: true });
    expect(apply(d, 'passAt', '3')).toEqual({ changed: true });
    expect(apply(d, 'questions.0.options.1.correct', 'Sì')).toEqual({ changed: true });
    expect(apply(d, 'questions.0.options.0.text', EMPTY)).toEqual({ changed: true });
    expect(d.questions[0].text).toBe('Tre\nquattro'); expect(d.passAt).toBe(3);
    expect(d.questions[0].options[1].correct).toBe(true); expect(d.questions[0].options[0].text).toBe('');
    expect(apply(d, 'passAt', '3').changed).toBe(false);
  });
  it('rifiuta ciò che non si può applicare, senza toccare il documento', () => {
    const d = quiz();
    expect(apply(d, 'passAt', 'tanti').error).toMatch(/numero/);
    expect(apply(d, 'questions.0.options.0.correct', 'forse').error).toMatch(/sì\/no/);
    expect(apply(d, 'questions.7.text', 'x').error).toBeTruthy();
    expect(apply(d, 'inventato', 'x').error).toBeTruthy();
    expect(d).toEqual(quiz());
  });
  it('legge la scaletta riga per riga e ignora i titoli', () => {
    const t = sequenceText(['a', 'b'], { a: 'Uno — con trattino', b: 'Due' });
    expect(parseSequence(t)).toEqual(['a', 'b']);
    expect(parseSequence('b — Due\n\na — rinominata')).toEqual(['b', 'a']);
  });
  it('puntatori, impronte e colori', () => {
    expect(parsePointer('@quizzes/copy-prova#questions.0.text')).toEqual({ collection: 'quizzes', id: 'copy-prova', path: 'questions.0.text' });
    expect(parsePointer('@game#ui.start')).toEqual({ collection: 'game', id: '', path: 'ui.start' });
    expect(parsePointer('etichetta')).toBeNull();
    expect(fingerprint('@a#b', 'testo')).toMatch(/^[0-9a-f]{8}$/);
    expect(fingerprint('@a#b', 'testo')).not.toBe(fingerprint('@a#b', 'testo.'));
    expect(toHex({ r: 1, g: 0.2392156862745098, b: 0.5058823529411764 })).toBe('#ff3d81');
  });
});
