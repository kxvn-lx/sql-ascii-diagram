export type View = { x: number; y: number; zoom: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Size = { width: number; height: number }

const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
const FIT_PADDING = 0.94

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

export function fitBox(box: Box, viewport: Size): View {
  const zoom = clampZoom(Math.min(viewport.width / box.width, viewport.height / box.height) * FIT_PADDING)
  return {
    zoom,
    x: (viewport.width - box.width * zoom) / 2 - box.x * zoom,
    y: (viewport.height - box.height * zoom) / 2 - box.y * zoom,
  }
}
