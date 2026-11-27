import { gridToText } from './compose-grid'
import { cellMetrics, type FontName } from './fonts'
import { paintGrid } from './paint-grid'
import { a4Page, paperSize, printSize, type Orientation } from './paper'
import type { Grid } from './schema-types'
import { createSvgContext, type GlyphOutlines } from './svg-context'

type PageOptions = { fontName: FontName; orientation: Orientation }

const SVG_LINE_WIDTH = 1

const a4Filename = (orientation: Orientation, extension: string) =>
  `schema-a4-${orientation}.${extension}`

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

const glyphOutlines: Record<FontName, () => Promise<{ default: GlyphOutlines }>> = {
  berkeley: () => import('./glyph-outlines/berkeley.json'),
  obel: () => import('./glyph-outlines/obel.json'),
  departure: () => import('./glyph-outlines/departure.json'),
}

function renderA4(grid: Grid, { fontName, orientation }: PageOptions) {
  const page = a4Page(grid, cellMetrics(fontName), orientation)
  const { width, height } = printSize(orientation)
  const scale = width / page.width
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, -page.x * scale, -page.y * scale)
  paintGrid(ctx, grid, { fontName, lineWidth: Math.max(1, 1 / scale) })
  return canvas
}

export function exportText(grid: Grid) {
  download(new Blob([gridToText(grid)], { type: 'text/plain;charset=utf-8' }), 'schema.txt')
}

export function exportPng(grid: Grid, options: PageOptions) {
  renderA4(grid, options).toBlob((blob) => blob && download(blob, a4Filename(options.orientation, 'png')))
}

export async function exportSvg(grid: Grid, { fontName, orientation }: PageOptions) {
  const page = a4Page(grid, cellMetrics(fontName), orientation)
  const paper = paperSize(orientation)
  const svg = createSvgContext((await glyphOutlines[fontName]()).default)
  paintGrid(svg.context, grid, { fontName, lineWidth: SVG_LINE_WIDTH })
  const viewBox = [page.x, page.y, page.width, page.height].map((value) => +value.toFixed(2)).join(' ')
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.width}mm" height="${paper.height}mm" viewBox="${viewBox}">${svg.markup()}</svg>`
  download(new Blob([markup], { type: 'image/svg+xml' }), a4Filename(orientation, 'svg'))
}

export function printA4(grid: Grid, options: PageOptions) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  frame.srcdoc = `<style>@page{size:A4 ${options.orientation};margin:0}html,body{margin:0;height:100%}img{display:block;width:100%;height:100%;object-fit:contain}</style><img src="${renderA4(grid, options).toDataURL('image/png')}">`
  frame.onload = () => {
    frame.contentWindow?.addEventListener('afterprint', () => frame.remove())
    frame.contentWindow?.print()
  }
  document.body.append(frame)
}
