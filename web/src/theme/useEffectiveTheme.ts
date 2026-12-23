import { useSyncExternalStore } from 'react';
import { parsePalette } from './theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** The theme on screen right now: the manual choice (data-theme on <html>) or else the device's setting. */
function effectiveTheme(): 'light' | 'dark' {
  const chosen = document.documentElement.getAttribute('data-theme');
  if (chosen === 'light' || chosen === 'dark') {
    return chosen;
  }
  // no matchMedia (the tests' jsdom): the light theme
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-black', 'data-palette'],
  });
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : undefined;
  media?.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    media?.removeEventListener('change', onChange);
  };
}

/**
 * 'light' or 'dark', and a re-render whenever that changes – for things CSS can't restyle by itself,
 * like the map canvas, which reads the colour tokens when it draws.
 */
export function useEffectiveTheme(): 'light' | 'dark' {
  // useSyncExternalStore: React's way to read a value that lives outside React (here: the DOM).
  return useSyncExternalStore(subscribe, effectiveTheme);
}

/**
 * The colour theme on screen (data-palette on <html>) and whether the black mode is on, as one
 * string: only a trigger for the same canvas redraws, since both change colours the canvas reads.
 */
export function usePalette(): string {
  return useSyncExternalStore(subscribe, () => {
    const root = document.documentElement;
    return parsePalette(root.getAttribute('data-palette')) + (root.hasAttribute('data-black') ? ' black' : '');
  });
}
