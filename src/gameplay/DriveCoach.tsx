import { useEffect, useRef, useState } from 'react';
import type { City } from '../../schemas';

export type DriveDevice = 'keyboard' | 'pad' | 'touch';
export const drivePractice = { gas: 1, steer: 2, brake: 4 } as const;

/** I tre passi, nell'ordine in cui si imparano: titoli e tasti stanno nei contenuti della città. */
const lesson = (c: City['ui']['coach']) => [
  { title: c.gas, bit: drivePractice.gas, keyboard: c.gasKeyboard, pad: c.gasPad, touch: c.gasTouch },
  { title: c.steer, bit: drivePractice.steer, keyboard: c.steerKeyboard, pad: c.steerPad, touch: c.steerTouch },
  { title: c.brake, bit: drivePractice.brake, keyboard: c.brakeKeyboard, pad: c.brakePad, touch: c.brakeTouch },
];

/** Insegna durante la guida, senza interrompere la scena. */
export function DriveCoach({ elapsed, practiced, device, visible, onDone, coach }: {
  elapsed: number; practiced: number; device: DriveDevice; visible: boolean; onDone: () => void; coach: City['ui']['coach'];
}) {
  const steps = lesson(coach);
  const [index, setIndex] = useState(0);
  const timing = useRef({ last: elapsed, visible, age: 0 });
  const step = steps[index];
  useEffect(() => {
    const clock = timing.current;
    if (visible && clock.visible) clock.age += elapsed - clock.last;
    clock.last = elapsed;
    clock.visible = visible;
    if (!visible || !step || (clock.age < coach.maxSec && (clock.age < coach.minSec || !(practiced & step.bit)))) return;
    if (index + 1 === steps.length) onDone();
    else {
      clock.age = 0;
      setIndex(index + 1);
    }
  }, [elapsed, index, onDone, practiced, step?.bit, visible, coach]);

  if (!visible || !step) return null;
  return (
    <aside className="drive-coach" key={step.bit} aria-live="polite" data-testid="drive-coach">
      <b>{step.title}</b><kbd>{step[device]}</kbd>
    </aside>
  );
}
