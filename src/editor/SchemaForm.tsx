/**
 * Form generati dagli schemi (JSON Schema prodotto da Zod).
 * Un campo aggiunto in schemas/ compare qui senza scrivere interfaccia.
 */
import { useMemo } from 'react';
import { z } from 'zod';
import { CAMERA_TARGET, type CollectionName, type Project } from '../../schemas';
import { assetUrl } from '../render/theme';

type JS = Record<string, any>;
export type FormCtx = { project: Project; layoutId?: string; overrides?: Record<string, JS>; hide?: string[] };
type FieldProps = { schema: JS; value: any; onChange: (v: any) => void; label?: string; required?: boolean; ctx: FormCtx; parent?: any; name?: string };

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

function StringField({ schema, value, onChange, required, ctx, parent }: FieldProps) {
  const p = ctx.project; const v = value ?? '';
  const set = (x: string) => onChange(x === '' && !required ? undefined : x);
  const select = (options: [string, string][]) => (
    <select value={v} onChange={(e) => set(e.target.value)}>
      {(!required || !options.some(([id]) => id === v)) && <option value="">—</option>}
      {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  );
  if (schema.enum) return select(schema.enum.map((e: string) => [e, e]));
  if (schema.ref) return select(Object.values(p[schema.ref as CollectionName] as Record<string, any>).map((d) => [d.id, docLabel(d)]));
  if (schema.widget === 'asset') return (
    <span className="asset-field">
      {v && p.manifest.assets[v]?.kind === 'image' && <img src={assetUrl(p, v)} alt="" />}
      {select(Object.keys(p.manifest.assets).sort().map((id) => [id, id]))}
    </span>
  );
  if (schema.widget === 'element') return select([[CAMERA_TARGET, 'Camera'], ...((ctx.layoutId ? p.layouts[ctx.layoutId]?.elements : []) ?? []).map((e): [string, string] => [e.id, e.name])]);
  if (schema.widget === 'pose') return select(Object.keys(p.characters[parent?.speaker ?? parent?.character ?? parent?.challenger ?? parent?.keeper]?.poses ?? {}).map((k) => [k, k]));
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

function ListField({ schema, value, onChange, label, ctx }: FieldProps) {
  const list: any[] = value ?? [];
  const move = (i: number, d: number) => { const n = [...list]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  return (
    <fieldset className="list">
      <legend>{label}</legend>
      {list.map((item, i) => (
        <div className="list-item" key={item?.id ?? i}>
          <div className="list-tools">
            <span>{i + 1}</span>
            <button title="Su" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button title="Giù" disabled={i === list.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button title="Duplica" onClick={() => { const n = [...list]; n.splice(i + 1, 0, { ...structuredClone(item), ...(item?.id ? { id: defaultsOf({ type: 'object', properties: { id: {} }, required: ['id'] }).id } : {}) }); onChange(n); }}>⧉</button>
            <button title="Elimina" onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
          </div>
          <Field schema={schema.items} value={item} onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))} ctx={ctx} required />
        </div>
      ))}
      <button className="add" onClick={() => onChange([...list, defaultsOf(schema.items)])}>+ Aggiungi</button>
    </fieldset>
  );
}

function RecordField({ schema, value, onChange, label, ctx }: FieldProps) {
  const entries = Object.entries(value ?? {});
  const put = (i: number, k: string, v: any) => onChange(Object.fromEntries(entries.map((e, j) => (j === i ? [k, v] : e))));
  return (
    <fieldset className="list">
      <legend>{label}</legend>
      {entries.map(([k, v], i) => (
        <div className="record-row" key={i}>
          <input className="key" value={k} onChange={(e) => put(i, e.target.value, v)} />
          <Field schema={schema.additionalProperties} value={v} onChange={(nv) => put(i, k, nv)} ctx={ctx} required />
          <button title="Elimina" onClick={() => onChange(Object.fromEntries(entries.filter((_, j) => j !== i)))}>✕</button>
        </div>
      ))}
      <button className="add" onClick={() => onChange({ ...(value ?? {}), [`nuovo-${entries.length + 1}`]: defaultsOf(schema.additionalProperties) })}>+ Aggiungi</button>
    </fieldset>
  );
}

export function Field(props: FieldProps) {
  const { schema, value, onChange, label, required, ctx } = props;
  if (schema.oneOf) { // unione discriminata su «type»
    const options: JS[] = schema.oneOf;
    const current = options.find((o) => o.properties.type.const === value?.type) ?? options[0];
    return (
      <div className="union">
        <select value={current.properties.type.const} onChange={(e) => onChange(defaultsOf(options.find((o) => o.properties.type.const === e.target.value)!))}>
          {options.map((o) => <option key={o.properties.type.const}>{o.properties.type.const}</option>)}
        </select>
        <Field {...props} schema={{ ...current, properties: Object.fromEntries(Object.entries(current.properties).filter(([k]) => k !== 'type')) }} label={undefined} />
      </div>
    );
  }
  if (schema.type === 'array') return <ListField {...props} />;
  if (schema.type === 'object' && schema.additionalProperties) return <RecordField {...props} />;
  if (schema.type === 'object') {
    const body = Object.entries<JS>(schema.properties ?? {}).filter(([k]) => !ctx.hide?.includes(k)).map(([k, s]) => {
      const sub = { ...s, ...(ctx.overrides?.[k] ?? {}) };
      return <Field key={k} name={k} schema={sub} value={value?.[k]} label={sub.title ?? k} required={schema.required?.includes(k)} parent={value} ctx={{ ...ctx, overrides: undefined, hide: undefined }}
        onChange={(v) => { const next = { ...(value ?? {}) }; if (v === undefined || (typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length && !schema.required?.includes(k) && s.default === undefined)) delete next[k]; else next[k] = v; onChange(next); }} />;
    });
    return label ? <fieldset className="group"><legend>{label}</legend>{body}</fieldset> : <>{body}</>;
  }
  let control;
  if (schema.type === 'boolean') control = <input type="checkbox" checked={value ?? schema.default ?? false} onChange={(e) => onChange(e.target.checked)} />;
  else if (schema.type === 'number' || schema.type === 'integer')
    control = <input type="number" step={schema.step ?? (schema.type === 'integer' ? 1 : 'any')} value={value ?? ''} placeholder={schema.default !== undefined ? String(schema.default) : ''}
      onChange={(e) => onChange(e.target.value === '' ? (required ? 0 : undefined) : Number(e.target.value))} />;
  else control = <StringField {...props} />;
  return label ? <label className="field" data-field={props.name}><span>{label}</span>{control}</label> : control;
}

export function SchemaForm({ schema, value, onChange, ctx }: { schema: z.ZodType; value: any; onChange: (v: any) => void; ctx: FormCtx }) {
  const js = useMemo(() => jsonSchemaOf(schema), [schema]);
  return <div className="form"><Field schema={js} value={value} onChange={onChange} ctx={ctx} required /></div>;
}
