/** Pannelli dello Studio: scene, asset, contenuti, ispettore. */
import { useEffect, useMemo, useState } from 'react';
import { DEMO, uploadShared, sure } from './backend';
import { COLLECTIONS, COLLECTION_NAMES, Game as GameSchema, Clip as ClipSchema, Element as ElementSchema, Layout as LayoutSchema, NODE_CONTENT, NODE_TYPES, TOPICS, Node as NodeSchema, type Topic, type CollectionName, type Element, type Node, type NodeType, type Project } from '../../schemas';
import { fileOf, type Issue } from '../content/project';
import { activeTheme, assetUrl } from '../render/theme';
import { FormUiContext, SchemaForm, defaultsOf, jsonSchemaOf } from './SchemaForm';
import { valueLabel } from './labels';
import { patchElement } from './StageEditor';
import { patchClip } from './TimelinePanel';
import { newId, removeDoc, setDoc, usagesOf, useStudio } from './store';
import { rosterOf } from '../engine/trial';
import { blocksOf, moveBlock } from './scaletta';

const clone = <T,>(v: T): T => structuredClone(v);

/** Copia una scena con layout, timeline e contenuto propri: la copia è indipendente dall'originale. */
export function duplicateNode(p: Project, nodeId: string): { project: Project; id: string } {
  const src = p.nodes[nodeId]; const id = newId(src.id.replace(/-\d+$/, ''), Object.keys(p.nodes));
  let next = p; const node: Node = { ...clone(src), id, title: `${src.title} (copia)`, outcomes: {} };
  const copy = (c: CollectionName, ref?: string) => {
    const doc = ref ? (p[c] as Record<string, any>)[ref] : undefined; if (!doc) return ref;
    const nid = newId(id, Object.keys(next[c])); next = setDoc(next, c, { ...clone(doc), id: nid }); return nid;
  };
  node.layout = copy('layouts', src.layout); node.timeline = copy('timelines', src.timeline);
  const coll = NODE_CONTENT[src.type]; if (coll) node.content = copy(coll, src.content);
  next = setDoc(next, 'nodes', node);
  const seq = [...next.game.sequence]; seq.splice(seq.indexOf(nodeId) + 1, 0, id);
  return { project: { ...next, game: { ...next.game, sequence: seq } }, id };
}

export function deleteNode(p: Project, nodeId: string): Project {
  const n = p.nodes[nodeId];
  let next: Project = { ...removeDoc(p, 'nodes', nodeId), game: { ...p.game, sequence: p.game.sequence.filter((x) => x !== nodeId) } };
  const drop = (c: CollectionName, ref?: string) => { if (ref && (next[c] as Record<string, unknown>)[ref] && !usagesOf(next, ref, { collection: c, id: ref }).length) next = removeDoc(next, c, ref); };
  drop('layouts', n.layout); drop('timelines', n.timeline); const coll = NODE_CONTENT[n.type]; if (coll) drop(coll, n.content);
  return next;
}

const TYPE_ICON: Record<NodeType, string> = { cutscene: '🎬', radio: '📻', drive: '🚗', dialogue: '💬', quiz: '❓', puzzle: '🧩', choice: '🔀', shop: '🛒', reward: '🏅', gallery: '🖼', trial: '🥊', end: '🏁' };
const clockOf = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

export function SceneList({ project }: { project: Project }) {
  const { sel, commit, select, set } = useStudio();
  const [drag, setDrag] = useState<number | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState('');
  const seq = project.game.sequence;
  const found = (id: string) => { const n = project.nodes[id]; const k = q.trim().toLowerCase(); return !k || !n || `${n.title} ${n.id} ${valueLabel('type', n.type)}`.toLowerCase().includes(k); };
  const reorder = (from: number, to: number) => { if (to < 0 || to >= seq.length || from === to) return; const s = [...seq]; const [x] = s.splice(from, 1); s.splice(to, 0, x); commit({ ...project, game: { ...project.game, sequence: s } }); };
  const add = (type: NodeType) => {
    const template = Object.values(project.nodes).find((n) => n.type === type);
    if (template) { const r = duplicateNode(project, template.id); const seq2 = r.project.game.sequence.filter((x) => x !== r.id); seq2.splice(seq2.indexOf(sel.nodeId ?? '') + 1 || seq2.length, 0, r.id); commit({ ...r.project, game: { ...r.project.game, sequence: seq2 } }); select({ nodeId: r.id }); return; }
    const id = newId(type, Object.keys(project.nodes));
    commit({ ...setDoc(project, 'nodes', { id, title: `Nuova scena ${type}`, type, targetDurationSec: 10, skippable: true, fallback: 'default', outcomes: {}, skipIf: [], requires: [] }), game: { ...project.game, sequence: [...seq, id] } }); select({ nodeId: id });
  };
  const pick = (id: string) => { select({ nodeId: id }); set({ t: 0, playing: false, preview: false }); };
  const remove = (id: string, i: number) => { const n = project.nodes[id]; const used = usagesOf(project, id).filter((u) => u !== 'game.json'); if (sure(`Eliminare «${n.title}»?${used.length ? `\nÈ citata da: ${used.join(', ')}` : ''}`)) { commit(deleteNode(project, id)); select({ nodeId: seq[i + 1] ?? seq[i - 1] }); } };
  const blocks = blocksOf(project);
  const starts: number[] = []; seq.reduce((t, id, i) => { starts[i] = t; return t + (project.nodes[id]?.targetDurationSec ?? 0); }, 0);
  const aside = Object.values(project.nodes).filter((n) => !seq.includes(n.id));
  /** Da dove si arriva a una scena fuori scaletta: diramazione, «poi vai a» o varco chiuso. */
  const reachedFrom = (id: string) => Object.values(project.nodes).flatMap((n) => [
    ...Object.entries(n.outcomes).filter(([, t]) => t === id).map(([o]) => `${n.title} · se «${o}»`),
    ...(n.next === id ? [`dopo ${n.title}`] : []), ...(n.orElse === id ? [`${n.title} · varco chiuso`] : []),
  ]);
  const row = (id: string, i: number | null) => {
    const n = project.nodes[id]; if (!n || !found(id)) return null; const inSeq = i !== null;
    return (
      <div key={id} data-testid={`scene-${id}`} className={`scene ${sel.nodeId === id ? 'selected' : ''} ${inSeq && drag === i ? 'dragging' : ''}`} draggable={inSeq}
        onClick={() => pick(id)} onDragStart={() => inSeq && setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null && inSeq) reorder(drag, i); setDrag(null); }} onDragEnd={() => setDrag(null)}>
        <span className="n" title={valueLabel('type', n.type)}>{TYPE_ICON[n.type]}</span>
        <span className="scene-title"><b>{n.title}</b><small>{valueLabel('type', n.type)} · {n.targetDurationSec}s{inSeq ? ` · da ${clockOf(starts[i])}` : ''}{!n.skippable ? ' · 🔒' : ''}{n.requires.length ? ' · 🚧 varco' : ''}{Object.keys(n.outcomes).length ? ' · 🔀' : ''}{!inSeq ? ` · ${reachedFrom(id).join('; ') || 'non raggiunta'}` : ''}</small></span>
        <span className="scene-tools" onClick={(e) => e.stopPropagation()}>
          {inSeq ? <>
            <button title="Sposta su" disabled={i === 0} onClick={() => reorder(i, i - 1)} data-testid={`scene-up-${id}`}>↑</button>
            <button title="Sposta giù" disabled={i === seq.length - 1} onClick={() => reorder(i, i + 1)} data-testid={`scene-down-${id}`}>↓</button>
            <button title="Togli dalla scaletta (la scena resta, tra quelle fuori scaletta)" onClick={() => commit({ ...project, game: { ...project.game, sequence: seq.filter((x) => x !== id) } })} data-testid={`scene-out-${id}`}>⇣</button>
          </> : <button title="Metti in scaletta, in fondo" onClick={() => commit({ ...project, game: { ...project.game, sequence: [...seq.filter((x) => project.nodes[x]?.type !== 'end'), id, ...seq.filter((x) => project.nodes[x]?.type === 'end')] } })} data-testid={`scene-in-${id}`}>⇡</button>}
          <button title="Duplica" onClick={() => { const r = duplicateNode(project, id); commit(r.project); select({ nodeId: r.id }); }}>⧉</button>
          <button title="Elimina" onClick={() => remove(id, i ?? -1)}>✕</button>
        </span>
      </div>
    );
  };
  return (
    <div className="scene-list" data-testid="scaletta">
      <div className="search"><input type="search" placeholder="Cerca una scena…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="scene-search" /></div>
      {blocks.map((b, k) => { const shut = closed[b.key] && !q; if (q && !seq.slice(b.from, b.to + 1).some(found)) return null; const m = b.mission ? project.game.missions.findIndex((x) => x.id === b.mission) : -1; return (
        <section key={b.key} className={`block ${b.mission ? 'tappa' : 'cornice'}`} data-testid={`block-${b.key.replace('@', '')}`}>
          <header onClick={() => setClosed({ ...closed, [b.key]: !shut })}>
            <span className="caret">{shut ? '▸' : '▾'}</span>
            <span className="block-title"><b>{m >= 0 ? `${m + 1} · ` : ''}{b.title}</b><small>{b.place ? `${b.place} · ` : ''}{b.to - b.from + 1} scene · {b.sec}s · da {clockOf(starts[b.from])}</small></span>
            <span className="scene-tools" onClick={(e) => e.stopPropagation()}>
              <button title="Sposta tutto il blocco prima" disabled={k === 0} onClick={() => commit(moveBlock(project, k, -1))} data-testid={`block-up-${b.key.replace('@', '')}`}>⇈</button>
              <button title="Sposta tutto il blocco dopo" disabled={k === blocks.length - 1} onClick={() => commit(moveBlock(project, k, 1))} data-testid={`block-down-${b.key.replace('@', '')}`}>⇊</button>
              {b.mission && <button title="Nome, luogo e sottotitolo della tappa" onClick={() => select({ nodeId: sel.nodeId, game: true })}>✎</button>}
            </span>
          </header>
          {!shut && seq.slice(b.from, b.to + 1).map((id, j) => row(id, b.from + j))}
        </section>
      ); })}
      {aside.length > 0 && (
        <section className="block fuori" data-testid="block-fuori">
          <header onClick={() => setClosed({ ...closed, '@fuori': !closed['@fuori'] })}><span className="caret">{closed['@fuori'] ? '▸' : '▾'}</span><span className="block-title"><b>Fuori scaletta</b><small>sfide di strada, varchi chiusi: {aside.length} scene che si raggiungono solo per diramazione</small></span></header>
          {!closed['@fuori'] && aside.map((n) => row(n.id, null))}
        </section>
      )}
      <select className="add" value="" onChange={(e) => e.target.value && add(e.target.value as NodeType)} data-testid="scene-add">
        <option value="">+ Aggiungi scena…</option>{NODE_TYPES.map((t) => <option key={t} value={t}>{TYPE_ICON[t]} {valueLabel('type', t)}</option>)}
      </select>
    </div>
  );
}

const ID_HINT = 'bg.nome = sfondo · char.nome.pose.posa = personaggio · item.nome / prop.nome = oggetto · bg.nome.mappa = mappa di guida';
const idFrom = (name: string) => { const base = name.split(/[\\/]/).pop()!.replace(/\.[a-z0-9]+$/i, '').toLowerCase().normalize('NFD').replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, ''); return base.includes('.') ? base : `prop.${base || 'nuovo'}`; };

/** Porta nuovi asset nel gioco senza toccare file a mano: dal computer, da Figma, da un indirizzo o dalla galleria del repository. */
function ImportBox({ done }: { done: (log: string) => void }) {
  const [from, setFrom] = useState<'file' | 'figma' | 'url' | 'gallery'>('file');
  const [id, setId] = useState(''); const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [files, setFiles] = useState<{ path: string; size: number }[] | null>(null); const [q, setQ] = useState(''); const [pick, setPick] = useState('');
  useEffect(() => { if (from === 'gallery' && !files) fetch('/api/gallery').then((r) => r.json()).then((r) => setFiles(r.files ?? [])).catch(() => setFiles([])); }, [from, files]);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setError('');
    try { const r = await (await fetch('/api/import', { method: 'POST', body: JSON.stringify(body) })).json(); if (r.error || r.ok === false) setError(r.error ?? (r.log ?? '').trim().split('\n').at(-1) ?? 'Non riuscito'); else done(r.log ?? ''); }
    catch (e) { setError(String(e)); } finally { setBusy(false); }
  };
  const upload = async (list: FileList | null) => {
    if (DEMO) { // online: il file va nell'archivio condiviso, così lo vedono tutti
      setBusy(true); setError('');
      for (const f of [...(list ?? [])]) {
        const aid = list!.length === 1 && id ? id : idFrom(f.name);
        if (!/^[a-z0-9]+(?:\.[a-z0-9-]+)+$/.test(aid)) { setError('ID non valido: minuscole, numeri e punti, per esempio bg.piazza'); continue; }
        const r = await uploadShared(aid, f);
        if (r.error) setError(r.error); else { const cur = useStudio.getState().project!; useStudio.setState({ project: { ...cur, manifest: { ...cur.manifest, assets: { ...cur.manifest.assets, [aid]: r.asset! } } } }); done(`${aid} caricato: lo vedono tutti`); }
      }
      setBusy(false); return;
    }
    for (const f of [...(list ?? [])]) {
      const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(f); });
      await send({ from: 'file', id: list!.length === 1 && id ? id : idFrom(f.name), name: f.name, data });
    }
  };
  const shown = (files ?? []).filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f.path) && f.path.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  return (
    <div className="import-box" data-testid="import-box">
      <div className="tabs">{([['file', 'Dal computer'], ['figma', 'Da Figma'], ['url', 'Da indirizzo'], ['gallery', 'Galleria']] as const).filter(([k]) => !DEMO || k === 'file').map(([k, label]) => <button key={k} className={from === k ? 'on' : ''} onClick={() => { setFrom(k); setError(''); }} data-testid={`import-tab-${k}`}>{label}</button>)}</div>
      <input placeholder="ID dell'asset (per esempio bg.piazza)" value={id} onChange={(e) => setId(e.target.value.toLowerCase())} title={ID_HINT} data-testid="import-id" />
      <p className="hint">{ID_HINT}</p>
      {from === 'file' && <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files); }}>Trascina qui i file o clicca per sceglierli<br /><small>Con più file l'ID si ricava dal nome di ciascuno.</small><input type="file" multiple accept="image/*,audio/*" hidden onChange={(e) => void upload(e.target.files)} data-testid="import-input" /></label>}
      {from === 'figma' && <><input placeholder="Link al frame o al livello (Copia link in Figma)" value={url} onChange={(e) => setUrl(e.target.value)} /><p className="hint">Serve FIGMA_TOKEN in .env.local. Il link resta salvato: «⟳ Figma» riscarica l'asset quando cambia.</p><button disabled={busy || !id || !url} onClick={() => send({ from: 'figma', id, url })}>Scarica da Figma</button></>}
      {from === 'url' && <><input placeholder="https://…/immagine.png" value={url} onChange={(e) => setUrl(e.target.value)} data-testid="import-url-field" /><p className="hint">Un file immagine o audio raggiungibile dal browser: una galleria condivisa, un repository, un CDN.</p><button disabled={busy || !id || !url} onClick={() => send({ from: 'url', id, url })} data-testid="import-url-go">Scarica</button></>}
      {from === 'gallery' && <><input placeholder="Cerca nelle cartelle di assets/…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="import-gallery-q" />
        <div className="asset-grid">{shown.map((f) => <button key={f.path} className={`asset ${pick === f.path ? 'on' : ''}`} title={f.path} onClick={() => { setPick(f.path); if (!id) setId(idFrom(f.path)); }}><img src={`/api/gallery-file?path=${encodeURIComponent(f.path)}`} alt="" loading="lazy" /><span>{f.path}</span></button>)}</div>
        <p className="hint">{files ? `${shown.length} di ${files.length} file` : 'Lettura in corso…'}</p>
        <button disabled={busy || !id || !pick} onClick={() => send({ from: 'gallery', id, path: pick })} data-testid="import-gallery-go">Porta nel gioco</button></>}
      {busy && <p className="hint">Importazione in corso…</p>}{error && <p className="hint error" data-testid="import-error">{error}</p>}
    </div>
  );
}

export function AssetBrowser({ project }: { project: Project }) {
  const { sel, commit, select, set, load } = useStudio();
  const [q, setQ] = useState(''); const [importing, setImporting] = useState(false);
  const node = sel.nodeId ? project.nodes[sel.nodeId] : undefined;
  const layout = node?.layout ? project.layouts[node.layout] : undefined;
  const assets = Object.values(project.manifest.assets).filter((a) => a.kind === 'image' && a.id.includes(q.toLowerCase()));
  const use = (id: string) => {
    if (!layout) { set({ status: 'Questa scena non ha un layout su cui mettere asset.' }); return; }
    const a = project.manifest.assets[id]; const el = layout.elements.find((e) => e.id === sel.elementId);
    if (el && el.kind === 'image') { // sostituzione: stesso ID, stessa posizione e altezza; la larghezza segue le proporzioni del nuovo asset
      commit(patchElement(project, layout, el.id, { assetId: id, width: a.height ? Math.round((el.height * a.width) / a.height) : el.width })); return;
    }
    const h = Math.min(a.height || 300, id.startsWith('bg.') ? 1080 : 700); const eid = newId(id.split('.').slice(-2).join('-').replace(/[^a-z0-9-]/g, ''), layout.elements.map((e) => e.id));
    const pose = a.anchor.y === 1;
    const element: Element = { id: eid, name: id, kind: 'image', assetId: id, x: 960, y: pose ? 1010 : 540, width: a.height ? Math.round((h * a.width) / a.height) : h, height: h, rotation: 0, opacity: 1, blur: 0, flipX: false, anchorX: a.anchor.x, anchorY: a.anchor.y, visible: true, locked: false };
    commit(setDoc(project, 'layouts', { ...layout, elements: [...layout.elements, element] })); select({ nodeId: sel.nodeId, elementId: eid });
  };
  const sync = async (path: string) => { if (DEMO) { set({ status: 'La sincronizzazione degli asset funziona solo nello Studio in locale.' }); return; } set({ status: 'Sincronizzazione in corso…' }); const r = await (await fetch(path, { method: 'POST' })).json(); set({ status: (r.log ?? '').trim().split('\n').at(-1) ?? 'Fatto' }); if (r.ok) { const cur = useStudio.getState().project!; const m = (await (await fetch('/api/content')).json())['assets.manifest.json']; useStudio.setState({ project: { ...cur, manifest: m } }); } };
  return (
    <div className="asset-browser">
      <div className="row"><input placeholder="Cerca asset…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button title="Rilegge segnaposto, mappa Figma e inbox" onClick={() => sync('/api/sync-assets')}>⟳ Asset</button>
        <button title="Scarica da Figma (richiede FIGMA_TOKEN)" onClick={() => sync('/api/sync-figma')}>⟳ Figma</button>
        <button title="Aggiunge asset dal computer, da Figma, da un indirizzo o dalla galleria" className={importing ? 'on' : ''} onClick={() => setImporting(!importing)} data-testid="import-toggle">＋ {DEMO ? 'Carica' : 'Importa'}</button></div>
      {importing && <ImportBox done={async (log) => { if (DEMO) { set({ status: log }); return; } const cur = useStudio.getState().project!; const m = (await (await fetch('/api/content')).json())['assets.manifest.json']; useStudio.setState({ project: { ...cur, manifest: m } }); set({ status: `Asset importato · ${log.trim().split('\n').at(-1) ?? ''}` }); }} />}
      <p className="hint">{sel.elementId ? 'Clic: sostituisce l’asset dell’elemento selezionato.' : 'Clic: aggiunge l’asset alla scena.'}</p>
      <div className="asset-grid">
        {assets.map((a) => (
          <button key={a.id} className="asset" title={`${a.id}\n${a.width}×${a.height} · ${a.status}${a.source.nodeId ? ` · Figma ${a.source.nodeId}` : ''}`} onClick={() => use(a.id)} data-testid={`asset-${a.id}`}>
            <img src={assetUrl(project, a.id)} alt="" loading="lazy" /><span>{a.id}</span><i className={`status ${a.status}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

const TEXT_KEYS = new Set(['text', 'question', 'feedback', 'greeting', 'title', 'name', 'description']);
function replaceText(v: any, find: string, repl: string, count: { n: number }, key?: string): any {
  if (typeof v === 'string') { if (key && TEXT_KEYS.has(key) && v.includes(find)) { count.n += v.split(find).length - 1; return v.replaceAll(find, repl); } return v; }
  if (Array.isArray(v)) return v.map((x) => replaceText(x, find, repl, count));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, replaceText(x, find, repl, count, k)]));
  return v;
}

export function ContentBrowser({ project }: { project: Project }) {
  const { sel, commit, select, set } = useStudio();
  const [coll, setColl] = useState<CollectionName>('dialogues');
  const [find, setFind] = useState(''); const [repl, setRepl] = useState('');
  const [q, setQ] = useState('');
  const docs = Object.values(project[coll] as Record<string, any>).filter((d) => !q.trim() || `${d.title ?? ''} ${d.name ?? ''} ${d.id}`.toLowerCase().includes(q.trim().toLowerCase()));
  const count = { n: 0 }; if (find) for (const c of COLLECTION_NAMES) replaceText(project[c], find, repl, count);
  return (
    <div className="content-browser">
      <select value={coll} onChange={(e) => setColl(e.target.value as CollectionName)} data-testid="content-collection">
        {COLLECTION_NAMES.map((c) => <option key={c} value={c}>{COLLECTIONS[c].label} ({Object.keys(project[c]).length})</option>)}
      </select>
      <input type="search" className="doc-search" placeholder={`Cerca in ${COLLECTIONS[coll].label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="doc-list">
        {docs.map((d) => (
          <div key={d.id} className={`doc ${sel.doc?.collection === coll && sel.doc.id === d.id ? 'selected' : ''}`} onClick={() => select({ ...sel, elementId: undefined, clipId: undefined, doc: { collection: coll, id: d.id } })} data-testid={`doc-${coll}-${d.id}`}>
            <span><b>{d.title ?? d.name ?? d.id}</b><small>{d.id}</small></span>
            <button title="Duplica" onClick={(e) => { e.stopPropagation(); const id = newId(d.id.replace(/-\d+$/, ''), Object.keys(project[coll])); commit(setDoc(project, coll, { ...clone(d), id })); select({ ...sel, doc: { collection: coll, id } }); }}>⧉</button>
            <button title="Elimina" onClick={(e) => { e.stopPropagation(); const used = usagesOf(project, d.id, { collection: coll, id: d.id }); if (used.length) { set({ status: `Non eliminabile: «${d.id}» è usato da ${used.join(', ')}` }); return; } if (sure(`Eliminare «${d.id}»?`)) { commit(removeDoc(project, coll, d.id)); select({ nodeId: sel.nodeId }); } }}>✕</button>
          </div>
        ))}
      </div>
      <button className="add" onClick={() => { const id = newId('nuovo', Object.keys(project[coll])); commit(setDoc(project, coll, { ...defaultsOf(jsonSchemaOf(COLLECTIONS[coll].schema)), id } as any)); select({ ...sel, doc: { collection: coll, id } }); }}>+ Nuovo in {COLLECTIONS[coll].label}</button>
      <fieldset className="group"><legend>Trova e sostituisci nei testi</legend>
        <input placeholder="Trova" value={find} onChange={(e) => setFind(e.target.value)} data-testid="find" />
        <input placeholder="Sostituisci con" value={repl} onChange={(e) => setRepl(e.target.value)} data-testid="replace" />
        <button disabled={!count.n} data-testid="replace-all" onClick={() => { let p = project; const c2 = { n: 0 }; for (const c of COLLECTION_NAMES) p = { ...p, [c]: replaceText(p[c], find, repl, c2) }; commit(p); set({ status: `${c2.n} occorrenze sostituite` }); }}>Sostituisci {count.n} occorrenze</button>
      </fieldset>
    </div>
  );
}

/** Tutte le prove in un posto solo: domande, sfide fisiche, quiz e puzzle, raggruppate per argomento.
 *  Chi collabora ai testi lavora qui e non deve sapere in quale collezione sta un documento. */
const TRIAL_COLLECTIONS = ['trials', 'quizzes', 'puzzles'] as const;
export function TrialBrowser({ project }: { project: Project }) {
  const { sel, commit, select, set } = useStudio();
  const [topic, setTopic] = useState<Topic | 'tutte'>('tutte');
  const names = project.game.trials.topics;
  const all = TRIAL_COLLECTIONS.flatMap((coll) => Object.values(project[coll] as Record<string, any>).map((d) => ({ coll, d })));
  const scenes = (id: string, coll: CollectionName) => Object.values(project.nodes).filter((n) => NODE_CONTENT[n.type] === coll && n.content === id).map((n) => n.title);
  const kindOf = (coll: string, d: any) => (coll === 'trials' ? `${d.kind === 'domande' ? (d.questionsFrom ? `domande di «${project.trials[d.questionsFrom]?.title ?? d.questionsFrom}»` : `${d.questions.length} domande · ne chiede ${Math.min(d.ask, d.questions.length)}`) : d.kind === 'bici-pugilato' ? 'bici e pugilato' : d.kind === 'spray' ? `bomboletta · ${d.spray.posts.length} post` : d.kind}${rosterOf(project, d).length > 1 ? ` · ${rosterOf(project, d).length} sfidanti a scelta` : ''}${d.guaranteed ? ' · vittoria garantita' : ''}` : coll === 'quizzes' ? 'domanda singola' : `puzzle · ${d.kind}`);
  const add = (kind: Project['trials'][string]['kind']) => {
    const id = newId('prova', Object.keys(project.trials)), t = topic === 'tutte' ? (kind === 'domande' ? 'lavoro' : 'sport') : topic;
    commit(setDoc(project, 'trials', { ...defaultsOf(jsonSchemaOf(COLLECTIONS.trials.schema)), id, title: 'Nuova prova', topic: t, kind } as any)); select({ ...sel, doc: { collection: 'trials', id } });
  };
  return (
    <div className="content-browser trials" data-testid="trial-browser">
      <p className="hint">Qui stanno tutte le prove. Scegli un argomento, apri una prova e modifica domande, risposte e battute nel pannello a destra. «▶» la fa provare subito.</p>
      <div className="topics">{(['tutte', ...TOPICS] as const).map((t) => { const n = all.filter((x) => t === 'tutte' || x.d.topic === t).length; return <button key={t} className={topic === t ? 'on' : ''} onClick={() => setTopic(t)} data-testid={`topic-${t}`}>{t === 'tutte' ? 'Tutte' : names[t]} <small>{n}</small></button>; })}</div>
      <div className="doc-list">
        {TOPICS.filter((t) => topic === 'tutte' || topic === t).map((t) => { const docs = all.filter((x) => x.d.topic === t); return docs.length ? (
          <div key={t}><h4>{names[t]}</h4>
            {docs.map(({ coll, d }) => { const used = scenes(d.id, coll); return (
              <div key={`${coll}/${d.id}`} className={`doc ${sel.doc?.collection === coll && sel.doc.id === d.id ? 'selected' : ''}`} onClick={() => select({ ...sel, elementId: undefined, clipId: undefined, doc: { collection: coll, id: d.id } })} data-testid={`doc-${coll}-${d.id}`}>
                <span><b>{d.title ?? d.id}</b><small>{kindOf(coll, d)}{used.length ? ` · in ${used.join(', ')}` : ' · non usata'}</small></span>
                {coll === 'trials' && <button title="Prova subito" data-testid={`try-${d.id}`} onClick={(e) => { e.stopPropagation(); set({ tryTrial: d.id, preview: true, playing: false }); }}>▶</button>}
                <button title="Duplica" onClick={(e) => { e.stopPropagation(); const id = newId(d.id.replace(/-\d+$/, ''), Object.keys(project[coll])); commit(setDoc(project, coll, { ...clone(d), id })); select({ ...sel, doc: { collection: coll, id } }); }}>⧉</button>
                <button title="Elimina" onClick={(e) => { e.stopPropagation(); const u = usagesOf(project, d.id, { collection: coll, id: d.id }); if (u.length) { set({ status: `Non eliminabile: «${d.id}» è usato da ${u.join(', ')}` }); return; } if (sure(`Eliminare «${d.id}»?`)) { commit(removeDoc(project, coll, d.id)); select({ nodeId: sel.nodeId }); } }}>✕</button>
              </div>
            ); })}
          </div>
        ) : null; })}
      </div>
      <div className="row"><button className="add" onClick={() => add('domande')} data-testid="trial-add">+ Giro di domande</button><button className="add" onClick={() => add('bici')}>+ Bici</button><button className="add" onClick={() => add('pugilato')}>+ Pugilato</button><button className="add" onClick={() => add('gran-premio')}>+ Gran premio</button><button className="add" onClick={() => add('spray')} data-testid="trial-add-spray">+ Bomboletta</button></div>
    </div>
  );
}

/** Una prova mostra solo i campi del suo tipo: il resto resta nel file ma non ingombra. */
const TRIAL_PARTS: Record<string, string[]> = { domande: ['questions', 'questionsFrom', 'ask', 'shuffle', 'secondsPerQuestion', 'passAt'], bici: ['bike'], pugilato: ['boxing'], 'bici-pugilato': ['bike', 'boxing'], 'gran-premio': ['race'], spray: ['spray'] };
const trialHide = (kind: string) => [...new Set(Object.values(TRIAL_PARTS).flat())].filter((k) => !(TRIAL_PARTS[kind] ?? []).includes(k));

/** Problemi del documento aperto. `about` restringe a ciò che riguarda un elemento; le grafiche provvisorie stanno in una riga sola. */
function Issues({ issues, files, about }: { issues: Issue[]; files: string[]; about?: string }) {
  const mine = issues.filter((i) => files.includes(i.file) && (!about || i.message.includes(`«${about}»`)));
  const rough = mine.filter((i) => i.level === 'warning' && /da sistemare|segnaposto|placeholder/i.test(i.message)), real = mine.filter((i) => !rough.includes(i));
  if (!mine.length) return null;
  return (<>
    {real.length > 0 && <ul className="inline-issues">{real.map((i, k) => <li key={k} className={i.level}>{i.message}</li>)}</ul>}
    {rough.length > 0 && <details className="rough"><summary>{rough.length === 1 ? '1 grafica ancora provvisoria' : `${rough.length} grafiche ancora provvisorie`}</summary><ul className="inline-issues">{rough.map((i, k) => <li key={k}>{i.message}</li>)}</ul></details>}
  </>);
}

/** Campi di una scena che servono sempre; gli altri stanno sotto «Percorso e regole». */
const NODE_BASE = ['title', 'type', 'mission', 'layout', 'timeline', 'content', 'targetDurationSec', 'music'];
const NODE_ALL = Object.keys(jsonSchemaOf(NodeSchema).properties);

/** Ispettore: in alto la ricerca (per nome del campo o per testo contenuto) e «chiudi/apri tutto», sotto i form. */
export function Inspector(props: { project: Project; issues: Issue[]; timeline?: boolean }) {
  const { sel } = useStudio();
  const [filter, setFilter] = useState(''); const [fold, setFold] = useState({ n: 0, open: true });
  // I documenti molto grandi (gioco, città, tema) si aprono come un indice di sezioni chiuse.
  const folded = !!sel.game || (!!sel.doc && ['cities', 'themes'].includes(sel.doc.collection));
  // La ricerca vale per ciò che si sta guardando: cambiando scena o documento si riparte da tutto visibile.
  const where = `${sel.game ? 'game' : ''}/${sel.doc?.collection ?? ''}/${sel.doc?.id ?? ''}/${sel.nodeId ?? ''}/${sel.elementId ?? ''}/${sel.clipId ?? ''}/${sel.assetId ?? ''}`;
  useEffect(() => setFilter(''), [where]);
  const ui = useMemo(() => ({ filter: filter.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), fold, folded }), [filter, fold, folded]);
  return (
    <FormUiContext.Provider value={ui}>
      {!sel.assetId && <div className="inspector-bar">
        <input type="search" placeholder="Cerca un campo o un testo…" value={filter} onChange={(e) => setFilter(e.target.value)} data-testid="inspector-search" />
        <button title="Chiudi tutte le sezioni" onClick={() => setFold({ n: fold.n + 1, open: false })}>⊟</button>
        <button title="Apri tutte le sezioni" onClick={() => setFold({ n: fold.n + 1, open: true })}>⊞</button>
      </div>}
      <InspectorBody key={where} {...props} />
    </FormUiContext.Provider>
  );
}

function AssetInspector({ project, id }: { project: Project; id: string }) {
  const { sel, select } = useStudio();
  const uses = useMemo(() => usagesOf(project, id), [project, id]);
  const asset = project.manifest.assets[id];
  if (!asset) return <div className="inspector">Risorsa non disponibile.</div>;
  const url = assetUrl(project, id);
  return (
    <div className="inspector asset-inspector" data-testid="inspector-asset">
      <button onClick={() => select({ nodeId: sel.nodeId })}>← Torna alla scena</button>
      <h3>{asset.kind === 'audio' ? 'Risorsa audio' : 'Risorsa grafica'}</h3>
      <p className="asset-title">{id}</p>
      {asset.kind === 'audio' ? <audio controls preload="metadata" src={url} aria-label={id} /> : <img src={url} alt={id} />}
      <dl>
        <dt>Stato</dt><dd>{valueLabel('status', asset.status)}</dd>
        {asset.kind === 'image' && <><dt>Dimensioni</dt><dd>{asset.width} × {asset.height} px</dd></>}
        <dt>File</dt><dd>{asset.path}</dd>
      </dl>
      <h3>Dove si usa</h3>
      {uses.length ? <ul>{uses.map((file) => {
        const [collection, docId] = file.split('/') as [CollectionName, string];
        const doc = project[collection]?.[docId];
        const label = doc && (('title' in doc && doc.title) || ('name' in doc && doc.name));
        return <li key={file}><button onClick={() => select(
          file === 'game.json' ? { nodeId: sel.nodeId, game: true }
            : collection === 'nodes' ? { nodeId: docId }
              : { nodeId: sel.nodeId, doc: { collection, id: docId } }
        )}>{label || docId || 'Impostazioni del gioco'}</button></li>;
      })}</ul> : <p className="hint">Nessun riferimento nei contenuti dello Studio.</p>}
    </div>
  );
}

function focusSection(id: string) {
  const heading = document.getElementById(id);
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: 'nearest' });
}

function InspectorBody({ project, issues, timeline }: { project: Project; issues: Issue[]; timeline?: boolean }) {
  const { sel, commit, select } = useStudio();
  if (sel.assetId) return <AssetInspector project={project} id={sel.assetId} />;
  const node = sel.nodeId ? project.nodes[sel.nodeId] : undefined;
  const layout = node?.layout ? project.layouts[node.layout] : undefined;
  const tl = node?.timeline ? project.timelines[node.timeline] : undefined;
  const ctx = { project, layoutId: layout?.id };

  const clip = sel.game ? undefined : tl?.tracks.flatMap((t) => t.clips).find((c) => c.id === sel.clipId);
  if (tl && clip) return (
    <div className="inspector" data-testid="inspector-clip">
      <h3>{valueLabel('type', clip.type)} <small>clip · {clip.id}</small></h3>
      <div className="row">
        <button onClick={() => { const id = newId(clip.type, tl.tracks.flatMap((t) => t.clips.map((c) => c.id))); commit(setDoc(project, 'timelines', { ...tl, tracks: tl.tracks.map((t) => (t.clips.includes(clip) ? { ...t, clips: [...t.clips, { ...clone(clip), id, startMs: clip.startMs + clip.durationMs }] } : t)) })); select({ ...sel, clipId: id }); }}>⧉ Duplica</button>
        <button onClick={() => { commit(setDoc(project, 'timelines', patchClip(tl, clip.id, null))); select({ nodeId: sel.nodeId }); }}>✕ Elimina</button>
      </div>
      <Issues issues={issues} files={[fileOf('timelines', tl.id)]} />
      <SchemaForm schema={ClipSchema} value={clip} ctx={ctx} onChange={(v) => commit(setDoc(project, 'timelines', patchClip(tl, clip.id, v)), `form:clip:${clip.id}`)} />
    </div>
  );

  const el = sel.game ? undefined : layout?.elements.find((e) => e.id === sel.elementId);
  if (layout && el) {
    const i = layout.elements.indexOf(el);
    const order = (to: number) => { const list = layout.elements.filter((e) => e !== el); list.splice(Math.max(0, Math.min(list.length, to)), 0, el); commit(setDoc(project, 'layouts', { ...layout, elements: list })); };
    return (
      <div className="inspector" data-testid="inspector-element">
        <div className="row"><button onClick={() => select({ nodeId: sel.nodeId })}>← Scena</button></div>
        <h3>{el.name} <small>{valueLabel('kind', el.kind)} · {el.id}</small></h3>
        <div className="row">
          <button title="Porta in primo piano" onClick={() => order(layout.elements.length)}>⤒</button>
          <button title="Avanti di un livello" onClick={() => order(i + 1)}>↑</button>
          <button title="Indietro di un livello" onClick={() => order(i - 1)}>↓</button>
          <button title="Porta in fondo" onClick={() => order(0)}>⤓</button>
          <button title="Duplica" onClick={() => { const id = newId(el.id.replace(/-\d+$/, ''), layout.elements.map((e) => e.id)); commit(setDoc(project, 'layouts', { ...layout, elements: [...layout.elements, { ...clone(el), id, x: el.x + 40, y: el.y + 40 }] })); select({ ...sel, elementId: id }); }}>⧉</button>
          <button title="Elimina" data-testid="element-delete" onClick={() => {
            const clips = tl?.tracks.flatMap((t) => t.clips).filter((c) => c.target === el.id) ?? [];
            if (clips.length && !sure(`«${el.name}» è usato da ${clips.length} clip della timeline. Eliminare anche quelli?`)) return;
            let p = setDoc(project, 'layouts', { ...layout, elements: layout.elements.filter((e) => e !== el) });
            if (tl && clips.length) p = setDoc(p, 'timelines', { ...tl, tracks: tl.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.target !== el.id) })) });
            commit(p); select({ nodeId: sel.nodeId });
          }}>✕</button>
        </div>
        <Issues issues={issues} files={[fileOf('layouts', layout.id)]} about={el.name} />
        <SchemaForm schema={ElementSchema} value={el} ctx={{ ...ctx, overrides: { fontToken: { enum: Object.keys(activeTheme(project).fonts) } }, hide: el.kind === 'image' ? ['text', 'fontSize', 'fontToken', 'align', 'radius', 'color'] : el.kind === 'text' ? ['assetId', 'radius', 'flipX'] : ['assetId', 'text', 'fontSize', 'fontToken', 'align', 'flipX'] }}
          onChange={(v) => commit(patchElement(project, layout, el.id, v), `form:el:${el.id}`)} />
      </div>
    );
  }

  if (!sel.game && sel.doc && (project[sel.doc.collection] as Record<string, any>)[sel.doc.id]) {
    const { collection, id } = sel.doc; const doc = (project[collection] as Record<string, any>)[id];
    return (
      <div className="inspector" data-testid="inspector-doc">
        <h3>{COLLECTIONS[collection].label} <small>{id}</small></h3>
        <div className="row"><button onClick={() => select({ nodeId: sel.nodeId })}>← Torna alla scena</button></div>
        <Issues issues={issues} files={[fileOf(collection, id)]} />
        <SchemaForm schema={COLLECTIONS[collection].schema} value={doc} ctx={collection === 'trials' ? { ...ctx, hide: trialHide(doc.kind) } : ctx} onChange={(v) => commit(setDoc(project, collection, v), `form:${collection}:${id}`)} />
      </div>
    );
  }

  if (sel.game) return (
    <div className="inspector" data-testid="inspector-game">
      <h3>Gioco <small>game.json</small></h3>
      <div className="row"><button onClick={() => select({ nodeId: sel.nodeId })}>← Torna alla scena</button></div>
      <Issues issues={issues} files={['game.json']} />
      <SchemaForm schema={GameSchema} value={project.game} ctx={{ ...ctx, hide: ['schemaVersion', 'id', 'canvas', 'sequence'] }} onChange={(v) => commit({ ...project, game: v }, 'form:game')} />
    </div>
  );
  if (!node) return <div className="inspector">Seleziona una scena.</div>;
  const coll = NODE_CONTENT[node.type]; const content = coll && node.content ? (project[coll] as Record<string, any>)[node.content] : undefined;
  const addEl = (kind: 'text' | 'rect') => {
    if (!layout) return; const id = newId(kind === 'text' ? 'testo' : 'forma', layout.elements.map((e) => e.id));
    const e: Element = { id, name: kind === 'text' ? 'Testo' : 'Forma', kind, x: 960, y: 540, width: kind === 'text' ? 800 : 400, height: kind === 'text' ? 100 : 300, rotation: 0, opacity: 1, blur: 0, flipX: false, anchorX: 0.5, anchorY: 0.5, visible: true, locked: false,
      ...(kind === 'text' ? { text: 'Nuovo testo', color: 'token:text', fontSize: 56, fontToken: 'heading', align: 'center' as const } : { color: 'token:surface', radius: 20 }) };
    commit(setDoc(project, 'layouts', { ...layout, elements: [...layout.elements, e] })); select({ nodeId: node.id, elementId: id });
  };
  return (
    <div className="inspector" data-testid="inspector-node">
      <h3>{TYPE_ICON[node.type]} Scena <small>{valueLabel('type', node.type)} · {node.id}</small></h3>
      <nav className="scene-quick-links" aria-label="Vai alla sezione della scena">
        {content && coll && <button onClick={() => focusSection('scene-content-heading')}>{COLLECTIONS[coll].label}</button>}
        {layout && <button onClick={() => focusSection('scene-layout-heading')}>Livelli <small>{layout.elements.length}</small></button>}
        <button onClick={() => {
          const rules = document.getElementById('scene-rules');
          if (rules instanceof HTMLDetailsElement) rules.open = true;
          focusSection('scene-rules-heading');
        }}>Percorso e regole</button>
        {tl && timeline && <button onClick={() => focusSection('scene-timeline')}>Timeline <small>{tl.tracks.length}</small></button>}
      </nav>
      <Issues issues={issues} files={[fileOf('nodes', node.id)]} />
      <SchemaForm schema={NodeSchema} value={node} ctx={{ ...ctx, hide: [...NODE_ALL.filter((k) => !NODE_BASE.includes(k)), ...(coll ? [] : ['content'])], overrides: { content: coll ? { ref: coll, title: `Contenuto: ${COLLECTIONS[coll].label.toLowerCase()}` } : {} } }}
        onChange={(v) => commit(setDoc(project, 'nodes', v), `form:node:${node.id}`)} />
      <details className="advanced" id="scene-rules" data-testid="node-advanced" open={Object.keys(node.outcomes).length + node.requires.length > 0 || !!node.next || !!node.orElse || undefined}>
        <summary id="scene-rules-heading">Percorso e regole <small>{[Object.keys(node.outcomes).length ? 'diramazioni' : '', node.requires.length ? 'varco' : '', node.next ? 'poi vai a' : '', !node.skippable ? 'non si salta' : ''].filter(Boolean).join(' · ') || 'saltare, diramazioni, varco'}</small></summary>
        <SchemaForm schema={NodeSchema} value={node} ctx={{ ...ctx, hide: [...NODE_BASE, 'skipIf'], overrides: { id: { title: 'ID (nome interno: non si cambia)', readOnly: true } } }}
          onChange={(v) => commit(setDoc(project, 'nodes', v), `form:node:${node.id}`)} />
      </details>
      {content && coll && <>
        <h3 id="scene-content-heading" tabIndex={-1}>{COLLECTIONS[coll].label} <small>{content.id}</small></h3>
        <Issues issues={issues} files={[fileOf(coll, content.id)]} />
        <div data-testid="content-form"><SchemaForm schema={COLLECTIONS[coll].schema} value={content} ctx={ctx} onChange={(v) => commit(setDoc(project, coll, v), `form:${coll}:${content.id}`)} /></div>
      </>}
      {layout ? <>
        <h3 id="scene-layout-heading" tabIndex={-1}>Scenografia <small>layout · {layout.id}</small></h3>
        <Issues issues={issues} files={[fileOf('layouts', layout.id)]} />
        <div className="row"><button onClick={() => addEl('text')}>+ Testo</button><button onClick={() => addEl('rect')}>+ Forma</button></div>
        <SchemaForm schema={LayoutSchema} value={layout} ctx={{ ...ctx, hide: ['id', 'elements'] }} onChange={(v) => commit(setDoc(project, 'layouts', v), `form:layout:${layout.id}`)} />
        <p className="hint">Livelli, dal più vicino al più lontano. Clic per selezionare; sul canvas si trascinano e si ridimensionano.</p>
        <div className="layers">
          {[...layout.elements].reverse().map((e) => (
            <div key={e.id} className="layer" onClick={() => select({ nodeId: node.id, elementId: e.id })} data-testid={`layer-${e.id}`}>
              <button title="Visibilità" onClick={(ev) => { ev.stopPropagation(); commit(patchElement(project, layout, e.id, { visible: !e.visible })); }}>{e.visible ? '👁' : '–'}</button>
              <button title="Blocco" onClick={(ev) => { ev.stopPropagation(); commit(patchElement(project, layout, e.id, { locked: !e.locked })); }}>{e.locked ? '🔒' : '·'}</button>
              <span>{e.name}</span><small>{valueLabel('kind', e.kind)}</small>
            </div>
          ))}
        </div>
      </> : node.type !== 'drive' && <button className="add" onClick={() => { const id = newId(node.id, Object.keys(project.layouts)); commit(setDoc(setDoc(project, 'layouts', { id, title: node.title, background: 'token:bg', elements: [] }), 'nodes', { ...node, layout: id })); }}>+ Crea layout</button>}
    </div>
  );
}
