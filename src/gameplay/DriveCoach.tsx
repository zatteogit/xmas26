import { useEffect, useRef, useState } from 'react';

export type DriveDevice = 'keyboard' | 'pad' | 'touch';
export const drivePractice = { gas: 1, steer: 2, brake: 4 } as const;

const steps = [
  { title: 'Accelera', bit: drivePractice.gas, keyboard: '↑ oppure W', pad: 'A oppure RT', touch: 'Tieni premuto ▲' },
  { title: 'Sterza', bit: drivePractice.steer, keyboard: '← / → oppure A / D', pad: 'Levetta sinistra', touch: 'Tieni premuto ◀ o ▶' },
  { title: 'Frena', bit: drivePractice.brake, keyboard: '↓ oppure S', pad: 'B oppure LT', touch: 'Tieni premuto ▼' },
] as const;

/** Insegna durante la guida, senza interrompere la scena. */
export function DriveCoach({ elapsed, practiced, device, visible, onDone }: {
  elapsed: number; practiced: number; device: DriveDevice; visible: boolean; onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const timing = useRef({ last: elapsed, visible, age: 0 });
  const step = steps[index];
  useEffect(() => {
    const clock = timing.current;
    if (visible && clock.visible) clock.age += elapsed - clock.last;
    clock.last = elapsed;
    clock.visible = visible;
    if (!visible || !step || (clock.age < 7 && (clock.age < 1.65 || !(practiced & step.bit)))) return;
    if (index + 1 === steps.length) onDone();
    else {
      clock.age = 0;
      setIndex(index + 1);
    }
  }, [elapsed, index, onDone, practiced, step, visible]);

  if (!visible || !step) return null;
  return (
    <aside className="drive-coach" key={step.bit} aria-live="polite" data-testid="drive-coach">
      <b>{step.title}</b><kbd>{step[device]}</kbd>
    </aside>
  );
}
