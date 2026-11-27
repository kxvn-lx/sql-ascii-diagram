import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { composeGrid } from '../lib/compose-grid'
import { cellMetrics, fontNames, type FontName } from '../lib/fonts'
import { packA4, placeTables } from '../lib/layout-entities'
import { a4Page, orientations, type Orientation } from '../lib/paper'
import { parseSql } from '../lib/parse-sql'
import type { Grid, Point, Positions, Schema } from '../lib/schema-types'
import { clampZoom, fitBox, type Size, type View } from '../lib/viewport'

const SAMPLE_SQL = `CREATE TABLE organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE users (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  email text UNIQUE NOT NULL,
  full_name text
);

CREATE TABLE projects (
  id bigserial PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  owner_id uuid REFERENCES users(id),
  title varchar(120) NOT NULL
);

CREATE TABLE project_members (
  project_id bigint REFERENCES projects(id),
  user_id uuid REFERENCES users(id),
  role varchar(16) NOT NULL,
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE tasks (
  id bigserial PRIMARY KEY,
  project_id bigint NOT NULL,
  parent_task_id bigint REFERENCES tasks(id),
  assignee_id uuid,
  status varchar(16) NOT NULL,
  due_date date,
  FOREIGN KEY (project_id) REFERENCES projects(id),
  FOREIGN KEY (assignee_id) REFERENCES users(id)
);`

function nextOf<T>(list: T[], current: T): T {
  return list[(list.indexOf(current) + 1) % list.length] ?? current
}

type DiagramState = {
  sql: string
  schema: Schema
  positions: Positions
  activeTable: string | null
  grid: Grid
  fontName: FontName
  orientation: Orientation
  view: View
  viewport: Size
  setSql: (sql: string) => void
  grabTable: (name: string) => void
  releaseTable: () => void
  moveTable: (name: string, point: Point) => void
  arrangeTables: () => void
  cycleOrientation: () => void
  cycleFont: () => void
  setViewport: (viewport: Size) => void
  fitView: () => void
  panBy: (dx: number, dy: number) => void
  zoomAt: (factor: number, focus: Point) => void
}

type Layout = Pick<DiagramState, 'schema' | 'positions' | 'activeTable'>

function withGrid(layout: Layout): Layout & Pick<DiagramState, 'grid'> {
  return { ...layout, grid: composeGrid(layout.schema, layout.positions, layout.activeTable) }
}

function hasArea({ width, height }: Size): boolean {
  return width > 0 && height > 0
}

function fittedView({ grid, fontName, orientation, viewport, view }: DiagramState): View {
  return hasArea(viewport) ? fitBox(a4Page(grid, cellMetrics(fontName), orientation), viewport) : view
}

function arrange(state: DiagramState, orientation: Orientation): Partial<DiagramState> {
  const { schema, activeTable, fontName } = state
  const layout = { orientation, ...withGrid({ schema, activeTable, positions: packA4(schema.tables, orientation, cellMetrics(fontName)) }) }
  return { ...layout, view: fittedView({ ...state, ...layout }) }
}

export const useDiagramStore = create<DiagramState>()(
  persist(
    (set) => ({
      sql: SAMPLE_SQL,
      ...withGrid({ schema: { tables: [], relations: [] }, positions: {}, activeTable: null }),
      fontName: 'berkeley',
      orientation: 'landscape',
      view: { x: 0, y: 0, zoom: 1 },
      viewport: { width: 0, height: 0 },
      setSql: (sql) =>
        set(({ positions, activeTable, orientation, fontName }) => {
          const schema = parseSql(sql)
          return { sql, ...withGrid({ schema, activeTable, positions: placeTables(schema.tables, positions, orientation, cellMetrics(fontName)) }) }
        }),
      grabTable: (name) =>
        set(({ schema, positions }) =>
          withGrid({
            positions,
            activeTable: name,
            schema: {
              ...schema,
              tables: [...schema.tables.filter((table) => table.name !== name), ...schema.tables.filter((table) => table.name === name)],
            },
          }),
        ),
      releaseTable: () => set(({ schema, positions, activeTable }) => (activeTable ? withGrid({ schema, positions, activeTable: null }) : {})),
      moveTable: (name, point) =>
        set(({ schema, positions, activeTable }) => {
          const current = positions[name]
          return current?.x === point.x && current.y === point.y
            ? {}
            : withGrid({ schema, activeTable, positions: { ...positions, [name]: point } })
        }),
      arrangeTables: () => set((state) => arrange(state, state.orientation)),
      cycleOrientation: () => set((state) => arrange(state, nextOf(orientations, state.orientation))),
      cycleFont: () =>
        set((state) => {
          const fontName = nextOf(fontNames, state.fontName)
          return { fontName, view: fittedView({ ...state, fontName }) }
        }),
      setViewport: (viewport) => set((state) => (hasArea(state.viewport) ? { viewport } : { viewport, view: fittedView({ ...state, viewport }) })),
      fitView: () => set((state) => ({ view: fittedView(state) })),
      panBy: (dx, dy) => set(({ view }) => ({ view: { ...view, x: view.x + dx, y: view.y + dy } })),
      zoomAt: (factor, focus) =>
        set(({ view }) => {
          const zoom = clampZoom(view.zoom * factor)
          const ratio = zoom / view.zoom
          return { view: { zoom, x: focus.x - (focus.x - view.x) * ratio, y: focus.y - (focus.y - view.y) * ratio } }
        }),
    }),
    {
      name: 'sql-ascii-diagram',
      version: 3,
      partialize: ({ sql, positions, fontName, orientation }) => ({ sql, positions, fontName, orientation }),
      onRehydrateStorage: () => (state) => state?.setSql(state.sql),
    },
  ),
)
