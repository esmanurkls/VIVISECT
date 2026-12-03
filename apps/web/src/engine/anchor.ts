// Pure module: no React, Three.js, window or settings imports.

export interface Box {
  w: number
  h: number
}

export const DEFAULT_ANCHOR_MARGIN = 8

function clampAxis(center: number, card: number, viewport: number, margin: number): number {
  const lo = margin + card / 2
  const hi = viewport - margin - card / 2
  // Card (plus margins) does not fit on this axis: center it.
  if (lo > hi || !Number.isFinite(center)) return viewport / 2
  return Math.min(hi, Math.max(lo, center))
}

/**
 * Clamp the card center so the whole card stays inside
 * [margin, viewport - margin] on both axes. `anchor` and the result are the
 * card center in pixels. On an axis where the card does not fit, the card is
 * centered on that axis.
 */
export function clampToViewport(
  anchor: { x: number; y: number },
  card: Box,
  viewport: Box,
  margin: number = DEFAULT_ANCHOR_MARGIN,
): { x: number; y: number } {
  const m = Number.isFinite(margin) ? Math.max(0, margin) : DEFAULT_ANCHOR_MARGIN
  return {
    x: clampAxis(anchor.x, card.w, viewport.w, m),
    y: clampAxis(anchor.y, card.h, viewport.h, m),
  }
}
