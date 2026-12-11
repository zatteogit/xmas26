import { create } from 'zustand';
import type { Project } from '../../schemas';
import { PUBLIC_COPY } from '../engine/radio';

type Files = Record<string, File>;
type Sources = Record<string, string>;
export const useLocalRadio = create<{ sources: Sources }>(() => ({ sources: {} }));

function install(files: Files) {
  const previous = useLocalRadio.getState().sources;
  useLocalRadio.setState({ sources: Object.fromEntries(
    Object.entries(files).map(([id, file]) => [id, URL.createObjectURL(file)]),
  ) });
  // Lascia terminare la dissolvenza della traccia già in riproduzione.
  setTimeout(() => Object.values(previous).forEach(url => URL.revokeObjectURL(url)), 1500);
}

function openLibrary() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('xmas26-radio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('library');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let restored: Promise<void> | undefined;
export function restoreLocalRadio() {
  if (!PUBLIC_COPY) return Promise.resolve();
  return restored ??= (async () => {
    const library = await openLibrary();
    try {
      const files = await new Promise<Files | undefined>((resolve, reject) => {
        const request = library.transaction('library').objectStore('library').get('tracks');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (files) install(files);
    } finally { library.close(); }
  })().catch(() => undefined);
}

export const localRadioTracks = (project: Project) => project.game.audio.radio
  .map(station => project.music[station.music]).filter(track => track?.localOnly && track.asset);

const slug = (name: string) => name.toLowerCase().replace(/^\d+\s*[-_.]\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function importLocalRadio(project: Project, files: File[]) {
  const selection = new Map(files.filter(file => /\.(m4a|mp3|wav|ogg)$/i.test(file.name) && file.size > 0)
    .map(file => [slug(file.name.replace(/\.[^.]+$/, '')), file]));
  const tracks = localRadioTracks(project);
  const missing = tracks.filter(track => !selection.has(slug(track.name))).map(track => track.name);
  if (missing.length) return { missing, persistent: false };
  const joined = Object.fromEntries(tracks.map(track => [track.id, selection.get(slug(track.name))!]));
  await restoreLocalRadio();
  install(joined);
  try {
    const library = await openLibrary();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = library.transaction('library', 'readwrite');
        tx.objectStore('library').put(joined, 'tracks');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
      return { missing, persistent: true };
    } finally { library.close(); }
  } catch {
    return { missing, persistent: false };
  }
}
