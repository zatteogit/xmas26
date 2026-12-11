import { useEffect, useMemo, useRef, useState } from 'react';
import { COLLECTIONS, COLLECTION_NAMES, type Project } from '../../schemas';
import { type Selection } from './store';
import { valueLabel } from './labels';

type Result = { key: string; title: string; category: string; terms?: string; text?: string; target: Selection };

const searchable = (text: string) => text.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[._-]/g, ' ');

function textValues(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(textValues);
  return [];
}

function projectIndex(project: Project): Result[] {
  return [
    { key: 'game', title: 'Impostazioni del gioco', category: 'Progetto', terms: 'Titolo durata testi interfaccia crediti fisica auto regia', target: { game: true } },
    ...COLLECTION_NAMES.flatMap((collection) => Object.values(project[collection]).map((doc): Result => {
      const title = ('title' in doc && doc.title) || ('name' in doc && doc.name) || doc.id;
      const category = collection === 'nodes' && 'type' in doc ? valueLabel('type', doc.type) : COLLECTIONS[collection].label;
      return {
        key: collection + '/' + doc.id, title, category, terms: doc.id,
        text: searchable(textValues(doc).join(' ')),
        target: collection === 'nodes' ? { nodeId: doc.id } : { doc: { collection, id: doc.id } },
      };
    })),
    ...Object.values(project.manifest.assets).map((asset): Result => ({
      key: 'asset/' + asset.id, title: asset.id, category: asset.kind === 'audio' ? 'Risorsa audio' : 'Risorsa grafica',
      target: { assetId: asset.id },
    })),
  ];
}

export function ProjectSearch({ project, onClose, onSelect }: {
  project: Project; onClose: () => void; onSelect: (target: Selection) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const index = useMemo(() => projectIndex(project), [project]);
  const start = useMemo(() => {
    const byKey = new Map(index.map((entry) => [entry.key, entry]));
    return ['game', ...project.game.sequence.map((id) => 'nodes/' + id)].flatMap((key) => byKey.get(key) ?? []);
  }, [index, project.game.sequence]);
  const normalized = searchable(query).trim();
  const words = normalized ? normalized.split(/\s+/) : [];
  const matches = words.length ? index.flatMap((result) => {
    const title = searchable(result.title);
    const all = searchable([result.title, result.category, result.terms].join(' '));
    const direct = words.every((word) => all.includes(word));
    if (!direct && !result.text?.includes(normalized)) return [];
    return [{ result, rank: title === normalized ? 0 : title.startsWith(normalized) ? 1 : title.includes(normalized) ? 2 : direct ? 3 : 4 }];
  }).sort((a, b) => a.rank - b.rank).map(({ result }) => result)
    : start;
  const visible = matches.slice(0, 30);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => { if (el.open) el.close(); };
  }, []);
  useEffect(() => {
    dialog.current?.querySelector('#project-result-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active, query]);

  return (
    <dialog ref={dialog} className="project-search" aria-labelledby="project-search-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="project-search-inner">
        <header><h2 id="project-search-title">Vai a…</h2><button onClick={onClose} aria-label="Chiudi ricerca">Esc</button></header>
        <input type="search" autoFocus role="combobox" aria-label="Cerca nel progetto" aria-expanded="true" aria-autocomplete="list"
          aria-controls="project-results" aria-activedescendant={visible[active] ? 'project-result-' + active : undefined}
          placeholder="Cerca scene, personaggi, negozi, musica…" value={query} data-testid="project-search-input"
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && visible[active]) {
              event.preventDefault();
              onSelect(visible[active].target);
            }
            if (visible.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              const delta = event.key === 'ArrowDown' ? 1 : -1;
              setActive((active + delta + visible.length) % visible.length);
            }
          }} />
        <ul id="project-results" role="listbox" aria-label="Risultati nel progetto">
          {visible.map((result, i) => <li id={'project-result-' + i} key={result.key} role="option"
            aria-selected={i === active} onPointerDown={(event) => event.preventDefault()}
            onClick={() => onSelect(result.target)}><strong>{result.title}</strong><small>{result.category}</small></li>)}
        </ul>
        <footer aria-live="polite">{matches.length
          ? words.length ? (matches.length > visible.length ? `${visible.length} di ${matches.length} risultati · restringi la ricerca` : matches.length === 1 ? '1 risultato' : `${matches.length} risultati`) : 'Scene e impostazioni'
          : 'Nessun risultato'}</footer>
      </div>
    </dialog>
  );
}
