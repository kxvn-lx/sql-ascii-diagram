import { useDiagramStore } from '../stores/diagram-store'

function counter(value: number): string {
  return value.toString().padStart(3, '0')
}

export function TitleBar() {
  const entityCount = useDiagramStore((state) => state.schema.tables.length)
  const relationshipCount = useDiagramStore((state) => state.schema.relations.length)

  return (
    <header className="flex items-stretch justify-between border-(--fg) border-b-2 uppercase">
      <div className="flex items-stretch">
        <h1 className="bg-(--fg) px-2 font-bold text-(--bg)">SCHEMA/ASCII</h1>
        <p className="hidden px-2 sm:block">ENTITY RELATIONSHIP DIAGRAM ── IE NOTATION</p>
      </div>
      <p className="px-2">
        ENTITIES {counter(entityCount)} ┃ RELATIONSHIPS {counter(relationshipCount)}
      </p>
    </header>
  )
}
