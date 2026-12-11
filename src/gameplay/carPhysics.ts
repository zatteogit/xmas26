import { Body, Box, TopDownVehicle, World } from 'p2-es';

export type CarMotion = {
  heading: number; vx: number; vy: number;
  steerAngle: number; yaw: number; weightShift: number; reverseWait: number; slip: number;
};

type Input = { steer: number; gas: number; brake: number; handbrake: boolean };
type Setup = { classic?: boolean; speedScale: number; topSpeed: number; acceleration: number; steering: number; grip: number; offroad: number };
type Surface = { front: number; rear: number };

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const approach = (value: number, target: number, rate: number, dt: number) => target + (value - target) * Math.exp(-rate * dt);

export const carMotion = () => ({ steerAngle: 0, yaw: 0, weightShift: 0, reverseWait: 0, slip: 0 });

/** P2 risolve le forze alle ruote. Phaser gestisce posizione, mappa e contatti della scena. */
export function createCarDynamics(chassis?: { length: number; width: number; wheelbase: number }) {
  const world = new World({ gravity: [0, 0] });
  const body = new Body({ mass: 1, damping: 0, angularDamping: .35 });
  body.addShape(new Box({ width: chassis?.length ?? 2.25, height: chassis?.width ?? 1.10 }));
  world.addBody(body);
  const vehicle = new TopDownVehicle(body);
  const arm = (chassis?.wheelbase ?? 1.38) / 2;
  const frontWheel = vehicle.addWheel({ localPosition: [arm, 0], localForwardVector: [1, 0] });
  const rearWheel = vehicle.addWheel({ localPosition: [-arm, 0], localForwardVector: [1, 0] });
  vehicle.addToWorld(world);

  return (car: CarMotion, input: Input, setup: Setup, surface: Surface, dt: number) => {
    const units = 100 * setup.speedScale;
    const cos = Math.cos(car.heading), sin = Math.sin(car.heading);
    const forward = (car.vx * cos + car.vy * sin) / units;
    const speed = Math.abs(forward);
    const maxSpeed = setup.topSpeed / 100;
    const pace = clamp(speed / maxSpeed, 0, 1.6);
    const asphalt = (surface.front + surface.rear) / 2;
    const stopped = speed < (setup.classic ? .018 : .045);
    const braking = input.brake > 0 && forward > (setup.classic ? .018 : .045);
    const readyForReverse = setup.classic ? (stopped || forward < 0) : !braking;
    car.reverseWait = input.brake && !input.gas && readyForReverse ? car.reverseWait + dt : 0;

    const maxLock = input.handbrake ? .67 : .56;
    const lock = maxLock * setup.steering / (1 + (setup.classic ? 15 : 1.65) * pace ** 2);
    car.steerAngle = approach(car.steerAngle, input.steer * lock, input.steer ? 12 : 16, dt);
    frontWheel.steerValue = car.steerAngle;

    const limit = maxSpeed * (setup.offroad + (1 - setup.offroad) * asphalt);
    const power = setup.classic ? .101 * (.52 + .48 * asphalt) : 8.5;
    const powerCurve = setup.classic ? 1 - .8 * pace ** 1.15 : 1 - .63 * pace ** 2;
    const thrust = braking ? 0
      : input.gas ? power * setup.acceleration * input.gas * Math.max(.25, powerCurve)
      : car.reverseWait > (setup.classic ? .32 : .20) ? -(setup.classic ? .19 : 3.2) * input.brake : 0;
    rearWheel.engineForce = thrust;
    const brake = braking ? input.brake * (setup.classic ? .8 : 15) * (.64 + .36 * asphalt) : 0;
    frontWheel.setBrakeForce(brake * .68);
    rearWheel.setBrakeForce(brake * .32 + (input.handbrake ? (setup.classic ? .33 : 2.6) : 0));
    car.weightShift = approach(car.weightShift, clamp((brake - thrust) / 35, -.16, .22), 11, dt);
    const grip = 16 * setup.grip;
    const rolling = Math.min(1, Math.hypot(car.vx, car.vy) / units / .32);
    frontWheel.setSideFriction(grip * (.52 + car.weightShift) * (.44 + .56 * surface.front) * rolling * (1 - .36 * input.brake));
    rearWheel.setSideFriction(grip * (.48 - car.weightShift) * (.44 + .56 * surface.rear) * (input.handbrake ? .20 : 1) * (1 - .23 * input.gas));

    body.position[0] = body.position[1] = 0;
    body.angle = car.heading;
    body.angularVelocity = car.yaw;
    body.velocity[0] = car.vx / units;
    body.velocity[1] = car.vy / units;
    const coasting = setup.classic && !input.gas && !input.brake;
    const drag = setup.classic ? (coasting ? .06 : .016) + (1 - asphalt) * .21 : .34 + (1 - asphalt) * .78;
    const overspeed = Math.sign(forward) * Math.max(0, speed - (forward > 0 ? limit : setup.classic ? .24 : 2.65)) * 6;
    const coastBrake = coasting ? clamp(forward / dt, -.045, .045) : 0;
    body.force[0] = -body.velocity[0] * drag - cos * (overspeed + coastBrake);
    body.force[1] = -body.velocity[1] * drag - sin * (overspeed + coastBrake);
    world.step(dt);

    car.heading = body.angle;
    car.yaw = clamp(body.angularVelocity, -4, 4);
    if (setup.classic && input.brake && !input.gas && car.reverseWait <= .32 && Math.hypot(body.velocity[0], body.velocity[1]) < .02) {
      body.velocity[0] = body.velocity[1] = 0;
    }
    car.vx = body.velocity[0] * units;
    car.vy = body.velocity[1] * units;
    const lateral = -body.velocity[0] * Math.sin(car.heading) + body.velocity[1] * Math.cos(car.heading);
    car.slip = clamp(Math.max(Math.abs(lateral), Math.abs(lateral - car.yaw * arm)) / 1.45, 0, 1) * Math.min(1, speed / .9);
  };
}
