import { measureEntity } from './compose-grid'
import type { CellMetrics } from './fonts'
import { paperAspect, type Orientation } from './paper'
import type { Point, Positions, Table } from './schema-types'

const GAP_X = 16
const GAP_Y = 6

type Stack = { width: number; height: number; members: { table: Table; height: number }[] }

function stackColumns(tables: Table[], count: number) {
  const columns: Stack[] = Array.from({ length: count }, () => ({ width: 0, height: 0, members: [] }))
  for (const table of tables) {
    const { width, height } = measureEntity(table)
    const column = columns.reduce((shortest, candidate) => (candidate.height < shortest.height ? candidate : shortest))
    column.members.push({ table, height })
    column.width = Math.max(column.width, width)
    column.height += height + GAP_Y
  }
  return columns
}

export function packA4(tables: Table[], orientation: Orientation, cell: CellMetrics, origin: Point = { x: 0, y: 0 }) {
  const aspect = paperAspect(orientation)
  const mismatch = (columns: Stack[]) => {
    const width = columns.reduce((total, column) => total + column.width, GAP_X * (columns.length - 1))
    const height = Math.max(...columns.map((column) => column.height)) - GAP_Y
    return Math.abs(Math.log((width * cell.width) / (height * cell.height) / aspect))
  }
  const candidates = Array.from({ length: tables.length }, (_, index) => stackColumns(tables, index + 1))
  const best = candidates.reduce<Stack[]>((winner, candidate) => (mismatch(candidate) < mismatch(winner) ? candidate : winner), candidates[0] ?? [])

  const positions: Positions = {}
  let x = origin.x
  for (const column of best) {
    let y = origin.y
    for (const { table, height } of column.members) {
      positions[table.name] = { x, y }
      y += height + GAP_Y
    }
    x += column.width + GAP_X
  }
  return positions
}

export function placeTables(tables: Table[], previous: Positions, orientation: Orientation, cell: CellMetrics) {
  const kept: Positions = {}
  let bottom: number | undefined
  for (const table of tables) {
    const position = previous[table.name]
    if (!position) continue
    kept[table.name] = position
    bottom = Math.max(bottom ?? position.y, position.y + measureEntity(table).height)
  }
  const added = tables.filter((table) => !kept[table.name])
  const origin = { x: 0, y: bottom === undefined ? 0 : bottom + GAP_Y }
  return { ...kept, ...packA4(added, orientation, cell, origin) }
}
