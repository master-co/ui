<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'
  import type { ChartConfig, ChartSeries } from '@master/ui/behaviors/chart.js'

  export type { ChartConfig, ChartSeries }

  export interface ChartProps extends Omit<HTMLAttributes<HTMLElement>, 'children'>, Omit<ChartConfig, 'hidden'> {
    /** The names of the hidden series, as the legend's unchecked boxes say. Bind it, or leave it out: none. */
    value?: string[]
    onValueChange?: (value: string[]) => void
    /** A point can be chosen with a press, Enter or Space: the plot is then a listbox and the chosen point is marked `aria-selected`. */
    select?: boolean
    /** The index of the chosen point, counted as `current` is, or null for none. Bind it, or leave it out and the chart keeps its own. */
    selected?: number | null
    /** Called with the index of the point the reader chooses, and null when they let it go. */
    onSelectedChange?: (selected: number | null) => void
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { chart, chartLayout, type ChartLayout, type ChartMark } from '@master/ui/behaviors/chart.js'
  import { behavior } from './behavior.svelte.js'

  let { type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, value = $bindable(), onValueChange, select, selected = $bindable(), onSelectedChange, class: className, ...root }: ChartProps = $props()
  const first = untrack(() => value ?? [])
  let hidden = $state.raw(first)
  const layout = $derived(chartLayout({ type, label, labels, series, stacked, horizontal, mark, curve, min, max, ticks, axis, format, tickFormat, xMin, xMax, xTicks, xFormat, dots, values, current, partial, legend, toggle, legendLabel, hole, center, total, subtotals, good, share, change, grades, unit, highlight, bins, ascending, words, references, times, timeZone, scale, xScale, empty, midpoint, neutral, locale, hidden }))
  let handle = $state.raw<ReturnType<typeof chart> | null>(null)
  /** The last chosen point the owner gave or was told. */
  let given: number | null | undefined
  const attach = behavior(chart, () => ({ hidden: first, draw: (next: string[]) => { hidden = next }, select }), {
    value: () => value,
    change: (next) => { value = next; onValueChange?.(next) },
    // The chosen point is the behavior's: it is written in once the behavior holds the chart, and again when the owner gives another.
    attached: (attached) => {
      handle = attached as ReturnType<typeof chart> | null
      if (handle && given !== undefined) handle.selected = given
    },
    on: {
      chartselect: (event) => {
        const next = (event as CustomEvent<{ index: number | null }>).detail.index
        selected = given = next
        onSelectedChange?.(next)
      },
    },
  })

  $effect(() => {
    const next = selected
    if (next === undefined || !handle || next === given) return
    handle.selected = given = next
  })
  /** What a tick carries for the stylesheet: its place, and the widths of plot a name under it is written between. */
  const placed = (tick: ChartLayout['ticks'][number]) => [tick.at ? `--chart-x: ${tick.at[0]}; --chart-y: ${tick.at[1]}` : '', tick.need === undefined ? '' : `--chart-need: ${tick.need}`, tick.until === undefined ? '' : `--chart-until: ${tick.until}`].filter(Boolean).join('; ') || undefined
  /** What a value, a label or a reference's line carries for the stylesheet: widths of plot and lengths, in em, and shares of the plot. */
  const carried = (item: { rule?: number, room?: number, need?: number, until?: number, tone?: number, tall?: number }) => [item.tone === undefined ? '' : `--chart-tone: ${item.tone}%`, item.rule === undefined ? '' : `--chart-rule: ${item.rule}`, item.room === undefined ? '' : `--chart-room: ${item.room}`, item.need === undefined ? '' : `--chart-need: ${item.need}`, item.until === undefined ? '' : `--chart-until: ${item.until}`, item.tall === undefined ? '' : `--chart-tall: ${item.tall}`].filter(Boolean).join('; ') || undefined
  const classes = (item: ChartMark | ChartLayout['paths'][number]) => (item.category ? `${item.classes} category-${item.category}` : item.classes)
  /** What only a mark knows, a share of its color or a bubble's size, goes on as a custom property. */
  const known = (item: { tone?: number, size?: number }) => [item.tone === undefined ? '' : `--chart-tone: ${item.tone}%`, item.size === undefined ? '' : `--chart-dot: ${item.size}px`].filter(Boolean).join('; ') || undefined
</script>

<!--
  @component
  A chart, in every form the chart behavior lays out, in one SVG. Svelte writes it from
  `chartLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior shows the
  readout of the point under the pointer or the keys, and says which series the legend hides.
-->
{#snippet points()}
  {#each layout.points as point, at (point.index)}
    <!-- The first point is the stop in the tab order of the first render; the behavior moves it from there. A form
         may pass over a series, so the first point is the first written, whatever its index. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <g class="chart-point" role="listitem" aria-label={point.text} aria-current={point.current ? 'true' : undefined} data-label={point.label} data-series={point.series} data-child={point.child} data-also={point.also?.join(' ')} tabindex={at ? -1 : 0} style="--chart-x: {point.x}; --chart-y: {point.y}; --chart-reach: {point.reach}; --chart-index: {point.index}">
      {#if point.hit && 'd' in point.hit}
        <path class="chart-hit" d={point.hit.d} />
      {:else if point.hit && 'r' in point.hit}
        <circle class="chart-hit" cx={point.hit.cx} cy={point.hit.cy} r={point.hit.r} />
      {:else if point.hit}
        <rect class="chart-hit" x={point.hit.x} y={point.hit.y} width={point.hit.width} height={point.hit.height} />
      {/if}
      {#if point.cursor}<line class="chart-cursor" x1={point.cursor.x1} y1={point.cursor.y1} x2={point.cursor.x2} y2={point.cursor.y2} />{/if}
      {#each point.marks as item, at (at)}
        {#if item.kind === 'bar'}
          <rect class={classes(item)} x={item.x} y={item.y} width={item.width} height={item.height} style={known(item)} data-name={item.name} data-value={item.name === undefined ? undefined : item.value ?? ''} />
        {:else if item.kind === 'dot'}
          <circle class={classes(item)} cx={item.cx} cy={item.cy} r={item.r || undefined} style={known(item)} data-name={item.name} data-value={item.name === undefined ? undefined : item.value ?? ''} />
        {:else if item.kind === 'line'}
          <line class={classes(item)} x1={item.x1} y1={item.y1} x2={item.x2} y2={item.y2} style={known(item)} data-name={item.name} data-value={item.name === undefined ? undefined : item.value ?? ''} />
        {:else}
          <path class={classes(item)} d={item.d} stroke-width={item.stroke || undefined} pathLength={item.kind === 'arc' ? 1 : undefined} style={known(item)} data-name={item.name} data-value={item.name === undefined ? undefined : item.value ?? ''} />
        {/if}
      {/each}
    </g>
  {/each}
{/snippet}

{#snippet entry(key: ChartLayout['legend'][number])}
  <span class={key.mark} style:--chart-tone={key.tone === undefined ? undefined : `${key.tone}%`}></span>{key.name}{#if key.value !== undefined}<span class="chart-key-value">{key.value}</span>{/if}
{/snippet}

<figure class={['chart', className]} {@attach attach} {...root}>
  <div class="chart-body" style="--chart-gutter: {layout.gutter}; --chart-tail: {layout.tail}{layout.middle ? `; --chart-middle: ${layout.middle}` : ''}{layout.free ? `; --chart-free: ${layout.free}` : ''}">
    <!-- A list of nothing is no list: with no point to read, the plot is a picture with the chart's name. -->
    <svg class={layout.classes} role={layout.points.length ? 'list' : 'img'} aria-label={layout.label || undefined}>
      <g aria-hidden="true">
        {#each layout.grid as line, index (index)}<line class={['chart-grid', line.base && 'chart-grid-base', line.side && `chart-grid-${line.side}`]} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />{/each}
        {#each layout.ticks as tick, index (index)}{#if !tick.over}<text class={tick.classes} x={tick.x} y={tick.y} style={placed(tick)}>{tick.text}</text>{/if}{/each}
      </g>
      <svg class="chart-canvas" viewBox={layout.viewBox} preserveAspectRatio={layout.stretch ? 'none' : undefined} role={layout.radial ? 'presentation' : undefined} aria-hidden={layout.radial ? undefined : 'true'}>
        {#each layout.paths as path, index (index)}<path class={classes(path)} d={path.d} style={known(path)} />{/each}
        {#if layout.radial}{@render points()}{/if}
      </svg>
      {#if !layout.radial}{@render points()}{/if}
      <!-- A figure among the marks and a reference's line stand over the marks, and under what is written. -->
      {#if layout.ticks.some((tick) => tick.over) || layout.rules.length || layout.values.length}
        <g aria-hidden="true">
          {#each layout.ticks as tick, index (index)}{#if tick.over}<text class={tick.classes} x={tick.x} y={tick.y} style={placed(tick)}>{tick.text}</text>{/if}{/each}
          {#each layout.rules.filter((rule) => !rule.frame) as rule, index (index)}<line class={rule.classes} x1={rule.x1} y1={rule.y1} x2={rule.x2} y2={rule.y2} style={carried(rule)} />{/each}
          <!-- A part of a line that is moved past a value is drawn in the plot's own box, which cuts what leaves the plot. -->
          {#if layout.rules.some((rule) => rule.frame)}
            <svg class="chart-rule-frame" width="100%" height="100%">
              {#each layout.rules.filter((rule) => rule.frame) as rule, index (index)}<line class={rule.classes} x1={rule.x1} y1={rule.y1} x2={rule.x2} y2={rule.y2} style={carried(rule)} />{/each}
            </svg>
          {/if}
          {#each layout.values as written, index (index)}<text class={written.classes} x={written.x} y={written.y} style={carried(written)}>{written.text}</text>{/each}
        </g>
      {/if}
    </svg>
    {#if layout.center}
      <div class="chart-center">
        {#if layout.center.value}<p class="chart-center-value">{layout.center.value}</p>{/if}
        {#if layout.center.label}<p class="chart-center-label">{layout.center.label}</p>{/if}
      </div>
    {/if}
    {#if layout.empty}<p class="chart-empty">{layout.empty}</p>{/if}
    <div class="chart-tip" aria-hidden="true" hidden></div>
  </div>
  {#if layout.scale}
    <div class="chart-legend" role="img" aria-label={layout.scale.label}>
      <span class={['chart-key', layout.scale.category && `category-${layout.scale.category}`]}>{layout.scale.low}<span class="chart-scale">{#each layout.scale.under?.steps ?? [] as tone (tone)}<span class="chart-scale-step category-{layout.scale.under?.category}" style="--chart-tone: {tone}%"></span>{/each}{#each layout.scale.steps as tone (tone)}<span class="chart-scale-step" style="--chart-tone: {tone}%"></span>{/each}</span>{#if layout.scale.low !== layout.scale.high}{layout.scale.high}{/if}</span>
    </div>
  {:else if layout.legend.length && layout.toggle}
    <div class="chart-legend" role="group" aria-label={layout.legendLabel}>
      {#each layout.legend as key (key.name)}
        <label class={['chart-key', key.category && `category-${key.category}`]}><input type="checkbox" class="chart-key-input" value={key.name} checked={!key.hidden} />{@render entry(key)}</label>
      {/each}
    </div>
  {:else if layout.legend.length}
    <ul class="chart-legend" aria-label={layout.legendLabel}>
      {#each layout.legend as key (key.name)}<li class={['chart-key', key.category && `category-${key.category}`]}>{@render entry(key)}</li>{/each}
    </ul>
  {/if}
</figure>
