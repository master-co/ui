<script lang="ts">
import type { ChartConfig, ChartSeries } from '@master/ui/behaviors/chart.js'

export type { ChartConfig, ChartSeries }
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { chart, chartLayout, type ChartLayout, type ChartMark, type ChartReference, type ChartType } from '@master/ui/behaviors/chart.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

// A legend, its checkboxes and the scale's figures are the chart's to decide when they are left out: absent is not false.
const { type, label, labels, series, stacked, horizontal = undefined, mark, curve, min, max, ticks, axis = undefined, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend = undefined, toggle = undefined, legendLabel, hole, center, total, subtotals, good, share = undefined, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, select } = defineProps<{
  /** `bar` by default. */
  type?: ChartType
  /** What the chart shows and in what unit: the plot's accessible name. */
  label?: string
  /** The names along the scale, around a radar or of a heatmap's columns. */
  labels?: string[]
  series?: ChartSeries[]
  /** Bars, or areas, stand on each other instead of side by side. `percent` makes every stack a whole; `stream` centers stacked areas on a middle line. */
  stacked?: boolean | 'percent' | 'stream'
  /** Bars, ranges, dumbbells, boxes and a waterfall's steps run across, one row to a label. A bullet and a strip plot run across unless this is false; a pyramid and a diverging chart always do. */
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
  /** Every bar's value is written at its end, a diverging chart's shares on their parts, and a strip plot's medians over their rules. */
  values?: boolean
  /** The index of the point that is the point of the chart: it is marked `aria-current`. */
  current?: number
  /** The index of a period still running, counted as `current` is: its bars are hatched and the line into it is dashed. */
  partial?: number
  /** Whether a legend is written. With two series or more by default; a heatmap's is the scale of its tone, written unless this is false. */
  legend?: boolean
  /** Whether the legend's entries are checkboxes that show and hide a series. True by default. */
  toggle?: boolean
  /** The legend's accessible name. `Series` by default, and `Scale` for a heatmap's. */
  legendLabel?: string
  /** A donut's hole, as a share of its radius. .7 by default. */
  hole?: number
  /** What stands in a donut's hole, within rings or in the middle of a sunburst. A `value` that is a function is called with the sum of the values shown, so a total follows the legend. */
  center?: { value: string | ((total: number) => string), label?: string }
  /** A waterfall's closing bar: its name. Without one the chart ends on its last step. */
  total?: string
  /** In a waterfall, the indices of the labels that are subtotals: a bar on the baseline at the count there, whose own value is not read. */
  subtotals?: number[]
  /** Which way a waterfall's step is good. `up` by default; `down` for costs, where a step up takes the danger ink. */
  good?: 'up' | 'down'
  /** What a funnel's stage writes after its value: its share of the first stage, `first` by default; of the stage before it, `previous`; or nothing, `false`. */
  share?: 'first' | 'previous' | false
  /** A dumbbell and a slope write the change from each row's or line's first value to its last, signed: as `format` writes a value, or as a function given here writes it. A pyramid says how much more the larger side of a row holds in its readout, with no sign. */
  change?: boolean | ((change: number) => string)
  /** The names of a bullet's bands, from the first to the last: `['Poor', 'Fair', 'Good']`. */
  grades?: string[]
  /** In a waffle, what one cell counts, in place of a hundred cells that are each a percent. */
  unit?: number
  /** The series the chart is about, by name: the others step back and keep their colors and places. */
  highlight?: string | string[]
  /** About how many bins a histogram sorts its readings into. Chosen from their count by default. */
  bins?: number
  /** In a bump chart, the lowest value ranks first. */
  ascending?: boolean
  /** The words the chart writes, in the page's language: a box plot's five figures, and what follows the name of a period still running, or that whole name when `partial` holds `{label}`. */
  words?: { min?: string, q1?: string, median?: string, q3?: string, max?: string, partial?: string, above?: string, below?: string, within?: string, missing?: string, value?: string, target?: string, change?: string, cumulative?: string, count?: string, reading?: string }
  /** Values and moments the page names on the plot: a dashed line at a `value` of the scale or `at` a place along the other one, or a band `from` a value `to` another, each with its `label`. */
  references?: ChartReference[]
  /** When each step is, in place of `labels`, in a line or an area chart: a `Date`, a timestamp or a date string to a point. The points stand where their times fall. */
  times?: (Date | number | string)[]
  /** An IANA time zone the times are written in, such as `Asia/Tokyo`. The reader's own by default; give it when a server writes the chart. */
  timeZone?: string
  /** `log` marks the scale in powers of ten, for values that span orders of magnitude. */
  scale?: 'linear' | 'log'
  /** A scatter's scale across: `log` as `scale`, or `time`, where each point's `x` is a moment. */
  xScale?: 'linear' | 'log' | 'time'
  /** What the plot says, in words, when there is nothing to draw: no series, or no value among them. `No data` by default; an empty string writes nothing. */
  empty?: string
  /** In a heatmap, the value that means neither side, such as 0 for a change: a cell is as dark as its value is far from it, in one color over it and another under it. */
  midpoint?: number
  /** In a diverging chart with an odd count of series, where the one in the middle stands: `split`, the default, on zero with half of it to either side, or `apart`, on a line of its own after the others. */
  neutral?: 'split' | 'apart'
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
const layout = computed(() => chartLayout({ type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, hidden: hidden.value }))
const root = useTemplateRef<HTMLElement>('root')
/** The last chosen point the owner gave or was told. */
let given: number | null | undefined
// Attached again, the behavior starts from the point last chosen; `given` is no reactive value, so choosing does not attach it again.
const behavior = useBehavior(root, chart, () => ({ hidden: first, draw: (next: string[]) => { hidden.value = next }, select, selected: given }), model, {
  chartselect: (event) => {
    selected.value = given = (event as CustomEvent<{ index: number | null }>).detail.index
    // A choice the owner did not take is put back, as a value is.
    void nextTick(write)
  },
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
/** What a value, a label or a reference's line carries for the stylesheet: widths of plot and lengths, in em, and shares of the plot. */
const carried = (item: { rule?: number, room?: number, need?: number, until?: number, tone?: number, tall?: number }) => [item.tone === undefined ? '' : `--chart-tone: ${item.tone}%`, item.rule === undefined ? '' : `--chart-rule: ${item.rule}`, item.room === undefined ? '' : `--chart-room: ${item.room}`, item.need === undefined ? '' : `--chart-need: ${item.need}`, item.until === undefined ? '' : `--chart-until: ${item.until}`, item.tall === undefined ? '' : `--chart-tall: ${item.tall}`].filter(Boolean).join('; ') || undefined
/** What a tick carries for the stylesheet: its place, and the widths of plot a name under it is written between; any other tick has no style. */
const place = (tick: ChartLayout['ticks'][number]) => {
  const style = [tick.at ? `--chart-x: ${tick.at[0]}; --chart-y: ${tick.at[1]}` : '', tick.need === undefined ? '' : `--chart-need: ${tick.need}`, tick.until === undefined ? '' : `--chart-until: ${tick.until}`].filter(Boolean).join('; ')
  return style ? { style } : undefined
}
</script>

<template>
  <figure class="chart" ref="root" v-bind="$attrs">
    <div class="chart-body" :style="`--chart-gutter: ${layout.gutter}; --chart-tail: ${layout.tail}${layout.middle ? `; --chart-middle: ${layout.middle}` : ''}${layout.free ? `; --chart-free: ${layout.free}` : ''}`">
      <!-- A list of nothing is no list: with no point to read, the plot is a picture with the chart's name. -->
      <svg :class="layout.classes" :role="layout.points.length ? 'list' : 'img'" :aria-label="layout.label || undefined">
        <g aria-hidden="true">
          <line v-for="(line, index) in layout.grid" :key="index" class="chart-grid" :class="[line.base && 'chart-grid-base', line.side && `chart-grid-${line.side}`]" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" />
          <template v-for="(tick, index) in layout.ticks" :key="index"><text v-if="!tick.over" :class="tick.classes" :x="tick.x" :y="tick.y" v-bind="place(tick)">{{ tick.text }}</text></template>
        </g>
        <svg class="chart-canvas" :viewBox="layout.viewBox" :preserveAspectRatio="layout.stretch ? 'none' : undefined" :role="layout.radial ? 'presentation' : undefined" :aria-hidden="layout.radial ? undefined : 'true'">
          <path v-for="(path, index) in layout.paths" :key="index" :class="classes(path)" :d="path.d" v-bind="known(path)" />
          <template v-if="layout.radial">
            <g v-for="(point, position) in layout.points" :key="point.index" class="chart-point" role="listitem" :aria-label="point.text" :aria-current="point.current ? 'true' : undefined" :data-label="point.label" :data-series="point.series" :data-child="point.child" :data-also="point.also?.join(' ')" :tabindex="position ? -1 : 0" :style="`--chart-x: ${point.x}; --chart-y: ${point.y}; --chart-reach: ${point.reach}; --chart-index: ${point.index}`">
              <path v-if="point.hit && 'd' in point.hit" class="chart-hit" :d="point.hit.d" />
              <circle v-else-if="point.hit && 'r' in point.hit" class="chart-hit" :cx="point.hit.cx" :cy="point.hit.cy" :r="point.hit.r" />
              <rect v-else-if="point.hit" class="chart-hit" :x="point.hit.x" :y="point.hit.y" :width="point.hit.width" :height="point.hit.height" />
              <line v-if="point.cursor" class="chart-cursor" :x1="point.cursor.x1" :y1="point.cursor.y1" :x2="point.cursor.x2" :y2="point.cursor.y2" />
              <template v-for="(item, at) in point.marks" :key="at">
                <rect v-if="item.kind === 'bar'" :class="classes(item)" :x="item.x" :y="item.y" :width="item.width" :height="item.height" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
                <circle v-else-if="item.kind === 'dot'" :class="classes(item)" :cx="item.cx" :cy="item.cy" :r="item.r || undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
                <line v-else-if="item.kind === 'line'" :class="classes(item)" :x1="item.x1" :y1="item.y1" :x2="item.x2" :y2="item.y2" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
                <path v-else :class="classes(item)" :d="item.d" :stroke-width="item.stroke || undefined" :pathLength="item.kind === 'arc' ? 1 : undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              </template>
            </g>
          </template>
        </svg>
        <template v-if="!layout.radial">
          <g v-for="(point, position) in layout.points" :key="point.index" class="chart-point" role="listitem" :aria-label="point.text" :aria-current="point.current ? 'true' : undefined" :data-label="point.label" :data-series="point.series" :data-child="point.child" :data-also="point.also?.join(' ')" :tabindex="position ? -1 : 0" :style="`--chart-x: ${point.x}; --chart-y: ${point.y}; --chart-reach: ${point.reach}; --chart-index: ${point.index}`">
            <path v-if="point.hit && 'd' in point.hit" class="chart-hit" :d="point.hit.d" />
            <circle v-else-if="point.hit && 'r' in point.hit" class="chart-hit" :cx="point.hit.cx" :cy="point.hit.cy" :r="point.hit.r" />
            <rect v-else-if="point.hit" class="chart-hit" :x="point.hit.x" :y="point.hit.y" :width="point.hit.width" :height="point.hit.height" />
            <line v-if="point.cursor" class="chart-cursor" :x1="point.cursor.x1" :y1="point.cursor.y1" :x2="point.cursor.x2" :y2="point.cursor.y2" />
            <template v-for="(item, at) in point.marks" :key="at">
              <rect v-if="item.kind === 'bar'" :class="classes(item)" :x="item.x" :y="item.y" :width="item.width" :height="item.height" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              <circle v-else-if="item.kind === 'dot'" :class="classes(item)" :cx="item.cx" :cy="item.cy" :r="item.r || undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              <line v-else-if="item.kind === 'line'" :class="classes(item)" :x1="item.x1" :y1="item.y1" :x2="item.x2" :y2="item.y2" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
              <path v-else :class="classes(item)" :d="item.d" :stroke-width="item.stroke || undefined" :pathLength="item.kind === 'arc' ? 1 : undefined" v-bind="known(item)" :data-name="item.name" :data-value="named(item)" />
            </template>
          </g>
        </template>
        <!-- A figure among the marks and a reference's line stand over the marks, and under what is written. -->
        <g v-if="layout.ticks.some((tick) => tick.over) || layout.rules.length || layout.values.length" aria-hidden="true">
          <template v-for="(tick, index) in layout.ticks" :key="`over-${index}`"><text v-if="tick.over" :class="tick.classes" :x="tick.x" :y="tick.y" v-bind="place(tick)">{{ tick.text }}</text></template>
          <line v-for="(rule, index) in layout.rules.filter((rule) => !rule.frame)" :key="`rule-${index}`" :class="rule.classes" :x1="rule.x1" :y1="rule.y1" :x2="rule.x2" :y2="rule.y2" :style="carried(rule)" />
          <!-- A part of a line that is moved past a value is drawn in the plot's own box, which cuts what leaves the plot. -->
          <svg v-if="layout.rules.some((rule) => rule.frame)" class="chart-rule-frame" width="100%" height="100%">
            <line v-for="(rule, index) in layout.rules.filter((rule) => rule.frame)" :key="index" :class="rule.classes" :x1="rule.x1" :y1="rule.y1" :x2="rule.x2" :y2="rule.y2" :style="carried(rule)" />
          </svg>
          <text v-for="(written, index) in layout.values" :key="index" :class="written.classes" :x="written.x" :y="written.y" :style="carried(written)">{{ written.text }}</text>
        </g>
      </svg>
      <div v-if="layout.center" class="chart-center">
        <p v-if="layout.center.value" class="chart-center-value">{{ layout.center.value }}</p>
        <p v-if="layout.center.label" class="chart-center-label">{{ layout.center.label }}</p>
      </div>
      <p v-if="layout.empty" class="chart-empty">{{ layout.empty }}</p>
      <div class="chart-tip" aria-hidden="true" hidden></div>
    </div>
    <div v-if="layout.scale" class="chart-legend" role="img" :aria-label="layout.scale.label">
      <span class="chart-key" :class="layout.scale.category && `category-${layout.scale.category}`">{{ layout.scale.low }}<span class="chart-scale"><span v-for="tone in layout.scale.under?.steps ?? []" :key="`under-${tone}`" class="chart-scale-step" :class="`category-${layout.scale.under?.category}`" :style="`--chart-tone: ${tone}%`"></span><span v-for="tone in layout.scale.steps" :key="tone" class="chart-scale-step" :style="`--chart-tone: ${tone}%`"></span></span><template v-if="layout.scale.low !== layout.scale.high">{{ layout.scale.high }}</template></span>
    </div>
    <div v-else-if="layout.legend.length && layout.toggle" class="chart-legend" role="group" :aria-label="layout.legendLabel">
      <label v-for="key in layout.legend" :key="key.name" class="chart-key" :class="key.category && `category-${key.category}`"><input type="checkbox" class="chart-key-input" :value="key.name" :checked="!key.hidden" /><span :class="key.mark" :style="key.tone === undefined ? undefined : { '--chart-tone': `${key.tone}%` }"></span>{{ key.name }}<span v-if="key.value !== undefined" class="chart-key-value">{{ key.value }}</span></label>
    </div>
    <ul v-else-if="layout.legend.length" class="chart-legend" :aria-label="layout.legendLabel">
      <li v-for="key in layout.legend" :key="key.name" class="chart-key" :class="key.category && `category-${key.category}`"><span :class="key.mark" :style="key.tone === undefined ? undefined : { '--chart-tone': `${key.tone}%` }"></span>{{ key.name }}<span v-if="key.value !== undefined" class="chart-key-value">{{ key.value }}</span></li>
    </ul>
  </figure>
</template>
