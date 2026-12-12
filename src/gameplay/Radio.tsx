import { useRef, useState } from 'react';
import { useStore } from 'zustand';
import { Stage } from '../render/Stage';
import { uiPlace } from '../render/slots';
import { Glyph, usePad } from '../ui/pad';
import { sfx } from '../ui/audio';
import { radioMusic, musicOf, PUBLIC_COPY, stationTitle } from '../engine/radio';
import { importLocalRadio, localRadioTracks, useLocalRadio } from '../ui/localRadio';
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
  const requested = music ? project.music[music] : undefined;
  const track = (PUBLIC_COPY && requested?.localOnly ? requested : musicOf(project, music))?.name;
  const localFiles = useLocalRadio(state => state.sources);
  const importable = PUBLIC_COPY && localRadioTracks(project).length > 0;
  const fileInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState('');
  const [importing, setImporting] = useState(false);
  const loadFiles = async (files: File[]) => {
    setImporting(true);
    try {
      const { missing, persistent } = await importLocalRadio(project, files);
      setImportMessage(missing.length ? `Mancano: ${missing.join(', ')}` : persistent ? 'Tracce salvate su questo browser' : 'Tracce disponibili fino alla chiusura della pagina');
    } finally { setImporting(false); }
  };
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
    if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return;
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
      <section className="radio-console" style={uiPlace(project, 'console', 'radio')} aria-labelledby="radio-title" data-testid="radio-scene">
        <h1 id="radio-title" className="radio-title">{tuner.title}</h1>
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
      </section>
      <footer className="radio-console-footer" style={uiPlace(project, 'comandi', 'radio')}>
        <span className="radio-key-hint"><Glyph pad="left" kbd={tuner.prevKey} /><Glyph pad="right" kbd={tuner.nextKey} /> {tuner.tune}</span>
        <button className="radio-start" type="button" disabled={paused} onClick={start} data-testid="radio-start">
          <Glyph pad="a" kbd={project.game.ui.pad.enter} />{tuner.start}
        </button>
      </footer>
      {importable && <div className="radio-library">
        <input ref={fileInput} type="file" accept=".m4a,.mp3,.ogg,.wav" multiple hidden
          onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (files.length) void loadFiles(files);
          }} />
        <button type="button" onClick={() => fileInput.current?.click()} disabled={paused || importing}>Carica OutRun</button>
        <span role="status">{importMessage || (Object.keys(localFiles).length ? 'OutRun pronto' : 'Seleziona le sei tracce audio')}</span>
      </div>}
      {timeout && <div className="radio-time" aria-hidden="true">
        <i style={{ transform: `scaleX(${Math.max(0, 1 - elapsed / (timeout * 1000))})` }} />
      </div>}
    </Stage>
  );
}
