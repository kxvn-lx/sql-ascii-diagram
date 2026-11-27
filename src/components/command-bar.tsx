import { useState } from 'react'
import { composeGrid, gridToText } from '../lib/compose-grid'
import { exportPng, exportSvg, exportText, printA4 } from '../lib/export-diagram'
import { fonts } from '../lib/fonts'
import { useDiagramStore } from '../stores/diagram-store'
import { CommandButton } from './command-button'

const COPIED_DURATION = 1600

function exportGrid() {
  const { schema, positions } = useDiagramStore.getState()
  return composeGrid(schema, positions, null)
}

function pageOptions() {
  const { fontName, orientation } = useDiagramStore.getState()
  return { fontName, orientation }
}

export function CommandBar() {
  const [isCopied, setIsCopied] = useState(false)
  const fontName = useDiagramStore((state) => state.fontName)
  const orientation = useDiagramStore((state) => state.orientation)
  const arrangeTables = useDiagramStore((state) => state.arrangeTables)
  const cycleOrientation = useDiagramStore((state) => state.cycleOrientation)
  const cycleFont = useDiagramStore((state) => state.cycleFont)

  const copyText = async () => {
    await navigator.clipboard.writeText(gridToText(exportGrid()))
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), COPIED_DURATION)
  }

  return (
    <nav className="flex flex-wrap border-(--fg) border-b-2">
      <CommandButton label={isCopied ? 'COPIED' : 'COPY TEXT'} onClick={() => void copyText()} />
      <CommandButton label="EXPORT .TXT" onClick={() => exportText(exportGrid())} />
      <CommandButton label="EXPORT A4 .PNG" onClick={() => exportPng(exportGrid(), pageOptions())} />
      <CommandButton label="EXPORT A4 .SVG" onClick={() => void exportSvg(exportGrid(), pageOptions())} />
      <CommandButton label="PRINT A4" onClick={() => printA4(exportGrid(), pageOptions())} />
      <CommandButton label="AUTO LAYOUT" onClick={arrangeTables} />
      <CommandButton label={`PAPER: A4 ${orientation.toUpperCase()}`} onClick={cycleOrientation} />
      <CommandButton label={`FONT: ${fonts[fontName].label}`} onClick={cycleFont} />
    </nav>
  )
}
