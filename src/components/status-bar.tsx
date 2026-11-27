import { fonts } from '../lib/fonts'
import { paperLabel } from '../lib/paper'
import { useDiagramStore } from '../stores/diagram-store'

const HINTS = ['DRAG ENTITY: MOVE', 'DRAG CANVAS: PAN', 'WHEEL: PAN', 'CTRL+WHEEL: ZOOM', '+/-/0/F: ZOOM']

export function StatusBar() {
  const zoom = useDiagramStore((state) => Math.round(state.view.zoom * 100))
  const fontLabel = useDiagramStore((state) => fonts[state.fontName].label)
  const pageLabel = useDiagramStore((state) => paperLabel(state.orientation))

  return (
    <footer className="flex justify-between gap-4 border-(--fg) border-t-2 px-2 uppercase">
      <p className="truncate text-(--dim)">{HINTS.join(' ┃ ')}</p>
      <p className="shrink-0">
        ZOOM {zoom}% ┃ {pageLabel} ┃ {fontLabel}
      </p>
    </footer>
  )
}
