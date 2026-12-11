/**
 * Form generati dagli schemi (JSON Schema prodotto da Zod).
 * Un campo aggiunto in schemas/ compare qui senza scrivere interfaccia.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { CAMERA_TARGET, type CollectionName, type Project } from '../../schemas';
import { assetUrl } from '../render/theme';
import { keyLabel, splitLabel, valueLabel } from './labels';

type JS = Record<string, any>;
export type FormCtx = { project: Project; layoutId?: string; overrides?: Record<string, JS>; hide?: string[] };
type FieldProps = { schema: JS; value: any; onChange: (v: any) => void; label?: string; required?: boolean; ctx: FormCtx; parent?: any; name?: string; depth?: number };

/** Comandi comuni a tutti i form dell'ispettore: ricerca e «comprimi/espandi tutto». */
export type FormUi = { filter: string; fold: { n: number; open: boolean }; folded: boolean };
export const FormUiContext = createContext<FormUi>({ filter: '', fold: { n: 0, open: true }, folded: false });

const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Vero se il campo, o qualcosa al suo interno, corrisponde alla ricerca: per nome o per contenuto. */
function matches(schema: JS, label: string | undefined, value: any, q: string): boolean {
  if (!q) return true;
  if (label && norm(label).includes(q)) return true;
  if (schema.oneOf) return (schema.oneOf as JS[]).some((o) => matches(o, undefined, value, q));
  if (schema.type === 'array') return (value ?? []).some((v: any) => matches(schema.items ?? {}, undefined, v, q));
  if (schema.type === 'object' && schema.additionalProperties) return Object.entries(value ?? {}).some(([k, v]) => norm(k).includes(q) || matches(schema.additionalProperties, undefined, v, q));
  if (schema.type === 'object') return Object.entries<JS>(schema.properties ?? {}).some(([k, s]) => matches(s, s.title ?? keyLabel(k), value?.[k], q));
  return value !== undefined && value !== null && typeof value !== 'object' && norm(value).includes(q);
}

/** Con una ricerca attiva, ciò che è stato trovato resta visibile anche mentre lo si modifica (altrimenti il campo sparirebbe sotto le dita). */
function useSticky(q: string) {
  const seen = useRef<{ q: string; keys: Set<string | number> }>({ q, keys: new Set() });
  if (seen.current.q !== q) seen.current = { q, keys: new Set() };
  return (key: string | number, found: boolean) => { if (found) seen.current.keys.add(key); return found || seen.current.keys.has(key); };
}

/** Sezione che si apre e si chiude. Con una ricerca attiva resta aperta. */
function Fold({ className, title, hint, count, startOpen, tools, children }: { className: string; title: ReactNode; hint?: string; count?: number; startOpen: boolean; tools?: ReactNode; children: ReactNode }) {
  const ui = useContext(FormUiContext);
  const [open, setOpen] = useState(startOpen);
  useEffect(() => { if (ui.fold.n) setOpen(ui.fold.open); }, [ui.fold]);
  const shown = open || !!ui.filter;
  return (
    <section className={`${className} fold ${shown ? 'open' : 'shut'}`}>
      <header className="fold-head" onClick={() => setOpen(!shown)} title={hint}>
        <span className="caret">{shown ? '▾' : '▸'}</span><span className="fold-title">{title}</span>
        {count !== undefined && <small className="count">{count}</small>}
        {tools && <span className="fold-tools" onClick={(e) => e.stopPropagation()}>{tools}</span>}
      </header>
      {shown && <div className="fold-body">{hint && <small className="field-hint">{hint}</small>}{children}</div>}
    </section>
  );
}

const ASSET_GROUPS: Record<string, string> = { bg: 'Fondali', char: 'Personaggi', prop: 'Oggetti di scena', item: 'Oggetti del negozio', vehicle: 'Veicoli', music: 'Musica', sfx: 'Suoni', eur: 'Città', outfit: 'Guardaroba', reward: 'Premi', tributo: 'Tributo', ui: 'Interfaccia' };
/** Riassunto di una voce di elenco: quello che basta per riconoscerla da chiusa. */
const summaryOf = (item: any, p: Project): string => {
  if (item === null || typeof item !== 'object') return String(item ?? '');
  const who = item.speaker && p.characters[item.speaker] ? `${p.characters[item.speaker].name}: ` : '';
  const text = item.text ?? item.question ?? item.title ?? item.label ?? item.name ?? (item.item && p.items[item.item]?.name) ?? (item.character && p.characters[item.character]?.name) ?? item.match ?? item.id ?? item.type ?? '';
  return `${who}${String(text)}`.slice(0, 80);
};

const cache = new WeakMap<object, JS>();
export const jsonSchemaOf = (schema: z.ZodType): JS => { let j = cache.get(schema); if (!j) cache.set(schema, (j = z.toJSONSchema(schema, { io: 'input' }) as JS)); return j; };

let seq = 0;
export function defaultsOf(s: JS): any {
  if (s.default !== undefined) return structuredClone(s.default);
  if (s.oneOf) return defaultsOf(s.oneOf[0]);
  if (s.const !== undefined) return s.const;
  if (s.enum) return s.enum[0];
  if (s.type === 'object') return Object.fromEntries(Object.entries<JS>(s.properties ?? {}).filter(([k, v]) => s.required?.includes(k) || v.default !== undefined).map(([k, v]) => [k, k === 'id' ? `n${Date.now().toString(36)}${seq++}` : defaultsOf(v)]));
  if (s.type === 'array') return [];
  if (s.type === 'number' || s.type === 'integer') return Math.max(0, s.minimum > -1e9 ? s.minimum : 0);
  if (s.type === 'boolean') return false;
  return '';
}

const docLabel = (d: any) => d.title ?? d.name ?? d.id;

function StringField({ schema, value, onChange, required, ctx, parent, name }: FieldProps) {
  const p = ctx.project; const v = value ?? '';
  const set = (x: string) => onChange(x === '' && !required ? undefined : x);
  const select = (options: [string, string][]) => (
    <select value={v} onChange={(e) => set(e.target.value)}>
      {(!required || !options.some(([id]) => id === v)) && <option value="">—</option>}
      {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  );
  if (schema.enum) return select(schema.enum.map((e: string) => [e, valueLabel(name, e)]));
  if (schema.ref) return select(Object.values(p[schema.ref as CollectionName] as Record<string, any>).map((d) => [d.id, docLabel(d)]));
  if (schema.widget === 'asset') return (
    <span className="asset-field">
      {v && p.manifest.assets[v]?.kind === 'image' && <img src={assetUrl(p, v)} alt="" />}
      <select value={v} onChange={(e) => set(e.target.value)}>
        {(!required || !p.manifest.assets[v]) && <option value="">— nessuno —</option>}
        {[...new Set(Object.keys(p.manifest.assets).map((id) => id.split('.')[0]))].sort().map((g) => (
          <optgroup key={g} label={ASSET_GROUPS[g] ?? g}>{Object.keys(p.manifest.assets).filter((id) => id.split('.')[0] === g).sort().map((id) => <option key={id} value={id}>{id}</option>)}</optgroup>
        ))}
      </select>
    </span>
  );
  if (schema.widget === 'element') return select([[CAMERA_TARGET, 'Camera'], ...((ctx.layoutId ? p.layouts[ctx.layoutId]?.elements : []) ?? []).map((e): [string, string] => [e.id, e.name])]);
  if (schema.widget === 'pose') return select(Object.keys(p.characters[parent?.speaker ?? parent?.character ?? parent?.challenger ?? parent?.keeper]?.poses ?? {}).map((k) => [k, valueLabel('pose', k)]));
  if (schema.widget === 'mission') return select(p.game.missions.map((m): [string, string] => [m.id, `${m.title} · ${m.place}`]));
  if (schema.widget === 'color') {
    const tokens = Object.keys(Object.values(p.themes)[0]?.colors ?? {});
    return (
      <span className="color-field">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} onChange={(e) => set(e.target.value)} />
        <input value={v} onChange={(e) => set(e.target.value)} list="tokens" placeholder="#hex o token:nome" />
        <datalist id="tokens">{tokens.map((t) => <option key={t} value={`token:${t}`} />)}</datalist>
      </span>
    );
  }
  if (schema.widget === 'textarea') return <textarea value={v} rows={2} onChange={(e) => set(e.target.value)} />;
  return <input value={v} readOnly={schema.readOnly} onChange={(e) => set(e.target.value)} />;
}

function ListField({ schema, value, onChange, label, ctx, name, depth = 0 }: FieldProps) {
  const ui = useContext(FormUiContext);
  const list: any[] = value ?? [];
  const move = (i: number, d: number) => { const n = [...list]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  const { label: title, hint } = splitLabel(label ?? '');
  const sticky = useSticky(ui.filter);
  // Le voci con molti campi si possono chiudere; quelle piccole (una risposta, un punto) restano sempre in vista.
  const rich = !!schema.items?.oneOf || (schema.items?.type === 'object' && Object.keys(schema.items.properties ?? {}).filter((k) => k !== 'id').length > 3);
  const tools = (item: any, i: number) => (<>
    <button title="Sposta su" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
    <button title="Sposta giù" disabled={i === list.length - 1} onClick={() => move(i, 1)}>↓</button>
    <button title="Duplica" onClick={() => { const n = [...list]; n.splice(i + 1, 0, { ...structuredClone(item), ...(item?.id ? { id: defaultsOf({ type: 'object', properties: { id: {} }, required: ['id'] }).id } : {}) }); onChange(n); }}>⧉</button>
    <button title="Elimina" onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
  </>);
  return (
    <Fold className="list" title={title || 'Elenco'} hint={hint} count={list.length} startOpen={!(ui.folded && depth === 0)}>
      {list.map((item, i) => {
        if (ui.filter && !sticky(i, matches(schema.items ?? {}, undefined, item, ui.filter) || norm(label).includes(ui.filter))) return null;
        const body = <Field schema={schema.items} value={item} onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))} ctx={ctx} required name={name} depth={depth + 1} />;
        return rich
          ? <Fold key={item?.id ?? i} className="list-item" title={<><i className="idx" title={item?.id ? `ID: ${item.id}` : undefined}>{i + 1}</i>{summaryOf(item, ctx.project) || <em>vuoto</em>}</>} startOpen={list.length <= 3 || i === 0} tools={tools(item, i)}>{body}</Fold>
          : <div className={`list-row ${schema.items?.type === 'object' ? 'boxed' : ''}`} key={item?.id ?? i}><div>{body}</div><span className="fold-tools">{tools(item, i)}</span></div>;
      })}
      <button className="add" onClick={() => onChange([...list, defaultsOf(schema.items)])}>+ Aggiungi{title ? ` a «${title}»` : ''}</button>
    </Fold>
  );
}

function RecordField({ schema, value, onChange, label, ctx, depth = 0 }: FieldProps) {
  const ui = useContext(FormUiContext);
  const entries = Object.entries(value ?? {});
  const { label: title, hint } = splitLabel(label ?? '');
  const put = (i: number, k: string, v: any) => onChange(Object.fromEntries(entries.map((e, j) => (j === i ? [k, v] : e))));
  return (
    <Fold className="list" title={title || 'Voci'} hint={hint} count={entries.length} startOpen={!(ui.folded && depth === 0)}>
      {entries.map(([k, v], i) => (
        <div className="record-row" key={i}>
          <input className="key" value={k} onChange={(e) => put(i, e.target.value, v)} />
          <Field schema={schema.additionalProperties} value={v} onChange={(nv) => put(i, k, nv)} ctx={ctx} required />
          <button title="Elimina" onClick={() => onChange(Object.fromEntries(entries.filter((_, j) => j !== i)))}>✕</button>
        </div>
      ))}
      <button className="add" onClick={() => onChange({ ...(value ?? {}), [`nuovo-${entries.length + 1}`]: defaultsOf(schema.additionalProperties) })}>+ Aggiungi</button>
    </Fold>
  );
}

export function Field(props: FieldProps) {
  const { schema, value, onChange, label, required, ctx, name, depth = 0 } = props;
  const ui = useContext(FormUiContext);
  const sticky = useSticky(ui.filter);
  if (schema.oneOf) { // unione discriminata su «type»
    const options: JS[] = schema.oneOf;
    const current = options.find((o) => o.properties.type.const === value?.type) ?? options[0];
    return (
      <div className="union">
        <select value={current.properties.type.const} onChange={(e) => onChange(defaultsOf(options.find((o) => o.properties.type.const === e.target.value)!))}>
          {options.map((o) => <option key={o.properties.type.const} value={o.properties.type.const}>{o.title ?? valueLabel('type', o.properties.type.const)}</option>)}
        </select>
        <Field {...props} schema={{ ...current, properties: Object.fromEntries(Object.entries(current.properties).filter(([k]) => k !== 'type')) }} label={undefined} />
      </div>
    );
  }
  if (schema.type === 'array') return <ListField {...props} />;
  if (schema.type === 'object' && schema.additionalProperties) return <RecordField {...props} />;
  if (schema.type === 'object') {
    // Se la ricerca trova il nome della sezione, si mostra tutta; altrimenti solo i campi che corrispondono.
    const whole = !ui.filter || (!!label && norm(label).includes(ui.filter));
    const body = Object.entries<JS>(schema.properties ?? {}).filter(([k]) => !ctx.hide?.includes(k)).map(([k, s]) => {
      const sub = { ...s, ...(ctx.overrides?.[k] ?? {}) }; const subLabel = sub.title ?? keyLabel(k);
      if (k === 'id' && sub.readOnly && depth > 0) return null; // il nome interno delle voci di un elenco non serve a chi scrive
      if (!whole && !sticky(k, matches(sub, subLabel, value?.[k], ui.filter))) return null;
      return <Field key={k} name={k} schema={sub} value={value?.[k]} label={subLabel} required={schema.required?.includes(k)} parent={value} depth={label ? depth + 1 : depth} ctx={{ ...ctx, overrides: undefined, hide: undefined }}
        onChange={(v) => { const next = { ...(value ?? {}) }; if (v === undefined || (typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length && !schema.required?.includes(k) && s.default === undefined)) delete next[k]; else next[k] = v; onChange(next); }} />;
    });
    if (!label) return <>{body}</>;
    const { label: title, hint } = splitLabel(label);
    const inner = whole && ui.filter ? <FormUiContext.Provider value={{ ...ui, filter: '' }}>{body}</FormUiContext.Provider> : body;
    return <Fold className="group" title={title} hint={hint} startOpen={!(ui.folded && depth === 0)}>{inner}</Fold>;
  }
  let control; let wide = false;
  if (schema.type === 'boolean') control = <input type="checkbox" checked={value ?? schema.default ?? false} onChange={(e) => onChange(e.target.checked)} />;
  else if (schema.type === 'number' || schema.type === 'integer') {
    const step = schema.step ?? (schema.type === 'integer' ? 1 : 'any');
    const set = (raw: string) => onChange(raw === '' ? (required ? 0 : undefined) : Number(raw));
    const number = <input type="number" step={step} min={schema.minimum} max={schema.maximum} value={value ?? ''} placeholder={schema.default !== undefined ? String(schema.default) : ''} onChange={(e) => set(e.target.value)} />;
    // Con un minimo e un massimo c'è anche il cursore: si regola a occhio, guardando il risultato.
    const ranged = typeof schema.minimum === 'number' && typeof schema.maximum === 'number' && schema.maximum - schema.minimum <= 5000;
    control = ranged ? <span className="range-field"><input type="range" tabIndex={-1} min={schema.minimum} max={schema.maximum} step={step === 'any' ? (schema.maximum - schema.minimum) / 100 : step} value={value ?? schema.default ?? schema.minimum} onChange={(e) => set(e.target.value)} />{number}</span> : number;
  } else { control = <StringField {...props} />; wide = schema.widget === 'textarea'; }
  if (!label) return control;
  const { label: title, hint } = splitLabel(label);
  return <label className={`field ${wide ? 'wide' : ''}`} data-field={name} title={hint}><span className="field-name">{title}</span>{control}{hint && <small className="field-hint">{hint}</small>}</label>;
}

export function SchemaForm({ schema, value, onChange, ctx }: { schema: z.ZodType; value: any; onChange: (v: any) => void; ctx: FormCtx }) {
  const js = useMemo(() => jsonSchemaOf(schema), [schema]);
  return <div className="form"><Field schema={js} value={value} onChange={onChange} ctx={ctx} required /></div>;
}
