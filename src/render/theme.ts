import type { CSSProperties } from 'react';
import type { Project, Theme } from '../../schemas';

export const activeTheme = (p: Project): Theme => p.themes[p.game.theme] ?? Object.values(p.themes)[0];

/** Token → variabili CSS. React le usa direttamente, Phaser le legge da `tokenColor`. */
export function themeVars(theme: Theme): CSSProperties {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme.colors)) vars[`--c-${k}`] = v;
  for (const [k, v] of Object.entries(theme.fonts)) vars[`--f-${k}`] = v;
  for (const [k, v] of Object.entries(theme.sizes)) vars[`--s-${k}`] = `${v}px`;
  return vars as CSSProperties;
}
/** "token:accent" → var(--c-accent); altrimenti il valore così com'è. */
export const cssColor = (value: string | undefined, fallback = 'transparent') =>
  !value ? fallback : value.startsWith('token:') ? `var(--c-${value.slice(6)})` : value;
export const tokenColor = (theme: Theme, name: string, fallback = '#ffffff') => theme.colors[name] ?? fallback;
export const hexToNumber = (hex: string) => parseInt(hex.replace('#', '').slice(0, 6), 16);

export const assetUrl = (p: Project, id: string | undefined) => {
  const a = id ? p.manifest.assets[id] : undefined;
  return a ? a.url ?? `${import.meta.env.BASE_URL}${a.path}?v=${a.sha256.slice(0, 8)}` : undefined;
};
