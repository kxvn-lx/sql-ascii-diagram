type CanvasInk = Pick<
  CanvasRenderingContext2D,
  'fillStyle' | 'strokeStyle' | 'lineWidth' | 'font' | 'textBaseline' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fillText' | 'fillRect'
>

export type InkContext = CanvasInk & { arc(x: number, y: number, radius: number, start: number, end: number): void }

type GlyphStyle = 'regular' | 'bold' | 'italic' | 'boldItalic'

export type GlyphOutlines = {
  unitsPerEm: number
  ascender: number
  descender: number
  advance: number
  styles: Partial<Record<GlyphStyle, Record<string, string>>>
}

const SYNTHETIC_SKEW = 0.25
const SYNTHETIC_BOLD_RATIO = 1 / 24

const round = (value: number) => +value.toFixed(2)
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

function parseFont(font: string) {
  const isBold = /\b(bold|[6-9]00)\b/.test(font)
  const isItalic = /\b(italic|oblique)\b/.test(font)
  const size = Number(/([\d.]+)px/.exec(font)?.[1] ?? 0)
  let style: GlyphStyle = isItalic ? 'italic' : 'regular'
  if (isBold) style = isItalic ? 'boldItalic' : 'bold'
  return { isBold, isItalic, size, style }
}

export function createSvgContext({ unitsPerEm, ascender, descender, advance, styles }: GlyphOutlines) {
  const layers = new Map<string, { name: string; attributes: string; data: string }>()
  const texts: string[] = []
  const draw = (name: string, attributes: string, data: string) => {
    const key = `${name} ${attributes}`
    layers.set(key, { name, attributes, data: (layers.get(key)?.data ?? '') + data })
  }
  const pointAt = (x: number, y: number) => `${round(x)} ${round(y)}`
  const color = (style: InkContext['fillStyle']) => escape(String(style))
  // paintGrid always draws with textBaseline 'middle'.
  const middleShift = (ascender + descender) / 2
  let path = ''

  const context: InkContext = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '',
    textBaseline: 'alphabetic',
    beginPath: () => {
      path = ''
    },
    moveTo: (x, y) => {
      path += `M${pointAt(x, y)}`
    },
    lineTo: (x, y) => {
      path += `L${pointAt(x, y)}`
    },
    // Only full circles are drawn, split into two half-arcs since SVG cannot arc to its own start point.
    arc: (x, y, radius, start) => {
      const halfArcTo = (angle: number) =>
        `A${round(radius)} ${round(radius)} 0 0 1 ${pointAt(x + radius * Math.cos(angle), y + radius * Math.sin(angle))}`
      path += `${path ? 'L' : 'M'}${pointAt(x + radius * Math.cos(start), y + radius * Math.sin(start))}`
      path += `${halfArcTo(start + Math.PI)}${halfArcTo(start)}`
    },
    stroke: () => draw('lines', `fill="none" stroke="${color(context.strokeStyle)}" stroke-width="${round(context.lineWidth)}"`, path),
    fillRect: (x, y, width, height) =>
      draw('rules', `fill="${color(context.fillStyle)}"`, `M${pointAt(x, y)}h${round(width)}v${round(height)}h${round(-width)}Z`),
    fillText: (text, x, y) => {
      const { isBold, isItalic, size, style } = parseFont(context.font)
      const scale = size / unitsPerEm
      const baseline = y + middleShift * scale
      const native = styles[style]
      const glyphs = native ?? styles.regular ?? {}
      const skew = isItalic && !native ? SYNTHETIC_SKEW : 0
      const embolden = isBold && !native ? ` stroke="${color(context.fillStyle)}" stroke-width="${round(size * SYNTHETIC_BOLD_RATIO)}"` : ''
      ;[...text].forEach((char, index) => {
        const left = x + index * advance * scale
        const outline = glyphs[char]
        if (outline)
          draw(
            'glyphs',
            `fill="${color(context.fillStyle)}"${embolden}`,
            outline.replace(/(-?\d+) (-?\d+)/g, (_, glyphX: string, glyphY: string) =>
              pointAt(left + (Number(glyphX) + Number(glyphY) * skew) * scale, baseline - Number(glyphY) * scale),
            ),
          )
        else if (char.trim())
          texts.push(`<text x="${round(left)}" y="${round(baseline)}" fill="${color(context.fillStyle)}" style="font:${escape(context.font)}">${escape(char)}</text>`)
      })
    },
  }

  const markup = () =>
    [...[...layers.values()].map(({ name, attributes, data }, index) => `<path id="${name}-${index + 1}" ${attributes} d="${data}"/>`), ...texts].join('')

  return { context, markup }
}
