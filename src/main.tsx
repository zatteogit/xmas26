import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { buildProject } from './content/project';
import { validateProject } from './content/validate';
import { withLinkedNames } from './content/links';
import { StoryRunner, type Mode } from './engine/runner';
import { time } from './engine/time';
import { FitBox } from './render/Stage';
import { Player } from './ui/Player';
import { Stage } from './render/Stage';
import { uiPlace } from './render/slots';
import { setMusic } from './ui/audio';
import { musicOf } from './engine/radio';
import { assetUrl } from './render/theme';
import { startPad } from './ui/pad';
import './ui/styles.css';

// I contenuti entrano nel bundle: a runtime nessuna richiesta esterna.
const bundled = buildProject(import.meta.glob('/content/**/*.json', { eager: true, import: 'default' }));
// Solo nella copia online (VITE_LIVE=1): si provano prima i contenuti salvati dallo Studio sul ramo; se mancano o non sono validi, restano quelli del bundle.
async function live(): Promise<typeof bundled | null> {
  try {
    const res = await Promise.race([fetch('/api/content', { cache: 'no-store' }), new Promise<null>((ok) => setTimeout(() => ok(null), 6000))]);
    if (!res?.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    const built = buildProject(await res.json());
    return built.issues.some((i) => i.level === 'error') ? null : built;
  } catch { return null; }
}
const loaded = (import.meta.env.VITE_LIVE === '1' ? await live() : null) ?? bundled;
// I testi con «{nome}» prendono il nome del personaggio collegato (src/content/links.ts).
const { issues } = loaded, project = withLinkedNames(loaded.project);
const errors = [...issues, ...(issues.length ? [] : validateProject(project))].filter((i) => i.level === 'error');
const params = new URLSearchParams(location.search);
time.scale = Math.max(0.1, Number(params.get('speed')) || 1);
startPad(); // joypad attivo già dalla schermata iniziale

function App() {
  const urlMode = params.get('mode') as Mode | null;
  const [start, setStart] = useState<{ mode: Mode; resume: boolean } | null>(urlMode ? { mode: urlMode, resume: false } : null);
  if (errors.length) return <div className="errors"><h1>{project.game?.ui.title.invalid ?? 'Contenuti non validi'}</h1><ul>{errors.map((e, i) => <li key={i}><code>{e.file}</code> {e.message}</li>)}</ul></div>;
  if (start) return <Player project={project} mode={start.mode} from={params.get('from') ?? undefined} state={start.resume ? StoryRunner.loadSave() : undefined} persist />;
  const save = StoryRunner.loadSave();
  const tune = musicOf(project, project.game.audio.title), T = project.game.ui.title;
  const at = (part: 'titolo' | 'sottotitolo' | 'pulsanti' | 'tasti') => uiPlace(project, part, 'title'), placed = !!at('titolo');
  setMusic(tune, assetUrl(project, tune?.asset));
  return (
    <FitBox project={project}>
      <Stage project={project} layoutId={project.game.titleLayout} />
      {/* con il modello «Modello · Schermata iniziale» ogni pezzo sta nel suo riquadro; senza, la colonna centrata del foglio di stile */}
      <div className={`stage title-screen${placed ? ' placed' : ''}`}>
        <h1 style={at('titolo')}>{project.game.title}</h1>
        {project.game.subtitle && <p className="subtitle" style={at('sottotitolo')}>{project.game.subtitle}</p>}
        <div className="title-actions" data-pad="focus" style={at('pulsanti')}>
          <button className="btn" data-testid="start-play" onClick={() => setStart({ mode: 'play', resume: false })}>{T.play}</button>
          <button className="btn ghost" data-testid="start-show" onClick={() => setStart({ mode: 'show', resume: false })}>{T.show}</button>
          <button className="btn ghost" data-testid="start-autoplay" onClick={() => setStart({ mode: 'autoplay', resume: false })}>{T.autoplay}</button>
          {save && project.nodes[save.currentNode] && <button className="btn ghost" onClick={() => setStart({ mode: 'play', resume: true })}>{T.resume}</button>}
        </div>
        <p className="muted" style={at('tasti')}>{T.keys}</p>
      </div>
    </FitBox>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
