// @vitest-environment jsdom
import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { router } from '../router';
import { AppLayout } from './AppLayout';
import { openWithoutVillage } from './withoutVillage';

/** The full patterns of the pages under `routes` (a child's path is relative to its parent's). */
function patterns(routes: readonly RouteObject[], parent = ''): string[] {
  return routes.flatMap((route) => {
    const path =
      route.path === undefined ? parent : route.path.startsWith('/') ? route.path : `${parent}/${route.path}`;
    return [...(route.path === undefined ? [] : [path]), ...patterns(route.children ?? [], path)];
  });
}

/** The routes inside the game frame, which is where a player without a village is sent away. */
function framed(routes: readonly RouteObject[]): readonly RouteObject[] {
  return routes.flatMap((route) => {
    const element = route.element as { type?: unknown } | undefined;
    return element?.type === AppLayout ? (route.children ?? []) : framed(route.children ?? []);
  });
}

describe('openWithoutVillage', () => {
  it('names every page of the game frame that is not about one village', () => {
    const pages = patterns(framed(router.routes as RouteObject[]));
    expect(pages).toContain('/v/:villageId/map');

    const worldWide = pages.filter((path) => !path.startsWith('/v/'));

    // /privacy has a frame of its own but is linked from the game's menu
    expect([...openWithoutVillage].sort()).toEqual([...worldWide, '/privacy'].sort());
  });
});
