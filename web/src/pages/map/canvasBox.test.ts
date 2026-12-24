import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitCanvas, observeCanvasBox, type CanvasBox } from './canvasBox';

const canvas = () => ({ width: 300, height: 150 }) as HTMLCanvasElement;
const context = { setTransform: vi.fn() } as unknown as CanvasRenderingContext2D;
const box = (pixels?: { width: number; height: number }): CanvasBox => ({ width: 706, height: 760.625, pixels });

describe('fitCanvas', () => {
  it('takes the device pixels the browser counts, so nothing is stretched', () => {
    const fitted = canvas();
    fitCanvas(fitted, context, box({ width: 1059, height: 1140 }), 1.5);
    expect([fitted.width, fitted.height]).toEqual([1059, 1140]);
    expect(context.setTransform).toHaveBeenLastCalledWith(1.5, 0, 0, 1.5, 0, 0);
  });

  it('rounds its own where the browser tells none, or one for another pixel ratio', () => {
    for (const pixels of [undefined, { width: 706, height: 761 }]) {
      const fitted = canvas();
      fitCanvas(fitted, context, box(pixels), 1.5);
      expect([fitted.width, fitted.height]).toEqual([1059, 1141]);
    }
  });
});

describe('observeCanvasBox', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('also works in a browser that does not know device pixels', () => {
    let report: ResizeObserverCallback = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          report = callback;
        }
        observe(_element: Element, options?: ResizeObserverOptions) {
          if (options !== undefined) {
            throw new TypeError('unknown box');
          }
        }
        disconnect = disconnect;
      },
    );
    const boxes: CanvasBox[] = [];
    const stop = observeCanvasBox({} as Element, (seen) => boxes.push(seen));
    const entry = (width: number, height: number) => [{ contentRect: { width, height } } as ResizeObserverEntry];
    report(entry(0, 0), {} as ResizeObserver);
    report(entry(706, 760.625), {} as ResizeObserver);
    expect(boxes).toEqual([box()]);
    stop();
    expect(disconnect).toHaveBeenCalled();
  });
});
