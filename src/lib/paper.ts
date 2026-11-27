import type { CellMetrics } from './fonts'
import type { Grid } from './schema-types'
import type { Box, Size } from './viewport'

export type Orientation = 'landscape' | 'portrait'
export const orientations: Orientation[] = ['landscape', 'portrait']

const A4_LONG_MM = 297
const A4_SHORT_MM = 210
const PRINT_DPI = 300
const MM_PER_INCH = 25.4
const PAGE_MARGIN = 0.05

export const paperSize = (orientation: Orientation): Size =>
  orientation === 'landscape' ? { width: A4_LONG_MM, height: A4_SHORT_MM } : { width: A4_SHORT_MM, height: A4_LONG_MM }

export const paperLabel = (orientation: Orientation) => {
  const { width, height } = paperSize(orientation)
  return `A4 ${orientation.toUpperCase()} ${width}×${height}MM`
}

export const paperAspect = (orientation: Orientation) => {
  const { width, height } = paperSize(orientation)
  return width / height
}

export function printSize(orientation: Orientation): Size {
  const { width, height } = paperSize(orientation)
  const toPixels = (millimetres: number) => Math.round((millimetres / MM_PER_INCH) * PRINT_DPI)
  return { width: toPixels(width), height: toPixels(height) }
}

export function a4Page(grid: Grid, cell: CellMetrics, orientation: Orientation): Box {
  const contentWidth = grid.width * cell.width
  const contentHeight = grid.height * cell.height
  const aspect = paperAspect(orientation)
  let width = contentWidth * (1 + PAGE_MARGIN * 2)
  let height = contentHeight * (1 + PAGE_MARGIN * 2)
  if (width / height > aspect) height = width / aspect
  else width = height * aspect
  return {
    x: grid.left * cell.width + (contentWidth - width) / 2,
    y: grid.top * cell.height + (contentHeight - height) / 2,
    width,
    height,
  }
}
