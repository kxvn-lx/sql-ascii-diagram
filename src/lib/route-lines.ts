import type { Point, Rect } from './schema-types'

export type Anchor = Point & { side: 'left' | 'right' }
type RouteRequest = { from: Anchor; to: Anchor }

const STEP_COST = 1
const TURN_COST = 6
const CROSS_COST = 12
const MARGIN = 12
const PADDING = 1
const HORIZONTAL = 1
const VERTICAL = 2
const BEND = 4
const RIGHT = 0
const LEFT = 2
const FREE = -1
// Scales f-cost above the g-cost tie-break so equal estimates favour longer progress.
const PRIORITY_SCALE = 65536
// Indexed by heading: right, down, left, up.
const STEP_X = [1, 0, -1, 0]
const STEP_Y = [0, 1, 0, -1]

type Heap = { keys: Float64Array; values: Int32Array; size: number }
type Search = {
  width: number
  height: number
  blocked: Uint8Array
  owner: Int32Array
  occupancy: Uint8Array
  cost: Int32Array
  parent: Int32Array
  seen: Int32Array
  closed: Int32Array
  heap: Heap
  generation: number
}

const outward = (anchor: Anchor) => (anchor.side === 'right' ? 1 : -1)
const headingOf = (dx: number) => (dx > 0 ? RIGHT : LEFT)
const axisOf = (heading: number) => (heading & 1 ? VERTICAL : HORIZONTAL)

export const cornersOf = ({ left, top, right, bottom }: Rect): Point[] => [{ x: left, y: top }, { x: right, y: bottom }]

export function boundsOf(points: Point[]): Rect {
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

function heapPush(heap: Heap, key: number, value: number) {
  if (heap.size === heap.keys.length) {
    const keys = new Float64Array(heap.size * 2)
    const values = new Int32Array(heap.size * 2)
    keys.set(heap.keys)
    values.set(heap.values)
    heap.keys = keys
    heap.values = values
  }
  const { keys, values } = heap
  let index = heap.size++
  while (index > 0) {
    const parent = (index - 1) >> 1
    const parentKey = keys[parent]!
    if (parentKey <= key) break
    keys[index] = parentKey
    values[index] = values[parent]!
    index = parent
  }
  keys[index] = key
  values[index] = value
}

function heapPop(heap: Heap): number {
  const { keys, values } = heap
  const top = values[0]!
  const size = --heap.size
  const key = keys[size]!
  const value = values[size]!
  let index = 0
  for (;;) {
    let child = index * 2 + 1
    if (child >= size) break
    if (child + 1 < size && keys[child + 1]! < keys[child]!) child++
    if (keys[child]! >= key) break
    keys[index] = keys[child]!
    values[index] = values[child]!
    index = child
  }
  keys[index] = key
  values[index] = value
  return top
}

function findPath(search: Search, start: number, startHeading: number, goal: number, goalHeading: number): number[] | null {
  const { width, height, blocked, owner, occupancy, cost, parent, seen, closed, heap } = search
  const generation = ++search.generation
  const startState = (start << 2) | startHeading
  const goalState = (goal << 2) | goalHeading
  const goalX = goal % width
  const goalY = (goal - goalX) / width
  const estimate = (x: number, y: number) => Math.abs(x - goalX) + Math.abs(y - goalY)

  heap.size = 0
  cost[startState] = 0
  parent[startState] = FREE
  seen[startState] = generation
  const startX = start % width
  heapPush(heap, estimate(startX, (start - startX) / width) * PRIORITY_SCALE, startState)

  while (heap.size > 0) {
    const state = heapPop(heap)
    if (closed[state] === generation) continue
    closed[state] = generation
    if (state === goalState) {
      const cells: number[] = []
      for (let current = state; current !== FREE; current = parent[current]!) cells.push(current >> 2)
      return cells.reverse()
    }
    const cell = state >> 2
    const heading = state & 3
    const x = cell % width
    const y = (cell - x) / width
    const g = cost[state]!
    const canBend = occupancy[cell] === 0

    for (let next = 0; next < 4; next++) {
      if (next === (heading ^ 2)) continue
      const turning = next !== heading
      if (turning && !canBend) continue
      const nx = x + STEP_X[next]!
      const ny = y + STEP_Y[next]!
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const nextCell = ny * width + nx
      if (nextCell !== goal && (blocked[nextCell] === 1 || owner[nextCell] !== FREE)) continue
      const occupied = occupancy[nextCell]!
      if (occupied & (axisOf(next) | BEND)) continue
      const nextState = (nextCell << 2) | next
      if (closed[nextState] === generation) continue
      const nextCost = g + STEP_COST + (turning ? TURN_COST : 0) + (occupied ? CROSS_COST : 0)
      if (seen[nextState] === generation && nextCost >= cost[nextState]!) continue
      seen[nextState] = generation
      cost[nextState] = nextCost
      parent[nextState] = state
      heapPush(heap, (nextCost + estimate(nx, ny)) * PRIORITY_SCALE - nextCost, nextState)
    }
  }
  return null
}

function commit(occupancy: Uint8Array, cells: number[], width: number) {
  const last = cells.length - 1
  cells.forEach((cell, index) => {
    if (index === 0 || index === last) {
      occupancy[cell] = occupancy[cell]! | BEND
      return
    }
    const incoming = cell - cells[index - 1]!
    const outgoing = cells[index + 1]! - cell
    const mark = incoming !== outgoing ? BEND : Math.abs(incoming) === width ? VERTICAL : HORIZONTAL
    occupancy[cell] = occupancy[cell]! | mark
  })
}

function simplify(points: Point[]): Point[] {
  const corners: Point[] = []
  for (const point of points) {
    const last = corners[corners.length - 1]
    if (last && last.x === point.x && last.y === point.y) continue
    const beforeLast = corners[corners.length - 2]
    const collinear =
      last &&
      beforeLast &&
      ((beforeLast.x === last.x && last.x === point.x) || (beforeLast.y === last.y && last.y === point.y))
    if (collinear) corners[corners.length - 1] = point
    else corners.push(point)
  }
  return corners
}

export function routeLines(obstacles: Rect[], requests: RouteRequest[]): Point[][] {
  if (requests.length === 0) return []
  const endpoints = requests.map(({ from, to }) => {
    const exit = outward(from)
    const entry = outward(to)
    return { start: { x: from.x + exit, y: from.y }, end: { x: to.x + entry, y: to.y }, exit, entry }
  })
  const bounds = boundsOf([...obstacles.flatMap(cornersOf), ...endpoints.flatMap(({ start, end }) => [start, end])])
  const originX = bounds.left - MARGIN
  const originY = bounds.top - MARGIN
  const width = bounds.right - bounds.left + 1 + 2 * MARGIN
  const height = bounds.bottom - bounds.top + 1 + 2 * MARGIN
  const size = width * height
  const toCell = (x: number, y: number) => (y - originY) * width + (x - originX)
  const toPoint = (cell: number): Point => {
    const x = cell % width
    return { x: x + originX, y: (cell - x) / width + originY }
  }

  const blocked = new Uint8Array(size)
  for (const rect of obstacles) {
    for (let y = rect.top - PADDING; y <= rect.bottom + PADDING; y++) {
      blocked.fill(1, toCell(rect.left - PADDING, y), toCell(rect.right + PADDING, y) + 1)
    }
  }

  const owner = new Int32Array(size).fill(FREE)
  const stubs = endpoints.map(({ start, end, exit, entry }) => ({
    outgoing: [0, 1, 2].map((offset) => toCell(start.x + offset * exit, start.y)),
    incoming: [2, 1, 0].map((offset) => toCell(end.x + offset * entry, end.y)),
  }))
  stubs.forEach(({ outgoing, incoming }, request) => {
    for (const cell of [...outgoing, ...incoming]) owner[cell] = request
  })

  const states = size * 4
  const search: Search = {
    width,
    height,
    blocked,
    owner,
    occupancy: new Uint8Array(size),
    cost: new Int32Array(states),
    parent: new Int32Array(states),
    seen: new Int32Array(states),
    closed: new Int32Array(states),
    heap: { keys: new Float64Array(1024), values: new Int32Array(1024), size: 0 },
    generation: 0,
  }

  const distance = ({ start, end }: (typeof endpoints)[number]) =>
    Math.abs(start.x - end.x) + Math.abs(start.y - end.y)
  const order = endpoints.map((_, index) => index).sort((a, b) => distance(endpoints[a]!) - distance(endpoints[b]!))

  const routes: Point[][] = []
  for (const request of order) {
    const { start, end, exit, entry } = endpoints[request]!
    const { outgoing, incoming } = stubs[request]!
    const path = findPath(search, outgoing[2]!, headingOf(exit), incoming[0]!, headingOf(-entry))
    if (!path) {
      const bendX = start.x + 3 * exit
      routes[request] = simplify([start, { x: bendX, y: start.y }, { x: bendX, y: end.y }, end])
      continue
    }
    const cells = [...outgoing.slice(0, 2), ...path, ...incoming.slice(1)]
    commit(search.occupancy, cells, width)
    routes[request] = simplify(cells.map(toPoint))
  }
  return routes
}
