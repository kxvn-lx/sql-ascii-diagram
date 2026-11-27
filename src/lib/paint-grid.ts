import { paintGlyph } from './box-glyphs'
import { chromeColors } from './chrome-colors'
import { cellMetrics, fontCss, type FontName } from './fonts'
import type { Cell, Grid, Rect } from './schema-types'
import type { InkContext } from './svg-context'

const DOT_SPACING = 4
const ACTIVE_STROKE = 2
const UNDERLINE_OFFSET = 0.82

type PaintOptions = { fontName: FontName; lineWidth: number }

const styledFont = ({ bold, italic }: Cell, fontName: FontName) => `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${fontCss(fontName)}`

export function paintDots(ctx: CanvasRenderingContext2D, area: Rect, fontName: FontName, size: number) {
  const { width, height } = cellMetrics(fontName)
  ctx.fillStyle = chromeColors.dot
  const firstRow = Math.ceil(area.top / DOT_SPACING) * DOT_SPACING
  const firstCol = Math.ceil(area.left / DOT_SPACING) * DOT_SPACING
  for (let row = firstRow; row <= area.bottom; row += DOT_SPACING)
    for (let col = firstCol; col <= area.right; col += DOT_SPACING) ctx.fillRect(col * width, row * height, size, size)
}

export function paintGrid(ctx: InkContext, grid: Grid, { fontName, lineWidth }: PaintOptions) {
  const { width, height } = cellMetrics(fontName)
  ctx.fillStyle = ctx.strokeStyle = chromeColors.ink
  ctx.textBaseline = 'middle'
  let currentFont = ''
  grid.cells.forEach((cell, index) => {
    if (!cell || cell.char === ' ') return
    const x = (grid.left + (index % grid.width)) * width
    const y = (grid.top + Math.floor(index / grid.width)) * height
    ctx.lineWidth = cell.role === 'active' ? lineWidth * ACTIVE_STROKE : lineWidth
    if (paintGlyph(ctx, cell, x, y, width, height)) return
    const font = styledFont(cell, fontName)
    if (font !== currentFont) ctx.font = currentFont = font
    ctx.fillText(cell.char, x, y + height / 2)
    if (cell.underline) ctx.fillRect(x, y + height * UNDERLINE_OFFSET, width, lineWidth)
  })
}
