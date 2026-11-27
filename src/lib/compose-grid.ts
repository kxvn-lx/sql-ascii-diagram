import { boundsOf, cornersOf, routeLines, type Anchor } from './route-lines'
import type { Cell, CellRole, Column, Grid, Point, Positions, Rect, Schema, Table, TextStyle } from './schema-types'

type Side = Anchor['side']
type Row = { column: Column; offset: number }
type Entity = Rect & ReturnType<typeof measureEntity> & { table: Table }
type Put = (x: number, y: number, char: string, role: CellRole, style?: TextStyle) => void

const N = 1
const E = 2
const S = 4
const W = 8

const OPPOSITE: Record<number, number> = { [N]: S, [E]: W, [S]: N, [W]: E }

const LINE_CHARS: Record<number, string> = {
  [N]: '│', [S]: '│', [N | S]: '│',
  [E]: '─', [W]: '─', [E | W]: '─',
  [E | S]: '┌', [S | W]: '┐', [N | E]: '└', [N | W]: '┘',
  [N | E | S]: '├', [N | S | W]: '┤', [E | S | W]: '┬', [N | E | W]: '┴', [N | E | S | W]: '┼',
}

const DASHED_CHARS: Record<number, string> = { [N]: '╎', [S]: '╎', [N | S]: '╎', [E]: '╌', [W]: '╌', [E | W]: '╌' }

const OTHER_SIDE: Record<Side, Side> = { left: 'right', right: 'left' }

const KEY_WIDTH = 5
const NULL_WIDTH = 8
const GAP = 2
const TITLE_OFFSET = 1
const FIRST_ROW_OFFSET = 3
const SIDE_BY_SIDE_GAP = 8
const GRID_MARGIN = 2

const longest = (values: string[]) => Math.max(0, ...values.map((value) => value.length))

function keyLabel({ isPrimary, isForeign, isUnique }: Column) {
  if (isPrimary) return isForeign ? 'PK,FK' : 'PK'
  if (isForeign) return 'FK'
  return isUnique ? 'UQ' : ''
}

export function measureEntity(table: Table) {
  const keys = table.columns.filter((column) => column.isPrimary)
  const attributes = table.columns.filter((column) => !column.isPrimary)
  const divider = keys.length && attributes.length ? FIRST_ROW_OFFSET + keys.length : undefined
  const rows: Row[] = [...keys, ...attributes].map((column, index) => ({
    column,
    offset: FIRST_ROW_OFFSET + index + (divider && index >= keys.length ? 1 : 0),
  }))
  const nameWidth = longest(table.columns.map((column) => column.name))
  const typeWidth = longest(table.columns.map((column) => column.type))
  const rowWidth = rows.length ? KEY_WIDTH + nameWidth + typeWidth + NULL_WIDTH + GAP * 3 : 0
  const innerWidth = Math.max(table.name.length, rowWidth)
  return { rows, divider, nameWidth, typeWidth, innerWidth, width: innerWidth + 4, height: rows.length + (divider ? 1 : 0) + 4 }
}

function drawEntity({ table, left, top, bottom, rows, divider, innerWidth, nameWidth, typeWidth }: Entity, borderRole: CellRole, put: Put) {
  const write = (x: number, y: number, text: string, role: CellRole, style?: TextStyle) =>
    [...text].forEach((char, index) => put(left + x + index, y, char, role, style))
  const rule = (y: number, start: string, fill: string, end: string) => write(0, y, `${start}${fill.repeat(innerWidth + 2)}${end}`, borderRole)
  const frame = (y: number) => {
    write(0, y, '║', borderRole)
    write(1, y, ' '.repeat(innerWidth + 2), 'text')
    write(innerWidth + 3, y, '║', borderRole)
  }

  rule(top, '╔', '═', '╗')
  frame(top + TITLE_OFFSET)
  write(2, top + TITLE_OFFSET, table.name, 'text', { bold: true })
  rule(top + 2, '╠', '═', '╣')
  if (divider) rule(top + divider, '╟', '─', '╢')
  rule(bottom, '╚', '═', '╝')

  const nameX = 2 + KEY_WIDTH + GAP
  const typeX = nameX + nameWidth + GAP
  const nullX = typeX + typeWidth + GAP
  for (const { column, offset } of rows) {
    const y = top + offset
    frame(y)
    write(2, y, keyLabel(column), 'text', { bold: true })
    write(nameX, y, column.name, 'text', { underline: column.isPrimary, italic: column.isForeign })
    write(typeX, y, column.type.toUpperCase(), 'text')
    write(nullX, y, column.isNotNull ? 'NOT NULL' : 'NULL', 'text')
  }
}

function sidesFor(child: Entity, parent: Entity): [Side, Side] {
  if (parent.left - child.right > SIDE_BY_SIDE_GAP) return ['right', 'left']
  if (child.left - parent.right > SIDE_BY_SIDE_GAP) return ['left', 'right']
  return ['right', 'right']
}

const borderX = (entity: Entity, side: Side) => (side === 'right' ? entity.right : entity.left)

export function composeGrid(schema: Schema, positions: Positions, activeTable: string | null): Grid {
  const entities = new Map<string, Entity>()
  for (const table of schema.tables) {
    const position = positions[table.name]
    if (!position) continue
    const measured = measureEntity(table)
    entities.set(table.name, {
      ...measured,
      table,
      left: position.x,
      top: position.y,
      right: position.x + measured.width - 1,
      bottom: position.y + measured.height - 1,
    })
  }

  const links = schema.relations.flatMap((relation) => {
    const child = entities.get(relation.fromTable)
    const parent = entities.get(relation.toTable)
    const childRows = relation.fromColumns.flatMap((name) => child?.rows.find(({ column }) => column.name === name) ?? [])
    if (!child || !parent || !childRows.length) return []
    const parentRow = parent.rows.find(({ column }) => column.name === relation.toColumn)
    const preferredY = parent.top + (parentRow?.offset ?? TITLE_OFFSET)
    const parentRows = [TITLE_OFFSET, ...parent.rows.map(({ offset }) => offset)]
      .map((offset) => parent.top + offset)
      .sort((a, b) => Math.abs(a - preferredY) - Math.abs(b - preferredY))
    const [childSide, parentSide] = sidesFor(child, parent)
    return [{ relation, child, parent, childSide, parentSide, childRows: childRows.map(({ offset }) => child.top + offset), parentRows }]
  })

  const taken = new Set<string>()
  const slot = (entity: Entity, side: Side, y: number) => `${entity.table.name}\0${side}\0${y}`
  const claim = (entity: Entity, rows: number[], preferredSide: Side): Anchor => {
    const [side, y] = [preferredSide, OTHER_SIDE[preferredSide]].flatMap((candidate) =>
      rows.filter((row) => !taken.has(slot(entity, candidate, row))).map((row) => [candidate, row] as const),
    )[0] ?? [preferredSide, rows[0] ?? entity.top + TITLE_OFFSET]
    taken.add(slot(entity, side, y))
    return { x: borderX(entity, side), y, side }
  }
  const childAnchors = links.map(({ child, childRows, childSide }) => claim(child, childRows, childSide))
  const anchored = links.map((link, index) => ({
    ...link,
    from: childAnchors[index]!,
    to: claim(link.parent, link.parentRows, link.parentSide),
  }))

  const boxes = [...entities.values()]
  const paths = routeLines(boxes, anchored)
  const points = [...boxes.flatMap(cornersOf), ...paths.flat()]
  const bounds = boundsOf(points.length ? points : [{ x: 0, y: 0 }])
  const left = bounds.left - GRID_MARGIN
  const top = bounds.top - GRID_MARGIN
  const width = bounds.right - left + 1 + GRID_MARGIN
  const height = bounds.bottom - top + 1 + GRID_MARGIN
  const cells = new Array<Cell | undefined>(width * height).fill(undefined)
  const masks = new Array<number>(width * height).fill(0)
  const solid = new Set<number>()

  const indexOf = (x: number, y: number) => {
    const col = x - left
    const row = y - top
    return col >= 0 && col < width && row >= 0 && row < height ? row * width + col : undefined
  }
  const put: Put = (x, y, char, role, style) => {
    const index = indexOf(x, y)
    if (index !== undefined) cells[index] = { char, role, ...style }
  }
  const mark = (x: number, y: number, bit: number, isSolid: boolean) => {
    const index = indexOf(x, y)
    if (index === undefined) return
    masks[index] = masks[index]! | bit
    if (isSolid) solid.add(index)
  }
  const walk = (from: Point, to: Point, isSolid: boolean) => {
    const dx = Math.sign(to.x - from.x)
    const dy = Math.sign(to.y - from.y)
    let bit = dy > 0 ? S : N
    if (dx) bit = dx > 0 ? E : W
    for (let x = from.x, y = from.y; x !== to.x || y !== to.y; x += dx, y += dy) {
      mark(x, y, bit, isSolid)
      mark(x + dx, y + dy, OPPOSITE[bit]!, isSolid)
    }
  }
  const roleOf = (entity: Entity): CellRole => (entity.table.name === activeTable ? 'active' : 'frame')

  paths.forEach((path, pathIndex) => {
    const isSolid = anchored[pathIndex]?.relation.isIdentifying ?? true
    path.slice(1).forEach((point, index) => walk(path[index] ?? point, point, isSolid))
  })
  masks.forEach((mask, index) => {
    const char = (solid.has(index) ? undefined : DASHED_CHARS[mask]) ?? LINE_CHARS[mask]
    if (char) cells[index] = { char, role: 'line' }
  })
  entities.forEach((entity) => drawEntity(entity, roleOf(entity), put))

  for (const { relation, child, parent, from, to } of anchored) {
    const stamp = (entity: Entity, anchor: Anchor, cardinality: string, optionality: string) => {
      const step = anchor.side === 'right' ? 1 : -1
      put(anchor.x, anchor.y, anchor.side === 'right' ? '╟' : '╢', roleOf(entity))
      put(anchor.x + step, anchor.y, cardinality, 'notation')
      put(anchor.x + step * 2, anchor.y, optionality, 'notation')
    }
    const many = from.side === 'right' ? '>' : '<'
    stamp(child, from, relation.isOneToOne ? '┼' : many, 'o')
    stamp(parent, to, '┼', relation.isMandatory ? '┼' : 'o')
  }

  return { left, top, width, height, cells }
}

export const gridToText = ({ width, height, cells }: Grid): string =>
  Array.from({ length: height }, (_, row) =>
    cells
      .slice(row * width, (row + 1) * width)
      .map((cell) => cell?.char ?? ' ')
      .join('')
      .trimEnd(),
  )
    .join('\n')
    .replace(/^\n+|\n+$/g, '')
