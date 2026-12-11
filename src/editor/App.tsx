/** Xmas26 Studio: sinistra scene/asset/contenuti, centro canvas o anteprima, destra ispettore, in basso timeline. */
import { useEffect, useMemo, useState } from 'react';
import { DEMO, resetDemo, sure } from './backend';
import { pathDurations } from '../content/validate';
import { initialState } from '../engine/state';
import { projectToFiles } from '../content/project';
import type { Project } from '../../schemas';
import { Player } from '../ui/Player';
import { AssetBrowser, ContentBrowser, Inspector, SceneList, TrialBrowser } from './panels';
import { StageEditor, patchElement } from './StageEditor';
import { patchClip } from './TimelinePanel';
import { TimelinePanel } from './TimelinePanel';
import { diffFiles, issuesOf, setDoc, useStudio } from './store';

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
        <p className="hint">{useStudio.getState().where === 'disk' ? <>Prima di scrivere, le versioni attuali vengono copiate in <code>.studio/backups/</code>.</> : useStudio.getState().where === 'github' ? 'Si salva come commit su GitHub: lo vedono tutti, persone e agenti, e resta nella cronologia del repository.' : useStudio.getState().where === 'shared' ? 'Si salva nell’archivio condiviso: chi ha lo Studio aperto vede subito le modifiche.' : 'Si salva solo in questo browser.'}</p>
        <div className="row end"><button onClick={onClose}>Annulla</button><button className="primary" data-testid="save-confirm" onClick={async () => { await save(); onClose(); }}>Salva {Object.keys(write).length + remove.length} file</button></div>
      </div>
    </div>
  );
}

export function App() {
  const s = useStudio();
  const [tab, setTab] = useState<Tab>('scene');
  const [saving, setSaving] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [fixtureCredits, setFixtureCredits] = useState<number | ''>('');
  useEffect(() => { s.load(); }, []);
  const project = s.project;
  const issues = useMemo(() => (project ? issuesOf(project) : []), [project]);
  const dirty = useMemo(() => { if (!project) return 0; const d = diffFiles(s.disk, projectToFiles(project)); return Object.keys(d.write).length + d.remove.length; }, [project, s.disk]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const st = useStudio.getState(); const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && k === 's') { e.preventDefault(); setSaving(true); return; }
      if (typing || st.preview || !st.project) return;
      const p = st.project; const node = st.sel.nodeId ? p.nodes[st.sel.nodeId] : undefined;
      const layout = node?.layout ? p.layouts[node.layout] : undefined; const tl = node?.timeline ? p.timelines[node.timeline] : undefined;
      if (e.key === ' ') { e.preventDefault(); st.set({ playing: !st.playing }); return; }
      const el = layout?.elements.find((x) => x.id === st.sel.elementId);
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel.clipId && tl) { st.commit(setDoc(p, 'timelines', patchClip(tl, st.sel.clipId, null))); st.select({ nodeId: st.sel.nodeId }); return; }
      if (el && layout && !el.locked && e.key.startsWith('Arrow')) {
        e.preventDefault(); const d = e.shiftKey ? 10 : 1;
        st.commit(patchElement(p, layout, el.id, { x: el.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), y: el.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0) }), `nudge:${el.id}`);
      }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);

  if (!project) return <div className="loading">Carico i contenuti…</div>;
  const nodeId = s.sel.nodeId && project.nodes[s.sel.nodeId] ? s.sel.nodeId : project.game.sequence[0];
  const errors = issues.filter((i) => i.level === 'error').length;
  const d = pathDurations(project);
  const fixture = fixtureCredits === '' ? undefined : { ...initialState(project, nodeId), credits: fixtureCredits };
  return (
    <div className="studio">
      <header className="topbar">
        <b>Xmas26 Studio</b>
        <button onClick={s.undo} disabled={!s.past.length} title="Annulla (Ctrl+Z)" data-testid="undo">↶ Annulla</button>
        <button onClick={s.redo} disabled={!s.future.length} title="Ripeti (Ctrl+Shift+Z)" data-testid="redo">↷ Ripeti</button>
        <button className={dirty ? 'primary' : ''} disabled={!dirty || errors > 0} onClick={() => setSaving(true)} title={errors ? 'Correggi gli errori prima di salvare' : 'Salva (Ctrl+S)'} data-testid="save">{dirty ? `Salva (${dirty})` : 'Salvato'}</button>
        <button onClick={() => (!dirty || sure('Scartare le modifiche non salvate e rileggere dal disco?')) && s.load()} title="Rilegge i file dal disco">⟲ Ricarica</button>
        <span className={`budget ${d.nominal > project.game.budget.nominalSec ? 'late' : ''}`} title="Percorso nominale / budget · massimo / limite" data-testid="budget">⏱ {d.nominal}s / {project.game.budget.nominalSec}s · max {d.max}s / {project.game.budget.maxSec}s</span>
        <button className={`issues-btn ${errors ? 'ko' : issues.length ? 'warn' : 'ok'}`} onClick={() => setShowIssues(!showIssues)} data-testid="issues">{errors ? `✖ ${errors} errori` : issues.length ? `⚠ ${issues.length} avvisi` : '✔ Valido'}</button>
        <span className={`where ${s.where}`} data-testid="where" title={s.where === 'github' ? 'Ogni salvataggio è un commit su GitHub: lo vedono tutti, persone e agenti' : s.where === 'shared' ? 'Ciò che salvi e carichi lo vedono tutti quelli che aprono lo Studio' : s.where === 'disk' ? 'Si scrive nei file del repository' : 'Archivio condiviso non raggiungibile: le modifiche restano in questo browser'}>{s.where === 'github' ? '● GitHub' : s.where === 'shared' ? '● Condiviso' : s.where === 'disk' ? '● File locali' : '○ Solo questo browser'}</span>
        {DEMO && s.where === 'browser' && <button title="Butta le modifiche e torna ai contenuti originali" onClick={() => { resetDemo(); s.discardDraft(); void s.load(); }}>Versione di prova · ripristina</button>}
        <span className="status" data-testid="status">{s.status}</span>
        <span className="spacer" />
        <label title="Stato di prova per l'anteprima">Crediti di prova <input type="number" value={fixtureCredits} placeholder="—" onChange={(e) => setFixtureCredits(e.target.value === '' ? '' : Number(e.target.value))} /></label>
        <button className="primary" onClick={() => s.set({ preview: !s.preview, tryTrial: undefined, playing: false })} data-testid="preview">{s.preview ? '■ Torna a modificare' : '▶ Gioca da qui'}</button>
      </header>
      {s.draft && <div className="banner">C'è una bozza non salvata di una sessione precedente. <button onClick={s.restoreDraft} data-testid="draft-restore">Ripristina</button><button onClick={s.discardDraft}>Scarta</button></div>}
      {showIssues && <div className="issues-panel">{issues.length ? issues.map((i, k) => <div key={k} className={i.level}><code>{i.file}</code> {i.message}</div>) : 'Nessun problema.'}</div>}
      <aside className="pane-left">
        <nav className="tabs">{(['scene', 'prove', 'asset', 'contenuti'] as Tab[]).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)} data-testid={`tab-${t}`}>{t[0].toUpperCase() + t.slice(1)}</button>)}
          <button onClick={() => s.select({ ...s.sel, elementId: undefined, clipId: undefined, doc: { collection: 'themes', id: project.game.theme } })} data-testid="tab-tema">Tema</button>
          <button onClick={() => s.select({ nodeId: s.sel.nodeId, game: true })} data-testid="tab-gioco">Gioco</button></nav>
        {tab === 'scene' && <SceneList project={project} />}
        {tab === 'prove' && <TrialBrowser project={project} />}
        {tab === 'asset' && <AssetBrowser project={project} />}
        {tab === 'contenuti' && <ContentBrowser project={project} />}
      </aside>
      <main className="pane-center">
        {s.preview
          ? (errors ? <div className="empty">Correggi gli errori per provare il gioco.</div> : s.tryTrial && project.trials[s.tryTrial] ? <Player key={`try-${s.tryTrial}`} project={tryProject(project, s.tryTrial)} mode="play" director={false} /> : <Player key={nodeId} project={project} from={nodeId} state={fixture} mode="play" />)
          : <StageEditor project={project} nodeId={nodeId} />}
      </main>
      <aside className="pane-right"><Inspector project={project} issues={issues} /></aside>
      <footer className="pane-bottom"><TimelinePanel project={project} nodeId={nodeId} /></footer>
      {saving && dirty > 0 && <SaveDialog onClose={() => setSaving(false)} />}
    </div>
  );
}
