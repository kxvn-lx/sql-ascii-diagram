export type Column = {
  name: string
  type: string
  isPrimary: boolean
  isForeign: boolean
  isNotNull: boolean
  isUnique: boolean
}

export type Table = { name: string; columns: Column[] }

export type Relation = {
  fromTable: string
  fromColumns: string[]
  toTable: string
  toColumn: string
  isOneToOne: boolean
  isMandatory: boolean
  isIdentifying: boolean
}

export type Schema = { tables: Table[]; relations: Relation[] }

export type Point = { x: number; y: number }

export type Positions = Record<string, Point>

export type CellRole = 'frame' | 'active' | 'text' | 'line' | 'notation'

export type TextStyle = { bold?: boolean; italic?: boolean; underline?: boolean }

export type Cell = TextStyle & { char: string; role: CellRole }

export type Grid = { left: number; top: number; width: number; height: number; cells: (Cell | undefined)[] }

export type Rect = { left: number; top: number; right: number; bottom: number }
