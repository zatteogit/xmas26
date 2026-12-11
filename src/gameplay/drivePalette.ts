/** Colori e scritte della guida arrivano dai contenuti della città: qui solo le conversioni per Phaser e per il canvas. */
import type { City, Theme } from '../../schemas';

export type DrivePalette = City['palette'];

const HEX = /^#[0-9a-f]{6}$/i;
/** Token del tema o #hex → sempre #rrggbb. Un valore illeggibile diventa bianco, così la scena si disegna comunque. */
export function resolveColor(value: string, theme: Theme) {
  const raw = value.startsWith('token:') ? theme.colors[value.slice(6)] ?? '' : value;
  if (HEX.test(raw)) return raw;
  if (/^#[0-9a-f]{8}$/i.test(raw)) return raw.slice(0, 7);
  if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  return '#ffffff';
}

/** Copia della tavolozza con i token del tema già risolti: i moduli di disegno ricevono solo #rrggbb. */
export function resolvePalette(palette: DrivePalette, theme: Theme): DrivePalette {
  const walk = (value: unknown): unknown =>
    typeof value === 'string' ? resolveColor(value, theme)
      : Array.isArray(value) ? value.map(walk)
        : Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, walk(v)]));
  return walk(palette) as DrivePalette;
}

/** #rrggbb → numero per Phaser. */
export const tint = (hex: string) => parseInt(hex.slice(1, 7), 16);
/** #rrggbb → canali 0–255. */
export const channels = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** #rrggbb più opacità → colore per il canvas. */
export const ink = (hex: string, alpha: number) => `rgba(${channels(hex).join(',')},${alpha})`;

/** Segnaposto {nome} nelle scritte dei contenuti. */
export const fillText = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
