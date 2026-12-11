import { useStore } from 'zustand';
import { Stage } from '../render/Stage';
import { Glyph, usePad } from '../ui/pad';
import { sfx } from '../ui/audio';
import { radioMusic, musicOf, stationTitle } from '../engine/radio';
import { useAfter, useClock } from './useClock';
import { useKey } from './useKey';
import type { ModuleProps } from './types';

export function Radio({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const selected = useStore(runner.store, state => state.game.radio);
  const { radio: stations, tuner } = project.game.audio;
  const music = radioMusic(project, node, selected);
  const index = Math.max(0, stations.findIndex(station => station.music === music));
  const station = stations[index];
  const title = stationTitle(project, station);
  const track = musicOf(project, music)?.name;
  const elapsed = useClock(paused, node.id);
  const timeout = runner.state.mode === 'show' ? node.timeoutSec : undefined;
  const tune = (index: number) => {
    if (paused || !stations.length) return;
    const next = stations[(index + stations.length) % stations.length];
    if (next.music !== selected) sfx('click');
    runner.setRadio(next.music);
  };
  const start = () => {
    if (paused) return;
    if (music) runner.setRadio(music);
    sfx('click');
    complete();
  };

  const autoStart = auto ? Math.min(4, node.targetDurationSec) : timeout;
  useAfter(elapsed, autoStart === undefined ? undefined : autoStart * 1000, autoStart !== undefined, start);
  useKey(event => {
    if (paused || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key === 'ArrowLeft' || (event.key.toLowerCase() === 'v' && event.shiftKey)) {
      event.preventDefault();
      tune(index - 1);
    } else if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'v') {
      event.preventDefault();
      tune(index + 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      start();
    }
  });
  usePad((button, down) => {
    if (!down) return;
    if (button === 'left' || button === 'lb') tune(index - 1);
    else if (button === 'right' || button === 'rb' || button === 'r3') tune(index + 1);
    else if (button === 'a') start();
    else return;
    return true;
  });

  return (
    <Stage project={project} layoutId={node.layout} className="radio-cabin">
      <section className="radio-console" aria-labelledby="radio-title" data-testid="radio-scene">
        <header className="radio-console-header">
          <h1 id="radio-title">{tuner.title}</h1>
          <span aria-hidden="true">{tuner.band}</span>
        </header>
        <div className="radio-face">
          <button className="radio-knob previous" type="button" disabled={paused || stations.length < 2}
            aria-label={tuner.prev} onClick={() => tune(index - 1)}><span aria-hidden="true">{tuner.prevIcon}</span></button>
          <div className="radio-display" aria-live="polite" data-testid="radio-display">
            <div className="radio-frequency">{station?.frequency ? <>{station.frequency} <small>{tuner.unit}</small></> : tuner.band}</div>
            <strong>{title ?? tuner.off}</strong>
            {track && track !== title && <small>{track}</small>}
          </div>
          <button className="radio-knob next" type="button" disabled={paused || stations.length < 2}
            aria-label={tuner.next} onClick={() => tune(index + 1)}><span aria-hidden="true">{tuner.nextIcon}</span></button>
        </div>
        {!!stations.length && <div className="radio-presets" aria-label={tuner.presets}>
          {stations.map((preset, i) => <button key={preset.music} type="button" disabled={paused}
            aria-label={stationTitle(project, preset)} aria-pressed={i === index} onClick={() => tune(i)}>{i + 1}</button>)}
        </div>}
        <footer className="radio-console-footer">
          <span className="radio-key-hint"><Glyph pad="left" kbd={tuner.prevKey} /><Glyph pad="right" kbd={tuner.nextKey} /> {tuner.tune}</span>
          <button className="radio-start" type="button" disabled={paused} onClick={start} data-testid="radio-start">
            <Glyph pad="a" kbd={project.game.ui.pad.enter} />{tuner.start}
          </button>
        </footer>
        {timeout && <div className="radio-time" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.max(0, 1 - elapsed / (timeout * 1000))})` }} />
        </div>}
      </section>
    </Stage>
  );
}
