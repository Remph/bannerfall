/**
 * The Rally Point's banner, pole and stakes: silhouettes from game-icons.net, https://game-icons.net, by
 * Delapouite, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Changed: cut into their
 * parts, scaled to the village picture's units and put together; the banner lost its cross, and its gold line is
 * the cloth's own edge moved inwards. The game's icon (`public/favicon.svg`) is the same banner.
 * Credits in the About page.
 */
export const RALLY_SHAPES = {
  // knight-banner
  bar: 'M-18.3-58.76V-57.16H18.3V-58.76Z',
  cloth: 'M-13.5-55.36V-19.9L0-30.4 13.5-19.9V-55.36Z',
  trim: 'M-11.1-52.96L-11.1-24.81 0-33.44 11.1-24.81 11.1-52.96Z',
  field: 'M-9.1-50.96L-9.1-28.9 0-35.97 9.1-28.9 9.1-50.96Z',
  // level-end-flag
  pole: 'M-1.84-63.86V-4H1.84V-62.94L-1.84-63.86Z',
  knob: 'M0-72.1C-2.1-72.1-3.75-70.45-3.75-68.35S-2.1-64.6 0-64.6 3.75-66.25 3.75-68.35 2.1-72.1 0-72.1Z',
  // stakes-fence
  stakes:
    'M-30.66-24.38L-33.15-14.76-30.95-13.86-28.62-14.74ZM-33.32-13.43L-33.77-2.99-29-3.1-28.54-13.38-30.96-12.46ZM-25.85-18.63L-26.47-8.81-23.55-6.91-21.52-10.01ZM-21.06-8.08L-23.13-4.93-26.41-7.06-25.61-0.89-19.85-1.02ZM24.66-20.81L21.45-12.27 24.19-9.61 26.87-12.09ZM21.2-10.5L20.8-0.94 26.7-1.07 26.97-10.22 24.16-7.62ZM34.1-17.61L31.09-12.87 32.52-10.39 34.48-10.89ZM30.65-11.04L29.22-2.96 33.09-3.05 34.38-9.52 31.88-8.89Z',
} as const;
