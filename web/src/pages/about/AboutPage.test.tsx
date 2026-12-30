// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { en } from '../../i18n/en';
import { renderPage } from '../../testing/renderPage';
import { AboutPage } from './AboutPage';
import logoForDark from './logo-for-dark.svg?raw';
import logoForLight from './remph-logo-for-light.svg?raw';

describe('AboutPage: who made the game', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it.each([
    ['en', 'Made by'],
    ['de', 'Gemacht von'],
  ] as const)('names the maker beside the logo (%s)', (language, madeBy) => {
    const { container } = renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [], language });
    expect(container.querySelector('img')?.nextElementSibling?.textContent).toBe(`${madeBy} ${en.about.maker}`);
  });

  it('switches the logo with the light and the dark theme', async () => {
    const { container } = renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [] });
    const logo = () => container.querySelector('img')?.getAttribute('src');
    expect(logo()).toContain('/remph-logo-for-light.svg');
    document.documentElement.setAttribute('data-theme', 'dark');
    await waitFor(() => expect(logo()).toContain('/logo-for-dark.svg'));
  });

  it.each([
    ['light', logoForLight],
    ['dark', logoForDark],
  ])('keeps the title and the creator in the logo for the %s theme, and no foreign stamp', (_theme, svg) => {
    expect(svg).toContain('>Logo Remph</title>');
    expect(svg).toMatch(/<dc:creator><cc:Agent><dc:title>Remph<\/dc:title>/);
    expect(svg).not.toMatch(/c2pa|cabx/i);
  });
});

describe('AboutPage: the thanks to the test players (1.6)', () => {
  afterEach(cleanup);

  it.each([
    ['en', 'Thank you', 'Lots of love'],
    ['de', 'Danke', 'Alles Liebe'],
  ] as const)('names them in its own card, first after the intro (%s)', (language, title, signature) => {
    renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [], language });
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings[1]).toBe(title);
    expect(screen.getByText(/Anjum, David (and|und) Kai/)).toBeDefined();
    expect(screen.getByText(new RegExp(signature))).toBeDefined();
  });
});

describe('AboutPage: the credit for the medieval icons (1.6)', () => {
  afterEach(cleanup);

  it('names the game-icons.net artists and links the source and the CC BY 3.0 licence', () => {
    renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [] });
    expect(
      screen.getByText(/Lorc, Delapouite, Skoll, HeavenlyDog, Cathelineau, DarkZaitzev and Caro Asercion/),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'game-icons.net' }).getAttribute('href')).toBe('https://game-icons.net');
    expect(screen.getByRole('link', { name: 'Licence CC BY 3.0' }).getAttribute('href')).toBe(
      'https://creativecommons.org/licenses/by/3.0/',
    );
  });

  it('credits the artists of the banner, the buildings and the map and says that all were changed', () => {
    renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [] });
    expect(
      screen.getByText(
        /banner is by Delapouite, the buildings and the palisade are by Delapouite, Lorc, HeavenlyDog and Caro Asercion, the hills and mountains on the map and round the village by Delapouite, Skoll and Lorc, the war banners by Delapouite .*, the symbols on the badges by .*; all of them were changed/,
      ),
    ).toBeDefined();
    expect(screen.getByText(/trees, bushes and fences and the hills at the horizon are by Kenney/)).toBeDefined();
  });

  it('names the maker of the plain signs with the copyright line their licence asks for', () => {
    renderPage({ path: '/about', url: '/about', element: <AboutPage />, data: [] });
    expect(screen.getByText(/Feather by Cole Bemis, copyright 2013–2023, under the MIT licence/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Feather' }).getAttribute('href')).toBe('https://feathericons.com');
    expect(screen.getByRole('link', { name: 'MIT licence' }).getAttribute('href')).toMatch(/feather.*LICENSE$/);
  });
});
