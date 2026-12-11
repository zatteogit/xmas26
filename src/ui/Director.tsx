/** Regia: pausa, salta, ricomincia, checkpoint, muto, schermo intero, autopilot, modalità. */
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { Mode, StoryRunner } from '../engine/runner';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

export function Director({ runner }: { runner: StoryRunner }) {
  const s = useStore(runner.store);
  const [open, setOpen] = useState(false);
  const node = runner.node; const budget = runner.project.game.budget;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'p') runner.toggle('paused'); else if (k === 'n') runner.skip(); else if (k === 'r') runner.restartNode();
      else if (k === 'm') runner.toggle('muted'); else if (k === 'f') fullscreen(); else if (k === 'o') runner.toggle('autopilot');
      else if (k === 'h') setOpen((v) => !v);
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [runner]);
  return (
    <div className={`director ${open ? 'open' : ''}`} data-testid="director">
      <button className="director-toggle" onClick={() => setOpen(!open)} title="Regia (H)">☰</button>
      {s.paused && <div className="paused-badge">In pausa</div>}
      {open && (
        <div className="director-bar">
          <button onClick={() => runner.toggle('paused')} title="P" data-testid="dir-pause">{s.paused ? '▶ Riprendi' : '⏸ Pausa'}</button>
          <button onClick={() => runner.skip()} disabled={!node?.skippable} title={node?.skippable ? 'N' : 'Questa scena non si può saltare'} data-testid="dir-skip">⏭ Salta</button>
          <button onClick={() => runner.restartNode()} title="R" data-testid="dir-restart">↺ Scena</button>
          <button onClick={() => runner.restartGame()}>⟲ Da capo</button>
          <button onClick={() => runner.toggle('muted')} title="M">{s.muted ? '🔇 Muto' : '🔊 Audio'}</button>
          <button onClick={fullscreen} title="F">⛶ Schermo</button>
          <button onClick={() => runner.toggle('autopilot')} title="O" className={s.autopilot ? 'on' : ''}>Autopilot</button>
          <select value={s.mode} onChange={(e) => runner.setMode(e.target.value as Mode)} title="Modalità" data-testid="dir-mode">
            <option value="play">Play</option><option value="show">Show</option><option value="autoplay">Autoplay</option>
          </select>
          <select value={s.checkpoints.length - 1} onChange={(e) => runner.goToCheckpoint(Number(e.target.value))} title="Checkpoint" data-testid="dir-checkpoint">
            {s.checkpoints.map((c, i) => <option key={i} value={i}>{i + 1}. {runner.project.nodes[c.currentNode]?.title ?? c.currentNode}</option>)}
          </select>
          {'eur' in runner.project.cities && <a className="director-credit" href={`${import.meta.env.BASE_URL}licenses/eur.html`} target="_blank" rel="noreferrer">Crediti EUR</a>}
          <span className={`timer ${s.game.elapsedSec > budget.nominalSec ? 'late' : ''}`} data-testid="dir-timer">{fmt(s.game.elapsedSec)} / {fmt(budget.nominalSec)}</span>
        </div>
      )}
    </div>
  );
}
