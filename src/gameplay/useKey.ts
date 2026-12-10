import { useEffect, useRef } from 'react';

/** Tasti di gioco: ignorati mentre si scrive in un campo (nello Studio i moduli convivono con i form). */
export function useKey(handler: (e: KeyboardEvent) => void, type: 'keydown' | 'keyup' = 'keydown') {
  const ref = useRef(handler); ref.current = handler;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      ref.current(e);
    };
    window.addEventListener(type, key); return () => window.removeEventListener(type, key);
  }, [type]);
}
