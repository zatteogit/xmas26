/** Xmas26 Studio: sinistra scene/asset/contenuti, centro canvas o anteprima, destra ispettore, in basso timeline. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEMO, FIGMA_STUDIO, resetDemo, sure } from './backend';
import { downloadChanges, importChanges } from './transfer';
import { pathDurations } from '../content/validate';
import { initialState } from '../engine/state';
import { projectToFiles } from '../content/project';
import { COLLECTIONS, COLLECTION_NAMES, type CollectionName, type Project } from '../../schemas';
import type { Issue } from '../content/project';
import { Player } from '../ui/Player';
import { AssetBrowser, ContentBrowser, Inspector, SceneList, TrialBrowser } from './panels';
import { StageEditor, patchElement } from './StageEditor';
import { patchClip } from './TimelinePanel';
import { TimelinePanel } from './TimelinePanel';
import { ProjectSearch } from './ProjectSearch';
import { StoryGraph } from './StoryGraph';
import { DriveWorkbench } from './DriveWorkbench';
import { Workspace } from './Workspace';
import { diffFiles, issuesOf, setDoc, useStudio, type Selection } from './store';

type Tab = 'scene' | 'prove' | 'asset' | 'contenuti';

/** Progetto di una scena sola, per provare una prova senza cercarla nel gioco. */
const TRY = 'prova-di-prova';
const tryProject = (p: Project, trial: string): Project => ({ ...p, game: { ...p.game, sequence: [TRY] }, nodes: { ...p.nodes, [TRY]: { id: TRY, title: 'Prova', type: 'trial', content: trial, targetDurationSec: 30, skippable: true, fallback: 'failed', outcomes: {}, skipIf: [], requires: [] } } });

function SaveDialog({ onClose }: { onClose: () => void }) {
  const { project, disk, save } = useStudio();
  const { write, remove } = diffFiles(disk, projectToFiles(project!));
  const lines = (f: string) => { const a = new Set((disk[f] ?? '').split('\n')), b = new Set(write[f].split('\n')); return { minus: [...a].filter((l) => !b.has(l)), plus: [...b].filter((l) => !a.has(l)) }; };
  return (
    <div className="modal" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} data-testid="save-dialog">
        <h2>Modifiche da salvare</h2>
        {Object.keys(write).map((f) => { const d = lines(f); return (
          <details key={f}><summary><code>content/{f}</code> {disk[f] ? <span>−{d.minus.length} +{d.plus.length}</span> : <span>nuovo</span>}</summary>
            <pre>{d.minus.map((l) => `- ${l.trim()}`).join('\n')}{d.minus.length ? '\n' : ''}{d.plus.map((l) => `+ ${l.trim()}`).join('\n')}</pre></details>
        ); })}
        {remove.map((f) => <p key={f}><code>content/{f}</code> eliminato</p>)}
        <p className="hint">{FIGMA_STUDIO ? 'Scarica le modifiche, poi importale nello Studio collegato a GitHub per pubblicarle.' : useStudio.getState().where === 'disk' ? <>Prima di scrivere, le versioni attuali vengono copiate in <code>.studio/backups/</code>.</> : useStudio.getState().where === 'github' ? 'Si salva come commit su GitHub: lo vedono tutti, persone e agenti, e resta nella cronologia del repository.' : useStudio.getState().where === 'shared' ? 'Si salva nell’archivio condiviso: chi ha lo Studio aperto vede subito le modifiche.' : 'Si salva solo in questo browser.'}</p>
        <div className="row end"><button onClick={onClose}>Annulla</button><button className="primary" data-testid="save-confirm" onClick={async () => {
          if (FIGMA_STUDIO) downloadChanges(disk, project!);
          else await save();
          onClose();
        }}>{FIGMA_STUDIO ? 'Scarica modifiche' : `Salva ${Object.keys(write).length + remove.length} file`}</button></div>
      </div>
    </div>
  );
}

const TAB_LABEL: Record<Tab, string> = { scene: 'Scene', prove: 'Prove', asset: 'Asset', contenuti: 'Contenuti' };
const TAB_HINT: Record<Tab, string> = { scene: 'La scaletta: scene in ordine, raggruppate per tappa', prove: 'Quiz, sfide e puzzle, per argomento', asset: 'Immagini e audio: aggiungerli e metterli in scena', contenuti: 'Tutto il resto: dialoghi, personaggi, negozi, oggetti, città, musiche…' };

/** Problemi raggruppati: prima ciò che va corretto, poi ciò che è solo da rifinire (asset provvisori). Un clic porta al punto. */
function IssuesPanel({ issues, project, onClose }: { issues: Issue[]; project: Project; onClose: () => void }) {
  const select = useStudio((s) => s.select);
  const go = (file: string) => {
    const [dir, name] = file.replace(/\.json$/, '').split('/'); const nodeId = useStudio.getState().sel.nodeId;
    if (file === 'game.json') select({ nodeId, game: true });
    else if (dir === 'nodes' && project.nodes[name]) select({ nodeId: name });
    else if (dir === 'layouts' || dir === 'timelines') { const n = Object.values(project.nodes).find((x) => (dir === 'layouts' ? x.layout : x.timeline) === name); if (n) select({ nodeId: n.id }); else select({ nodeId, doc: { collection: dir as CollectionName, id: name } }); }
    else if ((COLLECTION_NAMES as readonly string[]).includes(dir)) select({ nodeId, doc: { collection: dir as CollectionName, id: name } });
    else return;
    onClose();
  };
  const rough = (i: Issue) => i.level === 'warning' && /da sistemare|segnaposto|placeholder/i.test(i.message);
  const errors = issues.filter((i) => i.level === 'error'), warnings = issues.filter((i) => i.level === 'warning' && !rough(i)), todo = issues.filter(rough);
  const where = (file: string) => { const [dir, name] = file.replace(/\.json$/, '').split('/'); return name ? `${COLLECTIONS[dir as CollectionName]?.label ?? dir} · ${(project[dir as CollectionName] as Record<string, any> | undefined)?.[name]?.title ?? (project[dir as CollectionName] as Record<string, any> | undefined)?.[name]?.name ?? name}` : 'Gioco'; };
  const list = (items: Issue[]) => items.map((i, k) => <button key={k} className={`issue ${i.level}`} onClick={() => go(i.file)} title={`content/${i.file} · clic per andarci`}><b>{where(i.file)}</b><span>{i.message}</span></button>);
  return (
    <div className="issues-panel" data-testid="issues-panel">
      {!issues.length && <p>Nessun problema: i contenuti sono validi.</p>}
      {errors.length > 0 && <><h4 className="error">Da correggere prima di salvare · {errors.length}</h4>{list(errors)}</>}
      {warnings.length > 0 && <><h4 className="warning">Da controllare · {warnings.length}</h4>{list(warnings)}</>}
      {todo.length > 0 && <details open={!errors.length && !warnings.length}><summary>Grafica ancora provvisoria · {todo.length}</summary>{list(todo)}</details>}
    </div>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  const K = ({ children }: { children: string }) => <kbd>{children}</kbd>;
  return (
    <div className="modal" onClick={onClose}>
      <div className="dialog help" onClick={(e) => e.stopPropagation()} data-testid="help">
        <h2>Come si usa lo Studio</h2>
        <div className="help-grid">
          <section><h4>1 · Scegli</h4><p>Apri una scena dalla <b>scaletta</b> o segui le sue entrate e uscite in <b>Grafo</b>. In alto, <b>⚙ Gioco</b> e <b>🎨 Tema</b> aprono le impostazioni generali.</p></section>
          <section><h4>2 · Modifica</h4><p>Al centro la scena: gli elementi si <b>trascinano</b>, si ridimensionano dagli angoli e si ruotano dal pallino in alto. A destra l’<b>ispettore</b> con tutti i campi: la ricerca in cima trova un campo per nome o per testo.</p></section>
          <section><h4>3 · Anima</h4><p>Sposta i clip nella <b>timeline</b> e trascinane i bordi per cambiarne la durata. Trascina i divisori per ridimensionare i pannelli. Un doppio clic ripristina la misura iniziale.</p></section>
          <section><h4>4 · Prova e salva</h4><p>Usa <b>Prova di guida</b> per osservare zoom, traffico e collisioni mentre guidi. <b>▶ Gioca da qui</b> avvia la partita dalla scena scelta. <b>Salva</b> mostra le modifiche, file per file.</p></section>
        </div>
        <h4>Tasti</h4>
        <div className="keys">
          <span><K>Ctrl</K>+<K>Z</K> annulla</span><span><K>Ctrl</K>+<K>Shift</K>+<K>Z</K> ripeti</span><span><K>Ctrl</K>+<K>S</K> salva</span><span><K>Spazio</K> avvia o ferma la timeline</span>
          <span><K>←↑↓→</K> sposta l’elemento di 1 px (<K>Shift</K> = 10)</span><span><K>Canc</K> elimina il clip scelto</span><span><K>Alt</K> mentre trascini = senza calamita</span><span><K>Esc</K> toglie la selezione</span><span><K>?</K> questa guida</span><span><K>Ctrl / ⌘</K>+<K>K</K> cerca nel progetto</span>
        </div>
        <div className="row end"><button className="primary" onClick={onClose}>Ho capito</button></div>
      </div>
    </div>
  );
}

export function App() {
  const s = useStudio();
  const [tab, setTab] = useState<Tab>('scene');
  const [saving, setSaving] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [help, setHelp] = useState(false);
  const [search, setSearch] = useState(false);
  const [view, setView] = useState<'scene' | 'graph' | 'drive'>('scene');
  const [fixtureCredits, setFixtureCredits] = useState<number | ''>('');
  const transferInput = useRef<HTMLInputElement>(null);
  useEffect(() => { s.load(); }, []);
  const project = s.project;
  const issues = useMemo(() => (project ? issuesOf(project) : []), [project]);
  const dirty = useMemo(() => { if (!project) return 0; const d = diffFiles(s.disk, projectToFiles(project)); return Object.keys(d.write).length + d.remove.length; }, [project, s.disk]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const st = useStudio.getState(); const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
      if (mod && k === 'k' && st.project) { e.preventDefault(); setSearch((open) => !open); return; }
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && k === 's') { e.preventDefault(); setSaving(true); return; }
      if (e.key === 'Escape') { setHelp(false); setShowIssues(false); if (!typing && !st.preview && (st.sel.elementId || st.sel.clipId)) st.select({ nodeId: st.sel.nodeId }); return; }
      if (typing || st.preview || !st.project || view === 'graph') return;
      if (e.key === '?') { setHelp(true); return; }
      const p = st.project; const node = st.sel.nodeId ? p.nodes[st.sel.nodeId] : undefined;
      if (view === 'drive' && node?.type === 'drive') return;
      const layout = node?.layout ? p.layouts[node.layout] : undefined; const tl = node?.timeline ? p.timelines[node.timeline] : undefined;
      if (e.key === ' ' && !(e.target instanceof Element && e.target.closest('button, summary'))) { e.preventDefault(); st.set({ playing: !st.playing }); return; }
      const el = layout?.elements.find((x) => x.id === st.sel.elementId);
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel.clipId && tl) { st.commit(setDoc(p, 'timelines', patchClip(tl, st.sel.clipId, null))); st.select({ nodeId: st.sel.nodeId }); return; }
      if (el && layout && !el.locked && e.key.startsWith('Arrow')) {
        e.preventDefault(); const d = e.shiftKey ? 10 : 1;
        st.commit(patchElement(p, layout, el.id, { x: el.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), y: el.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0) }), `nudge:${el.id}`);
      }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [view]);
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);

  if (!project) return <div className="loading">Carico i contenuti…</div>;
  const nodeId = s.sel.nodeId && project.nodes[s.sel.nodeId] ? s.sel.nodeId : project.game.sequence[0] ?? '';
  const node = project.nodes[nodeId];
  const workspace = view === 'drive' && node?.type !== 'drive' ? 'scene' : view;
  const showTimeline = !s.preview && workspace === 'scene';
  const errors = issues.filter((i) => i.level === 'error').length;
  const d = pathDurations(project);
  const fixture = fixtureCredits === '' ? undefined : { ...initialState(project, nodeId), credits: fixtureCredits };
  const goTo = (target: Selection) => {
    if (target.nodeId) {
      setTab('scene');
      s.set({ t: 0 });
    }
    s.set({ preview: false, tryTrial: undefined, playing: false });
    s.select({ nodeId, ...target });
    setSearch(false);
  };
  const switchView = (next: typeof view) => {
    setView(next);
    s.set({ playing: false, preview: false, tryTrial: undefined });
    if (next !== 'scene') s.select({ nodeId });
  };
  return (
    <Workspace timeline={showTimeline}>
      <header className="topbar">
        <b>{project.game.title} · Studio</b>
        <button className="project-search-open" data-testid="project-search-open" onClick={() => setSearch(true)} title="Cerca nel progetto (Ctrl/⌘+K)">Vai a… <kbd>{/Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
        <span className="group">
        <button onClick={s.undo} disabled={!s.past.length} title="Annulla (Ctrl+Z)" data-testid="undo">↶ Annulla</button>
        <button onClick={s.redo} disabled={!s.future.length} title="Ripeti (Ctrl+Shift+Z)" data-testid="redo">↷ Ripeti</button>
        <button className={dirty ? 'primary' : ''} disabled={!dirty || errors > 0} onClick={() => setSaving(true)} title={errors ? 'Correggi gli errori prima di salvare' : 'Salva (Ctrl+S)'} data-testid="save">{dirty ? `${FIGMA_STUDIO ? 'Esporta' : 'Salva'} (${dirty})` : FIGMA_STUDIO ? 'Esporta' : 'Salvato'}</button>
        </span>
        <span className={`budget ${d.nominal > project.game.budget.nominalSec ? 'late' : ''}`} title={`Durata del gioco. Percorso normale: ${d.nominal}s su ${project.game.budget.nominalSec}s previsti. Percorso più lungo possibile: ${d.max}s su ${project.game.budget.maxSec}s al massimo.`} data-testid="budget">⏱ {d.nominal}s / {project.game.budget.nominalSec}s · max {d.max}s / {project.game.budget.maxSec}s</span>
        <button className={`issues-btn ${errors ? 'ko' : issues.length ? 'warn' : 'ok'}`} onClick={() => setShowIssues(!showIssues)} title="Problemi trovati nei contenuti: clic per l’elenco, poi clic su una voce per andarci" data-testid="issues">{errors ? `✖ ${errors} errori` : issues.length ? `⚠ ${issues.length} avvisi` : '✔ Valido'}</button>
        <span className={`where ${s.where}`} data-testid="where" title={FIGMA_STUDIO ? 'Sessione dello Studio in Figma' : s.where === 'github' ? 'Ogni salvataggio è un commit su GitHub: lo vedono tutti, persone e agenti' : s.where === 'shared' ? 'Ciò che salvi e carichi lo vedono tutti quelli che aprono lo Studio' : s.where === 'disk' ? 'Si scrive nei file del repository' : 'Archivio condiviso non raggiungibile: le modifiche restano in questo browser'}>{FIGMA_STUDIO ? '● Figma' : s.where === 'github' ? '● GitHub' : s.where === 'shared' ? '● Condiviso' : s.where === 'disk' ? '● File locali' : '○ Solo questo browser'}</span>
        <span className="status" data-testid="status">{s.status}</span>
        <span className="spacer" />
        <span className="group">
          <button className={s.sel.game ? 'on' : ''} title="Impostazioni generali: titolo, tappe, testi dell’interfaccia, regia dei dialoghi, durata" onClick={() => s.select({ nodeId: s.sel.nodeId, game: true })} data-testid="tab-gioco">⚙ Gioco</button>
          <button className={!s.sel.game && s.sel.doc?.collection === 'themes' ? 'on' : ''} title="Colori, caratteri e forme del gioco" onClick={() => s.select({ ...s.sel, game: undefined, elementId: undefined, clipId: undefined, doc: { collection: 'themes', id: project.game.theme } })} data-testid="tab-tema">🎨 Tema</button>
          <button title="Come si usa lo Studio e tasti rapidi (?)" onClick={() => setHelp(true)} data-testid="help-open">?</button>
        </span>
        <details className="studio-options">
          <summary>Altre opzioni</summary>
          <div className="studio-options-body">
            <input ref={transferInput} type="file" accept=".json,application/json" hidden onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              try {
                const text = await file.text();
                const current = useStudio.getState();
                if (!current.project) return;
                current.commit(importChanges(text, current.project));
                current.set({ status: 'Modifiche importate. Controllale prima di salvare.' });
              } catch (error) {
                useStudio.getState().set({ status: error instanceof Error ? error.message : 'Importazione non riuscita.' });
              }
            }} />
            <button type="button" onClick={() => transferInput.current?.click()} data-testid="transfer-import">Importa modifiche</button>
            <label className="fixture" title="Con quanti crediti parte «Gioca da qui». Vuoto conserva i crediti stimati per la scena.">Crediti per la prova <input type="number" value={fixtureCredits} placeholder="auto" onChange={(e) => setFixtureCredits(e.target.value === '' ? '' : Number(e.target.value))} /></label>
            <button onClick={(event) => {
              if (!dirty || sure('Scartare le modifiche non salvate e rileggere i contenuti salvati?')) {
                event.currentTarget.closest('details')?.removeAttribute('open');
                void s.load();
              }
            }}>⟲ Ricarica contenuti</button>
            {DEMO && s.where === 'browser' && <button onClick={(event) => {
              if (!sure('Ripristinare la versione di prova e scartare le modifiche in questo browser?')) return;
              event.currentTarget.closest('details')?.removeAttribute('open');
              resetDemo(); s.discardDraft(); void s.load();
            }}>Ripristina versione di prova</button>}
          </div>
        </details>
        <button className="primary" onClick={() => { setView('scene'); s.set({ preview: !s.preview, tryTrial: undefined, playing: false }); }} data-testid="preview">{s.preview ? '■ Torna a modificare' : '▶ Gioca da qui'}</button>
      </header>
      {s.draft && <div className="banner">C'è una bozza non salvata di una sessione precedente. <button onClick={s.restoreDraft} data-testid="draft-restore">Ripristina</button><button onClick={s.discardDraft}>Scarta</button></div>}
      {showIssues && <IssuesPanel issues={issues} project={project} onClose={() => setShowIssues(false)} />}
      {help && <Help onClose={() => setHelp(false)} />}
      {search && <ProjectSearch project={project} onClose={() => setSearch(false)} onSelect={goTo} />}
      <aside className="pane-left" id="studio-left">
        <nav className="tabs">{(['scene', 'prove', 'asset', 'contenuti'] as Tab[]).map((t) => <button key={t} className={tab === t ? 'on' : ''} title={TAB_HINT[t]} onClick={() => setTab(t)} data-testid={`tab-${t}`}>{TAB_LABEL[t]}</button>)}</nav>
        {tab === 'scene' && <SceneList project={project} />}
        {tab === 'prove' && <TrialBrowser project={project} />}
        {tab === 'asset' && <AssetBrowser project={project} />}
        {tab === 'contenuti' && <ContentBrowser project={project} />}
      </aside>
      <main className="pane-center">
        {!s.preview && <nav className="workspace-modes" aria-label="Area di lavoro">
          <button aria-pressed={workspace === 'scene'} onClick={() => switchView('scene')}>Scena</button>
          <button aria-pressed={workspace === 'graph'} onClick={() => switchView('graph')}>Grafo</button>
          {node?.type === 'drive' && <button aria-pressed={workspace === 'drive'} onClick={() => switchView('drive')}>Prova di guida</button>}
        </nav>}
        <div className="workspace-canvas">
        {s.preview
          ? (errors ? <div className="empty">Correggi gli errori per provare il gioco.</div> : s.tryTrial && project.trials[s.tryTrial] ? <Player key={`try-${s.tryTrial}`} project={tryProject(project, s.tryTrial)} mode="play" director={false} /> : <Player key={nodeId} project={project} from={nodeId} state={fixture} mode="play" />)
          : workspace === 'graph' ? <StoryGraph project={project} currentId={nodeId}
            select={id => { s.select({ nodeId: id }); s.set({ t: 0 }); }} edit={() => switchView('scene')} />
            : workspace === 'drive' ? <DriveWorkbench key={nodeId} project={project} node={node}
              openCity={id => s.select({ nodeId, doc: { collection: 'cities', id } })} />
              : node ? <StageEditor project={project} nodeId={nodeId} /> : <div className="empty">Seleziona una scena.</div>}
        </div>
      </main>
      <aside className="pane-right" id="studio-right"><Inspector project={project} issues={issues} timeline={showTimeline} /></aside>
      {showTimeline && node && <footer className="pane-bottom" id="scene-timeline" tabIndex={-1} aria-label="Timeline della scena"><TimelinePanel project={project} nodeId={nodeId} /></footer>}
      {saving && dirty > 0 && <SaveDialog onClose={() => setSaving(false)} />}
    </Workspace>
  );
}
