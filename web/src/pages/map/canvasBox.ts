import type { Size } from '../../game/mapView';

/** A box a canvas fills: its size in CSS px, and in device px where the browser tells. */
export interface CanvasBox extends Size {
  pixels: Size | undefined;
}

/**
 * Tells `onBox` the size of `element` now and after every change, until the returned function is called.
 *
 * A box can be 760.6 CSS px high, and the browser moves its edges to whole device pixels. A canvas that is one
 * pixel larger or smaller than that is stretched over it, and everything on it is blurred. Only
 * device-pixel-content-box knows the right number; Safari doesn't have it and gets the rounded one.
 */
export function observeCanvasBox(element: Element, onBox: (box: CanvasBox) => void): () => void {
  const observer = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (entry === undefined || entry.contentRect.width <= 0 || entry.contentRect.height <= 0) {
      return;
    }
    const exact = (entry.devicePixelContentBoxSize as readonly ResizeObserverSize[] | undefined)?.[0];
    onBox({
      width: entry.contentRect.width,
      height: entry.contentRect.height,
      pixels: exact && { width: exact.inlineSize, height: exact.blockSize },
    });
  });
  try {
    observer.observe(element, { box: 'device-pixel-content-box' });
  } catch {
    observer.observe(element);
  }
  return () => observer.disconnect();
}

/** Gives the canvas the box's number of device pixels and its context CSS px as units. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  box: CanvasBox,
  ratio: number,
): void {
  // a number further off is from before the ratio changed, or from a device simulated in the developer tools
  const fit = (css: number, exact: number | undefined) =>
    exact !== undefined && Math.abs(exact - css * ratio) < 1 ? exact : Math.round(css * ratio);
  const width = fit(box.width, box.pixels?.width);
  const height = fit(box.height, box.pixels?.height);
  // setting a size clears the canvas, so only when it changed
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
