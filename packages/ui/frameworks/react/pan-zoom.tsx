'use client'
import { type ComponentProps, type ReactNode } from 'react'
import { panZoom } from '@master/ui/behaviors/pan-zoom.js'
import { toolbar } from '@master/ui/behaviors/toolbar.js'
import { useBehavior } from './use-behavior'

export interface PanZoomProps extends Omit<ComponentProps<'div'>, 'defaultValue' | 'ref'> {
  /** The zoom, where 1 is the content's own size; null while the content is fitted to the view. */
  value?: number | null
  defaultValue?: number | null
  /** Called once a zoom has come to rest. */
  onValueChange?: (value: number | null) => void
  /** The furthest, .1 by default, and the nearest, 4. */
  min?: number
  max?: number
  /** The name of the view: what is looked at. */
  label: string
  /** The names of the row of buttons and of the buttons, which show only an icon. */
  controlsLabel?: string
  outLabel?: string
  inLabel?: string
  fitLabel?: string
  /** Read before the level on the button that shows the content at its own size. */
  actualLabel?: string
  /** What the status says of a zoom. A percentage by default. */
  describe?: (zoom: number) => string
  /** Classes for the view, such as a `texture` for the ground under the content. */
  viewClassName?: string
  /** Classes for the content, such as its width. */
  contentClassName?: string
  /** What is looked at. */
  children?: ReactNode
}

/**
 * A view onto something larger than its room, with the buttons that go nearer and further. The children are what
 * is looked at. `--pan-zoom` in `style` says how the content stands before the page has its script.
 */
export function PanZoom({ value, defaultValue, onValueChange, min, max, label, controlsLabel = 'Zoom', outLabel = 'Further away', inLabel = 'Nearer', fitLabel = 'Show it whole', actualLabel = 'Show at its own size, now', describe, viewClassName, contentClassName, className, children, ...root }: PanZoomProps) {
  const ref = useBehavior(panZoom, { min, max, describe }, { value, defaultValue, onValueChange })
  const controls = useBehavior(toolbar)
  return (
    <div className={className ? `pan-zoom ${className}` : 'pan-zoom'} ref={ref} {...root}>
      <div className={viewClassName ? `pan-zoom-view ${viewClassName}` : 'pan-zoom-view'} role="region" tabIndex={0} aria-label={label}>
        <div className={contentClassName ? `pan-zoom-content ${contentClassName}` : 'pan-zoom-content'}>{children}</div>
      </div>
      <div className="toolbar pan-zoom-controls" role="toolbar" aria-label={controlsLabel} {...{ focusgroup: 'toolbar wrap' }} ref={controls}>
        <button type="button" className="btn btn-sm btn-square btn-quiet pan-zoom-out" aria-label={outLabel}>
          <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8L13 8" /></svg>
        </button>
        <button type="button" className="btn btn-sm btn-quiet pan-zoom-actual">
          <span className="sr-only">{`${actualLabel} `}</span>
          <span className="pan-zoom-level" />
        </button>
        <button type="button" className="btn btn-sm btn-square btn-quiet pan-zoom-in" aria-label={inLabel}>
          <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8L13 8" /><path d="M8 3L8 13" /></svg>
        </button>
        <span className="toolbar-separator" role="separator" aria-orientation="vertical" />
        <button type="button" className="btn btn-sm btn-square btn-quiet pan-zoom-fit" aria-label={fitLabel}>
          <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.6667 6L2.6667 3.6667A1 1 0 0 1 3.6667 2.6667L6 2.6667" /><path d="M10 2.6667L12.3333 2.6667A1 1 0 0 1 13.3333 3.6667L13.3333 6" /><path d="M13.3333 10L13.3333 12.3333A1 1 0 0 1 12.3333 13.3333L10 13.3333" /><path d="M6 13.3333L3.6667 13.3333A1 1 0 0 1 2.6667 12.3333L2.6667 10" /></svg>
        </button>
      </div>
      <p className="pan-zoom-status" role="status" />
    </div>
  )
}
