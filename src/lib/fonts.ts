type FontFile = { url: string; weight: string; style: string }
type MonoFont = { label: string; family: string; size: number; files: FontFile[] }
export type CellMetrics = { width: number; height: number }

const FONT_DIR = '/assets/fonts'
const LINE_HEIGHT = 1.4

export const fonts = {
  berkeley: {
    label: 'BERKELEY MONO',
    family: 'Berkeley Mono',
    size: 14,
    files: [
      { url: `${FONT_DIR}/BerkeleyMono-Variable.woff2`, weight: '100 900', style: 'normal' },
      { url: `${FONT_DIR}/BerkeleyMono-Variable.woff2`, weight: '100 900', style: 'oblique 0deg 16deg' },
    ],
  },
  obel: {
    label: 'OBEL MONO',
    family: 'Obel Mono',
    size: 14,
    files: [
      { url: `${FONT_DIR}/ObelMono-Variable.woff2`, weight: '100 900', style: 'normal' },
      { url: `${FONT_DIR}/ObelMono-Italic-Variable.woff2`, weight: '100 900', style: 'italic' },
    ],
  },
  departure: {
    label: 'DEPARTURE MONO',
    family: 'Departure Mono',
    size: 11,
    files: [{ url: `${FONT_DIR}/DepartureMono-Regular.woff2`, weight: '400', style: 'normal' }],
  },
} satisfies Record<string, MonoFont>

export type FontName = keyof typeof fonts

export const fontNames = Object.keys(fonts) as FontName[]

export const fontCss = (name: FontName) => `${fonts[name].size}px "${fonts[name].family}"`

const metricsCache = new Map<FontName, CellMetrics>()

export function cellMetrics(name: FontName) {
  const cached = metricsCache.get(name)
  if (cached) return cached
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = fontCss(name)
  const metrics = {
    width: Math.round(ctx.measureText('M').width),
    height: Math.round(fonts[name].size * LINE_HEIGHT),
  }
  metricsCache.set(name, metrics)
  return metrics
}

export const loadFonts = () =>
  Promise.all(
    fontNames.flatMap((name) =>
      fonts[name].files.map(({ url, weight, style }) => {
        const face = new FontFace(fonts[name].family, `url("${url}") format("woff2")`, { weight, style, display: 'block' })
        document.fonts.add(face)
        return face.load()
      }),
    ),
  )
