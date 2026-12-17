<script lang="ts">
import type { ChartConfig, ChartSeries } from '@master/ui/behaviors/chart.js'

export type { ChartConfig, ChartSeries }
</script>

<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { chart, chartLayout, type ChartLayout, type ChartMark, type ChartType } from '@master/ui/behaviors/chart.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

// A legend, its checkboxes and the scale's figures are the chart's to decide when they are left out: absent is not false.
const { type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis = undefined, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend = undefined, toggle = undefined, legendLabel, hole, center, total, bins, ascending, words, locale, select } = defineProps<{
  /** `bar` by default. */
  type?: ChartType
  /** What the chart shows and in what unit: the plot's accessible name. */
  label?: string
  /** The names along the scale, around a radar or of a heatmap's columns. */
  labels?: string[]
  series?: ChartSeries[]
  /** Bars, or areas, stand on each other instead of side by side. `percent` makes every stack a whole; `stream` centers stacked areas on a middle line. */
  stacked?: boolean | 'percent' | 'stream'
  /** Bars, ranges, dumbbells and boxes run across, one row to a label. */
  horizontal?: boolean
  /** How a bar is drawn: `lollipop` is a stem with a dot at its end. */
  mark?: 'bar' | 'lollipop'
  /** How a line goes from point to point. `smooth` never overshoots a value. */
  curve?: 'smooth' | 'linear' | 'step'
  /** Where the scale starts and ends. 0, or the lowest value below it, to a round number above the highest by default. */
  min?: number
  max?: number
  /** About how many steps the scale is marked in. 4 by default. */
  ticks?: number
  /** Whether the scale's figures are written. False leaves its hairlines alone. */
  axis?: boolean
  /** How a value is written beside its name. */
  format?: (value: number) => string
  /** How a tick is written. Compact once the scale reaches 10,000 by default. */
  tickFormat?: (value: number) => string
  /** A scatter's scale across, as `min`, `max`, `ticks` and `tickFormat`. */
  xMin?: number
  xMax?: number
  xTicks?: number
  xFormat?: (value: number) => string
  /** A line's points are always marked, not only the one under the pointer. */
  dots?: boolean
  /** Every bar's value is written at its end. */
  values?: boolean
  /** The index of the point that is the point of the chart: it is marked `aria-current`. */
  current?: number
  /** The index of a period still running, counted as `current` is: its bars are hatched and the line into it is dashed. */
  partial?: number
  /** Whether a legend is written. With two series or more by default. */
  legend?: boolean
  /** Whether the legend's entries are checkboxes that show and hide a series. True by default. */
  toggle?: boolean
  /** The legend's accessible name. `Series` by default. */
  legendLabel?: string
  /** A donut's hole, as a share of its radius. .7 by default. */
  hole?: number
  /** What stands in a donut's hole or within rings. */
  center?: { value: string, label?: string }
  /** A waterfall's closing bar: its name. Without one the chart ends on its last step. */
  total?: string
  /** About how many bins a histogram sorts its readings into. Chosen from their count by default. */
  bins?: number
  /** In a bump chart, the lowest value ranks first. */
  ascending?: boolean
  /** The words the chart writes, in the page's language: a box plot's five figures, and what follows the name of a period still running, or that whole name when `partial` holds `{label}`. */
  words?: { min?: string, q1?: string, median?: string, q3?: string, max?: string, partial?: string }
  /** A BCP 47 tag for the numbers. `en-US` by default. */
  locale?: string
  /** A point can be chosen with a press, Enter or Space: the plot is then a listbox and the chosen point is marked `aria-selected`. */
  select?: boolean
}>()
/** The names of the hidden series, as the legend's unchecked boxes say: `v-model`. None by default. */
const model = defineModel<string[]>()
/** The index of the chosen point, counted as `current` is, or null for none: `v-model:selected`. Leave it out and the chart keeps its own. */
const selected = defineModel<number | null>('selected')

/*
 * A chart, in every form the chart behavior lays out, in one SVG. Vue writes it from
 * `chartLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior shows the
 * readout of the point under the pointer or the keys, and says which series the legend hides.
 *
 * The points are written in one of two places: in the canvas where the layout is `radial`, on the plot otherwise. The
 * first written, whatever its index, is the stop in the tab order of the first render; the behavior moves it from
 * there.
 */
const first = model.value ?? []
const hidden = shallowRef<string[]>(first)
const layout = computed(() => chartLayout({ type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, bins, ascending, words, locale, hidden: hidden.value }))
const root = useTemplateRef<HTMLElement>('root')
/** The last chosen point the owner gave or was told. */
let given: number | null | undefined
// Attached again, the behavior starts from the point last chosen; `given` is no reactive value, so choosing does not attach it again.
const behavior = useBehavior(root, chart, () => ({ hidden: first, draw: (next: string[]) => { hidden.value = next }, select, selected: given }), model, {
  chartselect: (event) => { selected.value = given = (event as CustomEvent<{ index: number | null }>).detail.index },
})
const handle = () => behavior.handle() as ReturnType<typeof chart> | undefined
/** The chosen point is the behavior's: it is written in once the behavior holds the chart, and again when the owner gives another. */
const write = () => {
  const next = selected.value
  const current = handle()
  if (next === undefined || !current || next === given) return
  current.selected = given = next
}
onMounted(write)
watch(selected, write, { flush: 'post' })
const classes = (item: ChartMark | ChartLayout['paths'][number]) => (item.category ? `${item.classes} category-${item.category}` : item.classes)
const named = (item: ChartMark) => (item.name === undefined ? undefined : item.value ?? '')
/** What only a mark knows, a share of its color or a bubble's size, goes on as a custom property; any other mark has no style. */
const known = (item: { tone?: number, size?: number }) => {
  const style = [item.tone === undefined ? '' : `--chart-tone: ${item.tone}%`, item.size === undefined ? '' : `--chart-dot: ${item.size}px`].filter(Boolean).join('; ')
  return style ? { style } : undefined
}
/** A name around a radar is moved to its place in the square; any other tick has no style. */
const place = (at: [number, number] | null) => (at ? { style: `--chart-x: ${at[0]}; --chart-y: ${at[1]}` } : undefined)
</script>

<template>
  <figure class="chart" ref="root" v-bind="$attrs">
    <div class="chart-body" :style="`--chart-gutter: ${layout.gutter}; --chart-tail: ${layout.tail}`">
      <svg :class="layout.classes" role="list" :aria-label="layout.label || undefined">
        <g aria-hidden="true">
          <line v-for="(line, index) in layout.grid" :key="index" class="chart-grid" :class="{ 'chart-grid-base': line.base }" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" />
          <text v-for="(tick, index) in layout.ticks" :key="index" :class="tick.classes" :x="tick.x" :y="tick.y" v-bind="place(tick.at)">{{ tick.text }}</text>
        </g>
        <svg class="chart-canvas" :viewBox="layout.viewBox" :preserveAspectRatio="layout.stretch ? 'none' : undefined" :role="layout.radial ? 'presentation' : undefined" :aria-hidden="layout.radial ? undefined : 'true'">
          <path v-for="(path, index) in layout.paths" :key="index" :class="classes(path)" :d="path.d" v-bind="known(path)" />
          <template v-if="layout.radial">
            <g v-for="(point, position) in layout.points" :key="point.index" class="chart-point" role="listitem" :aria-label="point.text" :aria-current="point.current ? 'true' : undefined" :data-label="point.label" :tabindex="position ? -1 : 0" :style="`--chart-x: ${point.x}; --chart-y: ${point.y}; --chart-reach: ${point.reach}; --chart-index: ${point.index}`">
              <path v-if="point.hit && 'd' in point.hit" class="chart-hit" :d="point.hit.d" />
              <circle v-else-if="point.hit && 'r' in point.hit" class="chart-hit" :cx="point.hit.cx" :cy="point.hit.cy" :r="point.hit.r" />
              <rect v-else-if="point.hit" class="chart-hit" :x="point.hit.x" :y="point.hit.y" :width="point.hit.width" :height="point.hit.height" />
              <line v-if="point.cursor" class="chart-cursor" :x1="point.cursor.x1" :y1="point.cursor.y1" :x2="point.cursor.x2" :y2="point.cursor.y2" />
              <template v-for="(item, at) in point.marks" :key="at">
                <rect v-if="item.kind === 'bar'" :class="classes(item)" :x="item.x" :y="item.y" :width="item.width" :height="item.height" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
                <circle v-else-if="item.kind === 'dot'" :class="classes(item)" :cx="item.cx" :cy="item.cy" :r="item.r || undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
                <line v-else-if="item.kind === 'line'" :class="classes(item)" :x1="item.x1" :y1="item.y1" :x2="item.x2" :y2="item.y2" :data-name="item.name" :data-value="named(item)" />
                <path v-else :class="classes(item)" :d="item.d" :stroke-width="item.stroke || undefined" :pathLength="item.kind === 'arc' ? 1 : undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              </template>
            </g>
          </template>
        </svg>
        <template v-if="!layout.radial">
          <g v-for="(point, position) in layout.points" :key="point.index" class="chart-point" role="listitem" :aria-label="point.text" :aria-current="point.current ? 'true' : undefined" :data-label="point.label" :tabindex="position ? -1 : 0" :style="`--chart-x: ${point.x}; --chart-y: ${point.y}; --chart-reach: ${point.reach}; --chart-index: ${point.index}`">
            <path v-if="point.hit && 'd' in point.hit" class="chart-hit" :d="point.hit.d" />
            <circle v-else-if="point.hit && 'r' in point.hit" class="chart-hit" :cx="point.hit.cx" :cy="point.hit.cy" :r="point.hit.r" />
            <rect v-else-if="point.hit" class="chart-hit" :x="point.hit.x" :y="point.hit.y" :width="point.hit.width" :height="point.hit.height" />
            <line v-if="point.cursor" class="chart-cursor" :x1="point.cursor.x1" :y1="point.cursor.y1" :x2="point.cursor.x2" :y2="point.cursor.y2" />
            <template v-for="(item, at) in point.marks" :key="at">
              <rect v-if="item.kind === 'bar'" :class="classes(item)" :x="item.x" :y="item.y" :width="item.width" :height="item.height" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              <circle v-else-if="item.kind === 'dot'" :class="classes(item)" :cx="item.cx" :cy="item.cy" :r="item.r || undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              <line v-else-if="item.kind === 'line'" :class="classes(item)" :x1="item.x1" :y1="item.y1" :x2="item.x2" :y2="item.y2" :data-name="item.name" :data-value="named(item)" />
              <path v-else :class="classes(item)" :d="item.d" :stroke-width="item.stroke || undefined" :pathLength="item.kind === 'arc' ? 1 : undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
            </template>
          </g>
        </template>
        <g v-if="layout.values.length" aria-hidden="true">
          <text v-for="(written, index) in layout.values" :key="index" :class="written.classes" :x="written.x" :y="written.y">{{ written.text }}</text>
        </g>
      </svg>
      <div v-if="layout.center" class="chart-center">
        <p v-if="layout.center.value" class="chart-center-value">{{ layout.center.value }}</p>
        <p v-if="layout.center.label" class="chart-center-label">{{ layout.center.label }}</p>
      </div>
      <div class="chart-tip" aria-hidden="true" hidden></div>
    </div>
    <div v-if="layout.legend.length && layout.toggle" class="chart-legend" role="group" :aria-label="layout.legendLabel">
      <label v-for="key in layout.legend" :key="key.name" class="chart-key" :class="key.category && `category-${key.category}`"><input type="checkbox" class="chart-key-input" :value="key.name" :checked="!key.hidden" /><span :class="key.mark"></span>{{ key.name }}<span v-if="key.value !== undefined" class="chart-key-value">{{ key.value }}</span></label>
    </div>
    <ul v-else-if="layout.legend.length" class="chart-legend" :aria-label="layout.legendLabel">
      <li v-for="key in layout.legend" :key="key.name" class="chart-key" :class="key.category && `category-${key.category}`"><span :class="key.mark"></span>{{ key.name }}<span v-if="key.value !== undefined" class="chart-key-value">{{ key.value }}</span></li>
    </ul>
  </figure>
</template>
