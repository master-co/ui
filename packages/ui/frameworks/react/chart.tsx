'use client'
import { useEffect, useMemo, useReducer, useRef, useState, type ComponentProps, type CSSProperties } from 'react'
import { chart, chartLayout, type ChartConfig, type ChartLayout, type ChartMark, type ChartPoint, type ChartSeries } from '@master/ui/behaviors/chart.js'
import { useBehavior } from './use-behavior'

export type { ChartConfig, ChartSeries }

export interface ChartProps extends Omit<ComponentProps<'figure'>, 'defaultValue' | 'children' | 'ref'>, Omit<ChartConfig, 'hidden'> {
  /** The names of the hidden series, as the legend's unchecked boxes say. None by default. */
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
  /** A point can be chosen with a press, Enter or Space: the plot is then a listbox and the chosen point is marked `aria-selected`. */
  select?: boolean
  /** The index of the chosen point, counted as `current` is, or null for none. Leave it out and the chart keeps its own. */
  selected?: number | null
  /** Called with the index of the point the reader chooses, and null when they let it go. */
  onSelectedChange?: (selected: number | null) => void
}

const style = (properties: Record<string, string | number>) => properties as CSSProperties

const drawn = (item: ChartMark, index: number) => {
  const className = item.category ? `${item.classes} category-${item.category}` : item.classes
  const named = { 'data-name': item.name, 'data-value': item.name === undefined ? undefined : item.value ?? '' }
  // What only this mark knows, a share of its color or a bubble's size, goes on as a custom property.
  const known = item.tone === undefined && item.size === undefined ? undefined : style({ ...(item.tone === undefined ? null : { '--chart-tone': `${item.tone}%` }), ...(item.size === undefined ? null : { '--chart-dot': `${item.size}px` }) })
  if (item.kind === 'bar') return <rect className={className} x={item.x} y={item.y} width={item.width} height={item.height} style={known} {...named} key={index} />
  if (item.kind === 'dot') return <circle className={className} cx={item.cx} cy={item.cy} r={item.r || undefined} style={known} {...named} key={index} />
  if (item.kind === 'line') return <line className={className} x1={item.x1} y1={item.y1} x2={item.x2} y2={item.y2} style={known} {...named} key={index} />
  return <path className={className} d={item.d} strokeWidth={item.stroke || undefined} pathLength={item.kind === 'arc' ? 1 : undefined} style={known} {...named} key={index} />
}

const hit = (area: NonNullable<ChartPoint['hit']>) => 'd' in area
  ? <path className="chart-hit" d={area.d} />
  : 'r' in area
    ? <circle className="chart-hit" cx={area.cx} cy={area.cy} r={area.r} />
    : <rect className="chart-hit" x={area.x} y={area.y} width={area.width} height={area.height} />

/** What a tick carries for the stylesheet: its place, and the widths of plot a name under it is written between. */
const placed = (tick: ChartLayout['ticks'][number]) => !tick.at && tick.need === undefined ? undefined : style({
  ...(tick.at ? { '--chart-x': tick.at[0], '--chart-y': tick.at[1] } : null),
  ...(tick.need === undefined ? null : { '--chart-need': tick.need }),
  ...(tick.until === undefined ? null : { '--chart-until': tick.until }),
})

/** What a value, a label or a reference's line carries for the stylesheet: widths of plot and lengths, in em, and shares of the plot. */
const carried = (item: { rule?: number, room?: number, need?: number, until?: number, tone?: number, tall?: number }) => item.rule === undefined && item.room === undefined && item.need === undefined && item.until === undefined && item.tone === undefined && item.tall === undefined ? undefined : style({
  ...(item.tone === undefined ? null : { '--chart-tone': `${item.tone}%` }),
  ...(item.rule === undefined ? null : { '--chart-rule': item.rule }),
  ...(item.room === undefined ? null : { '--chart-room': item.room }),
  ...(item.need === undefined ? null : { '--chart-need': item.need }),
  ...(item.until === undefined ? null : { '--chart-until': item.until }),
  ...(item.tall === undefined ? null : { '--chart-tall': item.tall }),
})

const entry = (key: ChartLayout['legend'][number]) => (
  <><span className={key.mark} style={key.tone === undefined ? undefined : style({ '--chart-tone': `${key.tone}%` })} />{key.name}{key.value === undefined ? null : <span className="chart-key-value">{key.value}</span>}</>
)

/**
 * A chart, in every form the chart behavior lays out, in one SVG. React writes it from
 * `chartLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior shows the
 * readout of the point under the pointer or the keys, and says which series the legend hides.
 */
export function Chart({ type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, value, defaultValue, onValueChange, select, selected, onSelectedChange, className, ...root }: ChartProps) {
  const [first] = useState(() => value ?? defaultValue ?? [])
  const [hidden, setHidden] = useState(first)
  const layout = useMemo(
    () => chartLayout({ type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, hidden }),
    [type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, hidden],
  )
  const handle = useRef<ReturnType<typeof chart> | null>(null)
  /** The last chosen point the owner gave or was told. */
  const known = useRef<number | null | undefined>(undefined)
  const told = useRef(onSelectedChange)
  told.current = onSelectedChange
  const [, again] = useReducer((count: number) => count + 1, 0)
  const ref = useBehavior(chart, { hidden: first, draw: setHidden, select }, {
    value,
    defaultValue,
    onValueChange,
    // The chosen point is the behavior's: it is written in once the behavior holds the chart, and again when the owner gives another.
    attached: (attached: unknown) => {
      handle.current = attached as ReturnType<typeof chart> | null
      if (handle.current && known.current !== undefined) handle.current.selected = known.current
    },
    on: {
      chartselect: (event: Event) => {
        known.current = (event as CustomEvent<{ index: number | null }>).detail.index
        told.current?.(known.current)
        again()
      },
    },
  } as never)
  // A choice the owner was told of and did not take is put back, as a value is.
  useEffect(() => {
    if (selected === undefined || selected === known.current || !handle.current) return
    handle.current.selected = known.current = selected
  })

  // The first point is the stop in the tab order of the first render; the behavior moves it from there.
  const points = layout.points.map((point, index) => (
    <g className="chart-point" role="listitem" aria-label={point.text} aria-current={point.current ? 'true' : undefined} data-label={point.label} data-series={point.series} data-child={point.child} data-also={point.also?.join(' ')} tabIndex={index ? -1 : 0} style={style({ '--chart-x': point.x, '--chart-y': point.y, '--chart-reach': point.reach, '--chart-index': point.index })} key={point.index}>
      {point.hit ? hit(point.hit) : null}
      {point.cursor ? <line className="chart-cursor" x1={point.cursor.x1} y1={point.cursor.y1} x2={point.cursor.x2} y2={point.cursor.y2} /> : null}
      {point.marks.map(drawn)}
    </g>
  ))
  const paths = layout.paths.map((path, index) => <path className={path.category ? `${path.classes} category-${path.category}` : path.classes} d={path.d} style={path.tone === undefined ? undefined : style({ '--chart-tone': `${path.tone}%` })} key={index} />)

  return (
    <figure className={className ? `chart ${className}` : 'chart'} ref={ref} {...root}>
      <div className="chart-body" style={style({ '--chart-gutter': layout.gutter, '--chart-tail': layout.tail, ...(layout.middle ? { '--chart-middle': layout.middle } : null), ...(layout.free ? { '--chart-free': layout.free } : null) })}>
        {/* A list of nothing is no list: with no point to read, the plot is a picture with the chart's name. */}
        <svg className={layout.classes} role={layout.points.length ? 'list' : 'img'} aria-label={layout.label || undefined}>
          <g aria-hidden="true">
            {layout.grid.map((line, index) => <line className={`chart-grid${line.base ? ' chart-grid-base' : ''}${line.side ? ` chart-grid-${line.side}` : ''}`} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} key={index} />)}
            {layout.ticks.map((tick, index) => tick.over ? null : <text className={tick.classes} x={tick.x} y={tick.y} style={placed(tick)} key={index}>{tick.text}</text>)}
          </g>
          <svg className="chart-canvas" viewBox={layout.viewBox} preserveAspectRatio={layout.stretch ? 'none' : undefined} role={layout.radial ? 'presentation' : undefined} aria-hidden={layout.radial ? undefined : 'true'}>{paths}{layout.radial ? points : null}</svg>
          {layout.radial ? null : points}
          {/* A figure among the marks and a reference's line stand over the marks, and under what is written. */}
          {layout.ticks.some(tick => tick.over) || layout.rules.length || layout.values.length ? (
            <g aria-hidden="true">
              {layout.ticks.map((tick, index) => tick.over ? <text className={tick.classes} x={tick.x} y={tick.y} style={placed(tick)} key={`over-${index}`}>{tick.text}</text> : null)}
              {layout.rules.filter(rule => !rule.frame).map((rule, index) => <line className={rule.classes} x1={rule.x1} y1={rule.y1} x2={rule.x2} y2={rule.y2} style={carried(rule)} key={`rule-${index}`} />)}
              {/* A part of a line that is moved past a value is drawn in the plot's own box, which cuts what leaves the plot. */}
              {layout.rules.some(rule => rule.frame) ? (
                <svg className="chart-rule-frame" width="100%" height="100%">
                  {layout.rules.filter(rule => rule.frame).map((rule, index) => <line className={rule.classes} x1={rule.x1} y1={rule.y1} x2={rule.x2} y2={rule.y2} style={carried(rule)} key={index} />)}
                </svg>
              ) : null}
              {layout.values.map((written, index) => <text className={written.classes} x={written.x} y={written.y} style={carried(written)} key={index}>{written.text}</text>)}
            </g>
          ) : null}
        </svg>
        {layout.center ? (
          <div className="chart-center">
            {layout.center.value ? <p className="chart-center-value">{layout.center.value}</p> : null}
            {layout.center.label ? <p className="chart-center-label">{layout.center.label}</p> : null}
          </div>
        ) : null}
        {layout.empty ? <p className="chart-empty">{layout.empty}</p> : null}
        <div className="chart-tip" aria-hidden="true" hidden />
      </div>
      {layout.scale ? (
        <div className="chart-legend" role="img" aria-label={layout.scale.label}>
          <span className={layout.scale.category ? `chart-key category-${layout.scale.category}` : 'chart-key'}>
            {layout.scale.low}
            <span className="chart-scale">
              {layout.scale.under?.steps.map(tone => <span className={`chart-scale-step category-${layout.scale!.under!.category}`} style={style({ '--chart-tone': `${tone}%` })} key={`under-${tone}`} />)}
              {layout.scale.steps.map(tone => <span className="chart-scale-step" style={style({ '--chart-tone': `${tone}%` })} key={tone} />)}
            </span>
            {layout.scale.low === layout.scale.high ? null : layout.scale.high}
          </span>
        </div>
      ) : !layout.legend.length ? null : layout.toggle ? (
        <div className="chart-legend" role="group" aria-label={layout.legendLabel}>
          {layout.legend.map(key => (
            <label className={key.category ? `chart-key category-${key.category}` : 'chart-key'} key={key.name}>
              <input type="checkbox" className="chart-key-input" value={key.name} defaultChecked={!key.hidden} />{entry(key)}
            </label>
          ))}
        </div>
      ) : (
        <ul className="chart-legend" aria-label={layout.legendLabel}>
          {layout.legend.map(key => <li className={key.category ? `chart-key category-${key.category}` : 'chart-key'} key={key.name}>{entry(key)}</li>)}
        </ul>
      )}
    </figure>
  )
}
