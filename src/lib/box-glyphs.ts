import type { Cell } from './schema-types'
import type { InkContext } from './svg-context'

type Axis = '0' | 'l' | 'c' | 'r' | '1'
type Coord = `${Axis}${Axis}`

const DOUBLE_GAP = 2
const NOTATION_REACH = 0.3

const GLYPHS: Record<string, Coord[][]> = {
  '─': [['0c', '1c']],
  '│': [['c0', 'c1']],
  '╌': [['0c', 'lc'], ['rc', '1c']],
  '╎': [['c0', 'cl'], ['cr', 'c1']],
  '┌': [['1c', 'cc', 'c1']],
  '┐': [['0c', 'cc', 'c1']],
  '└': [['c0', 'cc', '1c']],
  '┘': [['c0', 'cc', '0c']],
  '├': [['c0', 'c1'], ['cc', '1c']],
  '┤': [['c0', 'c1'], ['0c', 'cc']],
  '┬': [['0c', '1c'], ['cc', 'c1']],
  '┴': [['0c', '1c'], ['cc', 'c0']],
  '┼': [['0c', '1c'], ['c0', 'c1']],
  '═': [['0l', '1l'], ['0r', '1r']],
  '║': [['l0', 'l1'], ['r0', 'r1']],
  '╔': [['1l', 'll', 'l1'], ['1r', 'rr', 'r1']],
  '╗': [['0l', 'rl', 'r1'], ['0r', 'lr', 'l1']],
  '╚': [['l0', 'lr', '1r'], ['r0', 'rl', '1l']],
  '╝': [['r0', 'rr', '0r'], ['l0', 'll', '0l']],
  '╠': [['l0', 'l1'], ['r0', 'rl', '1l'], ['r1', 'rr', '1r']],
  '╣': [['r0', 'r1'], ['l0', 'll', '0l'], ['l1', 'lr', '0r']],
  '╟': [['l0', 'l1'], ['r0', 'r1'], ['rc', '1c']],
  '╢': [['l0', 'l1'], ['r0', 'r1'], ['0c', 'lc']],
}

function traceNotation(ctx: InkContext, char: string, x: number, width: number, height: number, cx: number, cy: number) {
  const reach = height * NOTATION_REACH
  if (char === 'o') {
    const radius = width / 2 - 1
    ctx.moveTo(x, cy)
    ctx.lineTo(cx - radius, cy)
    ctx.moveTo(cx + radius, cy)
    ctx.lineTo(x + width, cy)
    ctx.moveTo(cx + radius, cy)
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    return
  }
  if (char === '┼') {
    ctx.moveTo(x, cy)
    ctx.lineTo(x + width, cy)
    ctx.moveTo(cx, cy - reach)
    ctx.lineTo(cx, cy + reach)
    return
  }
  const [tip, toes] = char === '<' ? [x, x + width] : [x + width, x]
  for (const offset of [-reach, 0, reach]) {
    ctx.moveTo(tip, cy)
    ctx.lineTo(toes, cy + offset)
  }
}

export function paintGlyph(ctx: InkContext, { char, role }: Cell, x: number, y: number, width: number, height: number) {
  const cx = x + Math.floor(width / 2) + 0.5
  const cy = y + Math.floor(height / 2) + 0.5
  const glyph = GLYPHS[char]
  if (role !== 'notation' && !glyph) return false

  ctx.beginPath()
  if (role === 'notation') traceNotation(ctx, char, x, width, height, cx, cy)
  else {
    const xs: Record<Axis, number> = { '0': x, l: cx - DOUBLE_GAP, c: cx, r: cx + DOUBLE_GAP, '1': x + width }
    const ys: Record<Axis, number> = { '0': y, l: cy - DOUBLE_GAP, c: cy, r: cy + DOUBLE_GAP, '1': y + height }
    for (const polyline of glyph ?? []) {
      polyline.forEach((coord, index) => {
        const px = xs[coord[0] as Axis]
        const py = ys[coord[1] as Axis]
        if (index === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
    }
  }
  ctx.stroke()
  return true
}
