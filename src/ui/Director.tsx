/** Regia: pausa, salta, ricomincia, checkpoint, muto, schermo intero, autopilot, modalità. */
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { Mode, StoryRunner } from '../engine/runner';
import { fill } from './pad';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

export function Director({ runner }: { runner: StoryRunner }) {
  const s = useStore(runner.store);
  const [open, setOpen] = useState(false);
  const node = runner.node; const budget = runner.project.game.budget, T = runner.project.game.ui.director;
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
      <button className="director-toggle" onClick={() => setOpen(!open)} title={T.toggleTip}>{T.toggle}</button>
      {s.paused && <div className="paused-badge">{T.paused}</div>}
      {open && (
        <div className="director-bar">
          <button onClick={() => runner.toggle('paused')} title={T.pauseTip} data-testid="dir-pause">{s.paused ? T.resume : T.pause}</button>
          <button onClick={() => runner.skip()} disabled={!node?.skippable} title={node?.skippable ? T.skipTip : T.noSkip} data-testid="dir-skip">{T.skip}</button>
          <button onClick={() => runner.restartNode()} title={T.restartTip} data-testid="dir-restart">{T.restart}</button>
          <button onClick={() => runner.restartGame()}>{T.restartGame}</button>
          <button onClick={() => runner.toggle('muted')} title={T.muteTip}>{s.muted ? T.muted : T.sound}</button>
          <button onClick={fullscreen} title={T.fullscreenTip}>{T.fullscreen}</button>
          <button onClick={() => runner.toggle('autopilot')} title={T.autopilotTip} className={s.autopilot ? 'on' : ''}>{T.autopilot}</button>
          <select value={s.mode} onChange={(e) => runner.setMode(e.target.value as Mode)} title={T.mode} data-testid="dir-mode">
            <option value="play">{T.play}</option><option value="show">{T.show}</option><option value="autoplay">{T.autoplay}</option>
          </select>
          <select value={s.checkpoints.length - 1} onChange={(e) => runner.goToCheckpoint(Number(e.target.value))} title={T.checkpoint} data-testid="dir-checkpoint">
            {s.checkpoints.map((c, i) => <option key={i} value={i}>{fill(T.checkpointItem, { n: i + 1, scena: runner.project.nodes[c.currentNode]?.title ?? c.currentNode })}</option>)}
          </select>
          {'eur' in runner.project.cities && <a className="director-credit" href={`${import.meta.env.BASE_URL}licenses/eur.html`} target="_blank" rel="noreferrer">{T.credits}</a>}
          <span className={`timer ${s.game.elapsedSec > budget.nominalSec ? 'late' : ''}`} data-testid="dir-timer">{fill(T.timer, { trascorso: fmt(s.game.elapsedSec), previsto: fmt(budget.nominalSec) })}</span>
        </div>
      )}
    </div>
  );
}
