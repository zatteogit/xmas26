/** Bomboletta spray: su un muro c'è un post finito sui social con delle parole sbagliate.
 *  Si sceglie la parola (frecce, croce o tocco) e si tiene premuto per coprirla: sotto la vernice compare quella giusta. */
import { useRef, type CSSProperties } from 'react';
import { assetUrl } from '../../render/theme';
import { Glyph, fill, padHeld, usePad } from '../../ui/pad';
import { sfx } from '../../ui/sfx';
import { useFrame } from '../useClock';
import { useKey } from '../useKey';
import './spray.css';
import { spraySim } from './spraySim';
import type { StageProps } from './types';

const BOT_STEP_MS = 150, MSG_MS = 1100;

export function Spray({ project, trial, auto, paused, seed, finish }: StageProps) {
  const cfg = trial.spray, L = cfg.labels, K = project.game.ui.pad;
  const sim = useRef<ReturnType<typeof spraySim>>(undefined); sim.current ??= spraySim(cfg, seed);
  const m = sim.current, s = m.s;
  const held = useRef({ key: false, pointer: false });
  const done = useRef(false), botAt = useRef(0), hiss = useRef(0);
  const move = (dir: -1 | 1) => { if (paused || auto || s.over) return; m.move(dir); sfx('tick'); };

  usePad((b, down) => { if (!down) return; if (b === 'left' || b === 'up') move(-1); else if (b === 'right' || b === 'down') move(1); else if (b !== 'a' && b !== 'x') return; return true; });
  useKey((e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); held.current.key = true; }
  });
  useKey((e) => { if (e.key === ' ' || e.key === 'Enter') held.current.key = false; }, 'keyup');

  useFrame(paused, (dt) => {
    if (s.over) { if (!done.current) { done.current = true; sfx(s.won ? 'ok' : 'ko'); finish(s.won, fill(L.summary, { fatti: s.fixed, totale: m.total })); } return; }
    let spray = held.current.key || held.current.pointer || padHeld().a || padHeld().x;
    if (auto) { // va da sola: un passo alla volta verso il prossimo errore, poi spruzza
      const want = m.bot(); spray = want.spray;
      if (want.move && s.t - botAt.current >= BOT_STEP_MS) { botAt.current = s.t; m.move(want.move); }
    }
    const fixed = s.fixed, wasted = s.wasted;
    m.step(dt, spray);
    if (s.spraying && s.t - hiss.current > 90) { hiss.current = s.t; sfx('swish'); }
    if (s.fixed > fixed) sfx('ok'); else if (s.wasted > wasted) sfx('bump');
  });

  const post = m.posts[s.post], words = m.words();
  const bg = assetUrl(project, cfg.background), can = assetUrl(project, cfg.can);
  const timeLeft = Math.max(0, 1 - s.t / (cfg.durationSec * 1000)), paintLeft = s.paint / cfg.paint;
  const msg = s.msg && s.t - s.msg.at < MSG_MS ? s.msg : undefined;
  const vars = { '--spray': cfg.color, '--wall': cfg.wallColor, '--ink': cfg.inkColor } as CSSProperties;
  return (
    <div className={`spray ${s.spraying ? 'on' : ''} ${s.nextAt !== undefined ? 'next' : ''}`} style={vars} data-testid="trial-spray" data-fixed={s.fixed} data-total={m.total} data-cursor={s.cursor} data-over={s.over}
      onPointerUp={() => { held.current.pointer = false; }} onPointerLeave={() => { held.current.pointer = false; }}>
      <div className={bg ? 'spray-wall with-art' : 'spray-wall'} style={bg ? { backgroundImage: `url("${bg}")` } : undefined} />
      <header className="spray-hud">
        <span className="gauge time"><small>{L.time}</small><i><b style={{ transform: `scaleX(${timeLeft})` }} /></i></span>
        <span className="count" data-testid="spray-count"><small>{L.errors}</small><b>{s.fixed}</b>/{m.total}</span>
        <span className={`gauge paint ${paintLeft < 0.25 ? 'low' : ''}`}><small>{L.paint}</small><i><b style={{ transform: `scaleX(${paintLeft})` }} /></i></span>
      </header>
      {post && (
        <div className="spray-post" key={post.id}>
          {post.author && <small className="author">{post.author}</small>}
          <p>
            {words.map((w, i) => (
              <span key={i} className={`word ${s.state[i]} ${i === s.cursor ? 'sel' : ''}`} data-testid={`spray-word-${i}`} data-error={!!w.fix} data-state={s.state[i]}
                onPointerDown={(e) => { if (auto || paused) return; e.preventDefault(); m.point(i); held.current.pointer = true; }}>
                <span className="txt">{w.text}</span>
                <i className="cover" style={{ transform: `scaleX(${s.cover[i]})` }} />
                {s.state[i] === 'corretta' && <b className="fix">{w.fix}</b>}
                {i === s.cursor && !s.over && (
                  <em className="can">{can ? <img src={can} alt="" /> : <svg viewBox="0 0 60 120" aria-hidden="true"><rect className="nozzle" x="24" y="2" width="12" height="12" rx="2" /><rect className="neck" x="18" y="14" width="24" height="12" rx="3" /><rect className="body" x="8" y="26" width="44" height="90" rx="9" /><rect className="band" x="8" y="56" width="44" height="26" /></svg>}
                    {s.spraying && <span className="mist"><i /><i /><i /><i /><i /></span>}</em>
                )}
              </span>
            ))}
          </p>
        </div>
      )}
      {msg && <div className={`spray-msg ${msg.ok ? 'ok' : 'ko'}`} key={`${msg.ok}${msg.n}${msg.at}`} data-testid="spray-msg">{msg.text}</div>}
      <footer className="spray-hint"><Glyph pad="left" kbd={K.left} /><Glyph pad="right" kbd={K.right} /><Glyph pad="a" kbd={K.space} /><span>{L.hint}</span></footer>
    </div>
  );
}
