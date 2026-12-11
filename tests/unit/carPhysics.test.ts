import { describe, expect, it } from 'vitest';
import { carMotion, createCarDynamics } from '../../src/gameplay/carPhysics';

const setup = { speedScale: 1, topSpeed: 660, acceleration: 1, steering: 1, grip: 1, offroad: .65 };
const worldPerMetre = 5.5 / 1.6;
const classicSetup = { ...setup, classic: true, speedScale: .6, topSpeed: 94 / 3.6 * worldPerMetre / .6 };
const classicChassis = {
  length: 2.97 * worldPerMetre / 60,
  width: 1.32 * worldPerMetre / 60,
  wheelbase: 1.84 * worldPerMetre / 60,
};
const run = (speed: number, steer: number, gas: number, brake: number, handbrake: boolean, asphalt: number, seconds: number, sideways = 0) => {
  const car = { ...carMotion(), heading: 0, vx: speed, vy: sideways };
  const step = createCarDynamics();
  for (let t = 0; t < seconds * 120; t++) step(car, { steer, gas, brake, handbrake }, setup, { front: asphalt, rear: asphalt }, 1 / 120);
  return car;
};

describe('guida a due assi', () => {
  it('limita lo sterzo quando aumenta la velocità', () => {
    const slow = run(170, 1, 0, 0, false, 1, .2);
    const fast = run(590, 1, 0, 0, false, 1, .2);
    expect(fast.steerAngle).toBeLessThan(slow.steerAngle);
  });

  it('perde velocità e aderenza fuori strada', () => {
    const road = run(550, .8, 1, 0, false, 1, .3);
    const grass = run(550, .8, 1, 0, false, 0, .3);
    expect(Math.hypot(grass.vx, grass.vy)).toBeLessThan(Math.hypot(road.vx, road.vy));
    const gripRoad = run(250, 0, 0, 0, false, 1, .10, 140);
    const gripGrass = run(250, 0, 0, 0, false, 0, .10, 140);
    expect(gripGrass.slip).toBeGreaterThan(gripRoad.slip);
  });

  it('consente di far ruotare il posteriore usando il freno a mano', () => {
    const road = run(380, 1, 0, 0, false, 1, .24);
    const slide = run(380, 1, 0, 0, true, 1, .24);
    expect(slide.heading).toBeGreaterThan(road.heading);
    expect(slide.slip).toBeGreaterThan(road.slip);
  });

  it('mantiene la ripresa della 500 F di serie e rende misurabile il carburatore', () => {
    const timeToSpeed = (target: number, acceleration: number, limit: number) => {
      const car = { ...carMotion(), heading: 0, vx: 0, vy: 0 };
      const simulate = createCarDynamics(classicChassis);
      for (let frame = 1; frame <= limit * 120; frame++) {
        simulate(car, { steer: 0, gas: 1, brake: 0, handbrake: false }, { ...classicSetup, acceleration }, { front: 1, rear: 1 }, 1 / 120);
        if (car.vx * 3.6 / worldPerMetre >= target) return frame / 120;
      }
      return Infinity;
    };
    const stock40 = timeToSpeed(40, 1, 15);
    expect(stock40).toBeGreaterThan(7.5);
    expect(stock40).toBeLessThan(9);
    expect(timeToSpeed(40, 1.12, 15)).toBeLessThan(stock40 - .6);
    const stock80 = timeToSpeed(80, 1, 35);
    expect(stock80).toBeGreaterThan(26);
    expect(stock80).toBeLessThan(31);
  });

  it('permette di impostare la curva a bassa velocità senza diventare brusca in velocità', () => {
    const turn = (kmh: number, steer: number) => {
      const car = { ...carMotion(), heading: 0, vx: kmh / 3.6 * worldPerMetre, vy: 0 };
      const simulate = createCarDynamics(classicChassis);
      for (let frame = 0; frame < 120; frame++) {
        simulate(car, { steer, gas: 1, brake: 0, handbrake: false }, classicSetup, { front: 1, rear: 1 }, 1 / 120);
      }
      return car.heading * 180 / Math.PI;
    };
    const lowSpeedTurn = turn(20, 1);
    expect(lowSpeedTurn).toBeGreaterThan(40);
    expect(lowSpeedTurn).toBeLessThan(75);
    expect(turn(20, -1)).toBeCloseTo(-lowSpeedTurn);
    expect(turn(75, 1)).toBeLessThan(lowSpeedTurn * .75);
  });

  it('distingue la frenata della 500 dalla richiesta di retromarcia', () => {
    const car = { ...carMotion(), heading: 0, vx: 25 / 3.6 * worldPerMetre, vy: 0 };
    const simulate = createCarDynamics(classicChassis);
    const brake = () => simulate(car, { steer: 0, gas: 0, brake: 1, handbrake: false }, classicSetup, { front: 1, rear: 1 }, 1 / 120);
    for (let frame = 0; frame < 90; frame++) brake();
    expect(car.vx).toBeCloseTo(0);
    for (let frame = 0; frame < 60; frame++) brake();
    expect(car.vx).toBeLessThan(-2);
  });

  it('frena prima di innestare la retromarcia', () => {
    const stopped = run(120, 0, 0, 1, false, 1, .15);
    expect(stopped.vx).toBeGreaterThanOrEqual(0);
    expect(stopped.vx).toBeLessThan(3);
    expect(run(120, 0, 0, 1, false, 1, .50).vx).toBeLessThan(-10);
  });
});
