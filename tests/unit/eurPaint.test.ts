import { describe, expect, it } from 'vitest';
import { eurCrossings, paintAtCrossing } from '../../src/gameplay/eurPaint';
import { roadContact } from '../../src/gameplay/roadContact';

describe('sagome e segnaletica EUR', () => {
  it('neutralizza le sovrapposizioni delle zebre e riserva lo spazio per la vernice', () => {
    expect(eurCrossings.length).toBeGreaterThan(300);
    expect(eurCrossings.every((a, i) => eurCrossings.slice(0, i).every(b => !roadContact(a, b)))).toBe(true);
    expect(eurCrossings.every(p => paintAtCrossing(p.x, p.y))).toBe(true);
  });

  it('distingue due veicoli affiancati dal contatto tra muso e fiancata', () => {
    const car = { x: 0, y: 0, heading: 0, length: 10, width: 4.5 };
    const bus = { x: 15, y: 7, heading: Math.PI / 2, length: 37, width: 8.5 };
    expect(roadContact(car, { ...car, y: 6 })).toBeUndefined();
    expect(roadContact(car, bus)).toBeUndefined();
    const impact = roadContact({ ...car, x: 7 }, bus);
    expect(impact?.nx).toBeLessThan(-.9);
    expect(impact?.depth).toBeGreaterThan(0);
  });
});
