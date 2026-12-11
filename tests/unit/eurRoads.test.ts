import { describe, expect, it } from 'vitest';
import { eurDirections, eurWrongWay } from '../../src/gameplay/eurRoads';
import { poseOnRoute } from '../../src/gameplay/route';
import { crossingYield } from '../../src/gameplay/traffic';
import copy from '../../content/routes/eur-copy.json';
import design from '../../content/routes/eur-design.json';
import social from '../../content/routes/eur-social.json';
import analytics from '../../content/routes/eur-analytics.json';

describe('sensi di marcia dell’EUR', () => {
  it('distingue la corsia opposta dal senso vietato di una carreggiata', () => {
    expect(eurWrongWay(908.36635, 757.51421, 1.94447)).toBeUndefined();
    expect(eurWrongWay(908.36635, 757.51421, 1.94447 + Math.PI)).toBe('opposing');
    expect(eurWrongWay(904.5534, 414.476, -1.194412)).toBeUndefined();
    expect(eurWrongWay(904.5534, 414.476, -1.194412 + Math.PI)).toBe('oneway');
  });

  it.each([copy, design, social, analytics])('trova un percorso orientato per $id', ({ points }) => {
    const scale = 5.5;
    const world = (p: { x: number; y: number }) => ({ x: p.x * scale, y: p.y * scale });
    const trip = eurDirections(world(points[0]), world(points.at(-1)!), scale);
    expect(trip?.length).toBeGreaterThan(100);
    for (let i = 0; i < 250; i++) {
      const pose = poseOnRoute(trip!.points, i / 250);
      expect(eurWrongWay(pose.x / scale, pose.y / scale, pose.angle)).toBeUndefined();
    }
  });

  it('fa cedere il passo a chi ha un veicolo in arrivo da destra', () => {
    const straight = { x: 0, y: 0, dx: 1, dy: 0, speed: 10 };
    const fromRight = { x: 10, y: 10, dx: 0, dy: -1, speed: 10 };
    expect(crossingYield(straight, fromRight, 4)).toBe(10);
    expect(crossingYield(fromRight, straight, 4)).toBeUndefined();
  });
});
