import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { chromeColors } from '../lib/chrome-colors'
import { measureEntity } from '../lib/compose-grid'
import { cellMetrics, fontCss } from '../lib/fonts'
import { paintDots, paintGrid } from '../lib/paint-grid'
import { a4Page, paperLabel } from '../lib/paper'
import type { Point } from '../lib/schema-types'
import { useDiagramStore } from '../stores/diagram-store'
import { CommandButton } from './command-button'

type Gesture = { kind: 'move'; name: string; offset: Point } | { kind: 'pan'; last: Point }

const ZOOM_STEP = 1.25
const WHEEL_ZOOM_SPEED = 0.01
const PAGE_LABEL_GAP = 6

export function DiagramCanvas() {
  const grid = useDiagramStore((state) => state.grid)
  const schema = useDiagramStore((state) => state.schema)
  const positions = useDiagramStore((state) => state.positions)
  const fontName = useDiagramStore((state) => state.fontName)
  const orientation = useDiagramStore((state) => state.orientation)
  const view = useDiagramStore((state) => state.view)
  const size = useDiagramStore((state) => state.viewport)
  const { grabTable, releaseTable, moveTable, panBy, zoomAt, fitView, setViewport } = useDiagramStore.getState()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const cell = cellMetrics(fontName)
  const page = a4Page(grid, cell, orientation)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(([entry]) => entry && setViewport({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) zoomAt(Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED), { x: event.offsetX, y: event.offsetY })
      else panBy(-event.deltaX, -event.deltaY)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const ratio = window.devicePixelRatio
    ctx.canvas.width = size.width * ratio
    ctx.canvas.height = size.height * ratio
    ctx.setTransform(ratio * view.zoom, 0, 0, ratio * view.zoom, ratio * view.x, ratio * view.y)
    const left = Math.floor(-view.x / view.zoom / cell.width)
    const top = Math.floor(-view.y / view.zoom / cell.height)
    const visibleArea = {
      left,
      top,
      right: left + Math.ceil(size.width / view.zoom / cell.width),
      bottom: top + Math.ceil(size.height / view.zoom / cell.height),
    }
    const lineWidth = Math.max(1, 1 / view.zoom)
    paintDots(ctx, visibleArea, fontName, lineWidth)
    ctx.fillStyle = chromeColors.paper
    ctx.fillRect(page.x, page.y, page.width, page.height)
    ctx.fillStyle = chromeColors.dim
    ctx.font = fontCss(fontName)
    ctx.textBaseline = 'bottom'
    ctx.fillText(paperLabel(orientation), page.x, page.y - PAGE_LABEL_GAP)
    paintGrid(ctx, grid, { fontName, lineWidth })
  }, [grid, fontName, orientation, page, view, size, cell])

  const cellAt = (event: PointerEvent<HTMLCanvasElement>): Point => ({
    x: Math.floor((event.nativeEvent.offsetX - view.x) / view.zoom / cell.width),
    y: Math.floor((event.nativeEvent.offsetY - view.y) / view.zoom / cell.height),
  })

  const tableAt = (point: Point) =>
    schema.tables.findLast((table) => {
      const origin = positions[table.name]
      const { width, height } = measureEntity(table)
      return origin && point.x >= origin.x && point.x < origin.x + width && point.y >= origin.y && point.y < origin.y + height
    })

  const center = { x: size.width / 2, y: size.height / 2 }
  const zoomIn = () => zoomAt(ZOOM_STEP, center)
  const zoomOut = () => zoomAt(1 / ZOOM_STEP, center)
  const resetZoom = () => zoomAt(1 / view.zoom, center)

  const shortcuts: Record<string, () => void> = { '=': zoomIn, '+': zoomIn, '-': zoomOut, '0': resetZoom, f: fitView }
  const runShortcut = (event: KeyboardEvent<HTMLDivElement>) => {
    const shortcut = shortcuts[event.key.toLowerCase()]
    if (!shortcut || event.metaKey || event.ctrlKey) return
    event.preventDefault()
    shortcut()
  }

  const startGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = cellAt(event)
    const table = event.button === 0 ? tableAt(point) : undefined
    const origin = table && positions[table.name]
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.style.cursor = table ? 'move' : 'grabbing'
    if (table && origin) {
      gestureRef.current = { kind: 'move', name: table.name, offset: { x: point.x - origin.x, y: point.y - origin.y } }
      grabTable(table.name)
      return
    }
    gestureRef.current = { kind: 'pan', last: { x: event.clientX, y: event.clientY } }
    releaseTable()
  }

  const continueGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current
    if (!gesture) {
      event.currentTarget.style.cursor = tableAt(cellAt(event)) ? 'move' : 'grab'
      return
    }
    if (gesture.kind === 'pan') {
      panBy(event.clientX - gesture.last.x, event.clientY - gesture.last.y)
      gesture.last = { x: event.clientX, y: event.clientY }
      return
    }
    const point = cellAt(event)
    moveTable(gesture.name, { x: point.x - gesture.offset.x, y: point.y - gesture.offset.y })
  }

  const endGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    gestureRef.current = null
    event.currentTarget.style.cursor = 'grab'
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={runShortcut}
      aria-label="Diagram canvas"
      className="relative min-h-0 flex-1 overflow-hidden outline-none"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height }}
        className="absolute inset-0 block touch-none select-none"
        onPointerDown={startGesture}
        onPointerMove={continueGesture}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
      />
      <div className="absolute right-4 bottom-4 flex border-2 border-(--fg) bg-(--bg)">
        <CommandButton label="−" title="Zoom out [-]" onClick={zoomOut} />
        <CommandButton label={`${Math.round(view.zoom * 100).toString().padStart(3, '0')}%`} title="Reset to 100% [0]" onClick={resetZoom} />
        <CommandButton label="+" title="Zoom in [+]" onClick={zoomIn} />
        <CommandButton label="FIT" title="Fit diagram [F]" onClick={fitView} />
      </div>
    </div>
  )
}
