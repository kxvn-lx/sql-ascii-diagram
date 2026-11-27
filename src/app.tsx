import { CommandBar } from './components/command-bar'
import { DiagramCanvas } from './components/diagram-canvas'
import { NotationLegend } from './components/notation-legend'
import { SqlEditor } from './components/sql-editor'
import { StatusBar } from './components/status-bar'
import { TitleBar } from './components/title-bar'
import { fonts } from './lib/fonts'
import { useDiagramStore } from './stores/diagram-store'

export function App() {
  const fontFamily = fonts[useDiagramStore((state) => state.fontName)].family

  return (
    <div style={{ fontFamily }} className="flex h-dvh flex-col bg-(--bg) text-sm text-(--fg)">
      <TitleBar />
      <CommandBar />
      <main className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex h-72 flex-col border-(--fg) border-b-2 md:h-auto md:w-96 md:border-r-2 md:border-b-0">
          <SqlEditor />
          <NotationLegend />
        </aside>
        <DiagramCanvas />
      </main>
      <StatusBar />
    </div>
  )
}
