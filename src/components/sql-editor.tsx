import { useDiagramStore } from '../stores/diagram-store'

export function SqlEditor() {
  const sql = useDiagramStore((state) => state.sql)
  const setSql = useDiagramStore((state) => state.setSql)
  const isEmpty = useDiagramStore((state) => state.schema.tables.length === 0)

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="flex justify-between gap-2 border-(--fg) border-b-2 px-2 uppercase">
        <span className="font-bold">DDL INPUT</span>
        <span className={isEmpty ? 'bg-(--fg) px-2 text-(--bg)' : 'text-(--dim)'}>{isEmpty ? 'NO ENTITIES PARSED' : 'PARSED'}</span>
      </header>
      <textarea
        value={sql}
        onChange={(event) => setSql(event.target.value)}
        spellCheck={false}
        placeholder="PASTE CREATE TABLE STATEMENTS"
        aria-label="SQL DDL"
        className="min-h-0 flex-1 resize-none bg-transparent p-2 text-(--fg) outline-none placeholder:text-(--dim)"
      />
    </section>
  )
}
