const LEGEND = [
  { sample: '──┼┼╢', meaning: 'EXACTLY ONE' },
  { sample: '──o┼╢', meaning: 'ZERO OR ONE' },
  { sample: '──o<╢', meaning: 'ZERO OR MANY' },
  { sample: '──────', meaning: 'IDENTIFYING' },
  { sample: '╌╌╌╌╌╌', meaning: 'NON-IDENTIFYING' },
  { sample: 'PK', meaning: 'PRIMARY KEY', className: 'font-bold' },
  { sample: 'FK', meaning: 'FOREIGN KEY', className: 'font-bold' },
  { sample: 'UQ', meaning: 'UNIQUE', className: 'font-bold' },
  { sample: 'id', meaning: 'KEY ATTRIBUTE', className: 'underline underline-offset-2' },
  { sample: 'user_id', meaning: 'REFERENCING ATTRIBUTE', className: 'italic' },
  { sample: 'users', meaning: 'ENTITY', className: 'font-bold' },
]

export function NotationLegend() {
  return (
    <section className="border-(--fg) border-t-2 uppercase">
      <h2 className="border-(--fg) border-b-2 px-2 font-bold">NOTATION</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 p-2">
        {LEGEND.map(({ sample, meaning, className }) => (
          <div key={meaning} className="contents">
            <dt className={`whitespace-pre normal-case ${className ?? ''}`}>{sample}</dt>
            <dd className="text-(--dim)">{meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
