/**
 * The plain signs: from Feather 4.29.2, https://feathericons.com, by Cole Bemis, licensed under MIT, see below. Lines
 * 2 wide with round ends on a 24 × 24 canvas, each comment names the original. Changed only where a comment says so;
 * the lines, circles and rectangles are written as paths. Stay on this version: what later sets take in may no
 * longer be drawn by hand. Credits in the About page.
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2013-2023 Cole Bemis
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
export const PLAIN_SIGNS = {
  // tag
  tag: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7L7.01 7',
  // edit-2
  pencil: 'M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z',
  // corner-up-left: Troops walking home (a returning movement).
  returning: 'M9 14L4 9L9 4M20 20v-7a4 4 0 0 0-4-4H4',
  // more-horizontal
  more: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  // settings
  settings:
    'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z',
  // crosshair: "Centre on my village" on the map.
  locate: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M22 12L18 12M6 12L2 12M12 6L12 2M12 22L12 18',
  // git-commit, turned: The movement lines on the map.
  route: 'M9.17 14.83a4 4 0 1 0 5.66-5.66 4 4 0 1 0-5.66 5.66M4.26 19.74L8.46 15.54M15.54 8.46L19.75 4.25',
  // layers
  layers: 'M12 2L2 7L12 12L22 7zM2 17L12 22L22 17M2 12L12 17L22 12',
  // map: The overview map.
  overview: 'M1 6L1 22L8 18L16 22L23 18L23 2L16 6L8 2zM8 2L8 18M16 6L16 22',
  // list
  list: 'M8 6L21 6M8 12L21 12M8 18L21 18M3 6L3.01 6M3 12L3.01 12M3 18L3.01 18',
  // info
  info: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 16L12 12M12 8L12.01 8',
  // alert-circle, without its circle: A warning: something went wrong or needs a look.
  alert: 'M12 8L12 12M12 16L12.01 16',
  // lock
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-7a2 2 0 0 1 2 -2zM7 11V7a5 5 0 0 1 10 0v4',
  // code
  code: 'M16 18L22 12L16 6M8 6L2 12L8 18',
  // external-link: A link that leaves the game.
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3L21 3L21 9M10 14L21 3',
  // chevron-left
  chevronLeft: 'M15 18L9 12L15 6',
  // chevron-right
  chevronRight: 'M9 18L15 12L9 6',
  // chevron-up
  chevronUp: 'M18 15L12 9L6 15',
  // chevron-down
  chevronDown: 'M6 9L12 15L18 9',
  // x
  close: 'M18 6L6 18M6 6L18 18',
  // check
  check: 'M20 6L9 17L4 12',
  // plus
  plus: 'M12 5L12 19M5 12L19 12',
  // minus
  minus: 'M5 12L19 12',
  // play
  play: 'M5 3L19 12L5 21z',
  // pause
  pause: 'M6 4h4v16h-4zM14 4h4v16h-4z',
  // send
  send: 'M22 2L11 13M22 2L15 22L11 13L2 9z',
  // moon: The night bonus.
  moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  // bell
  bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  // trash-2
  trash:
    'M3 6L5 6L21 6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11L10 17M14 11L14 17',
} as const;
