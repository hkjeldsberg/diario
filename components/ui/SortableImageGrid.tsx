'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * 2-column grid whose items can be reordered by dragging.
 * - Mouse/pen: drag starts after moving a few pixels.
 * - Touch: press and hold (~350 ms) to pick up, then drag; a quick swipe still scrolls the page.
 * Items live-reorder under the pointer; `onReorder` fires once on drop if the order changed.
 */

const MOUSE_DRAG_THRESHOLD = 6
const TOUCH_HOLD_MS = 350
const TOUCH_MOVE_TOLERANCE = 8
/** After a drop, items are still animating into place; treat that window as part of the drag. */
const SETTLE_MS = 400

interface Props {
  items: string[]
  enabled: boolean
  onReorder: (items: string[]) => void
  renderItem: (item: string, index: number, state: { dragging: boolean; anyDragging: boolean }) => ReactNode
  /** Extra non-sortable cells appended after the items (e.g. loading skeletons). */
  trailing?: ReactNode
  className?: string
}

interface Gesture {
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  index: number
  active: boolean
  timer: ReturnType<typeof setTimeout> | null
}

function move<T>(arr: T[], from: number, to: number): T[] {
  const next = arr.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export default function SortableImageGrid({ items, enabled, onReorder, renderItem, trailing, className }: Props) {
  // `preview` is the live order while dragging; null when idle.
  const [preview, setPreview] = useState<string[] | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [settling, setSettling] = useState(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const previewRef = useRef<string[] | null>(null)
  const suppressClick = useRef(false)
  const gridRef = useRef<HTMLDivElement>(null)

  const order = preview ?? items

  // While a touch drag is active, stop the page from scrolling under the finger.
  useEffect(() => {
    if (dragIndex === null) return
    const block = (e: TouchEvent) => e.preventDefault()
    document.addEventListener('touchmove', block, { passive: false })
    return () => document.removeEventListener('touchmove', block)
  }, [dragIndex])

  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current) }, [])

  function activate(g: Gesture) {
    g.active = true
    previewRef.current = items.slice()
    setPreview(previewRef.current)
    setDragIndex(g.index)
    if (g.pointerType === 'touch') navigator.vibrate?.(15)
  }

  function reset() {
    const g = gesture.current
    if (g?.timer) clearTimeout(g.timer)
    gesture.current = null
    previewRef.current = null
    setPreview(null)
    setDragIndex(null)
  }

  function handlePointerDown(e: React.PointerEvent, index: number) {
    if (!enabled || e.button !== 0) return
    if ((e.target as HTMLElement).closest('button')) return // let item buttons (remove) work
    const g: Gesture = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      index,
      active: false,
      timer: null,
    }
    if (e.pointerType === 'touch') {
      g.timer = setTimeout(() => {
        if (gesture.current === g) activate(g)
      }, TOUCH_HOLD_MS)
    }
    gesture.current = g
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }

  function handlePointerMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || e.pointerId !== g.pointerId) return
    const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY)

    if (!g.active) {
      if (g.pointerType === 'touch') {
        if (dist > TOUCH_MOVE_TOLERANCE) reset() // finger moved before hold completed → it's a scroll
        return
      }
      if (dist < MOUSE_DRAG_THRESHOLD) return
      activate(g)
    }

    // Find which grid cell is under the pointer and move the dragged item there.
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-sort-index]')
    if (!el || !gridRef.current?.contains(el)) return
    const target = Number(el.dataset.sortIndex)
    const current = previewRef.current
    if (!current || Number.isNaN(target) || target === g.index) return
    previewRef.current = move(current, g.index, target)
    g.index = target
    setPreview(previewRef.current)
    setDragIndex(target)
  }

  function handlePointerUp(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || e.pointerId !== g.pointerId) return
    const final = previewRef.current
    const wasActive = g.active
    reset()
    if (!wasActive || !final) return
    suppressClick.current = true // swallow the click that follows a drag
    setSettling(true)
    if (settleTimer.current) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(() => setSettling(false), SETTLE_MS)
    if (final.some((item, i) => item !== items[i])) onReorder(final)
  }

  return (
    <div ref={gridRef} className={className ?? 'grid grid-cols-2 gap-3 overflow-visible'}>
      {order.map((item, i) => (
        <div
          key={item}
          data-sort-index={i}
          onPointerDown={(e) => handlePointerDown(e, i)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={reset}
          onClickCapture={(e) => {
            if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); suppressClick.current = false }
          }}
          onContextMenu={(e) => { if (enabled) e.preventDefault() }}
          className={enabled ? (dragIndex === i ? 'cursor-grabbing' : 'cursor-grab') : undefined}
          style={enabled ? { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' } : undefined}
        >
          {renderItem(item, i, { dragging: dragIndex === i, anyDragging: dragIndex !== null || settling })}
        </div>
      ))}
      {trailing}
    </div>
  )
}
