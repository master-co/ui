<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'
  import type { ScheduleChange, ScheduleEvent, ScheduleMessages, ScheduleValue } from '@master/ui/behaviors/schedule.js'

  export type { ScheduleChange, ScheduleEvent, ScheduleValue }

  /** A stretch of empty time the reader asked a new event for. */
  export interface ScheduleStretch {
    start: string
    end: string
    allDay: boolean
  }

  /** The words of the header, in the page's language. */
  export interface ScheduleLabels {
    today?: string
    previous?: string
    next?: string
    /** The name of the view switch. */
    view?: string
    day?: string
    week?: string
    month?: string
    agenda?: string
  }

  export interface ScheduleProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
    events: ScheduleEvent[]
    /** The day and the view on show. Bind it, or leave it out: today's month. */
    value?: ScheduleValue
    onValueChange?: (value: ScheduleValue) => void
    /** An event without an `href` is a button: this hears it pressed. */
    onEventClick?: (event: ScheduleEvent) => void
    /** The reader may take empty time for a new event and move the events on the hours. */
    editable?: boolean
    /** A stretch of empty time was asked for: a dragged range, a press on the hours, Enter on a slot, a day of a month. */
    onCreate?: (stretch: ScheduleStretch) => void
    /** An event was moved. Give `events` with its new times to take the move; leave them and it stays. */
    onEventMove?: (change: ScheduleChange) => void
    /** An event's end was moved. Give `events` with its new times to take it. */
    onEventResize?: (change: ScheduleChange) => void
    /** Today, as `YYYY-MM-DD`, or with the time, `YYYY-MM-DDTHH:mm`, for the line of now. Give it when the schedule is rendered on a server, so both sides agree. */
    today?: string
    /** A BCP 47 tag for the names. Give it when the schedule is rendered on a server. */
    locale?: string
    /** The first day of a week, 0 for Sunday to 6 for Saturday. The locale's own by default. */
    weekStart?: number
    /** How many events a day of a month shows before the rest go behind its more button. */
    lanes?: number
    /** The hours a day or a week shows at least. */
    from?: number
    to?: number
    /** The working hours, as `[from, to]`: the hours outside them, and the days the locale's week ends with, are tinted. */
    work?: [number, number]
    /** The IANA zone the events' times are in: it is named over the hours, and today and now are read in it. */
    timeZone?: string
    /** The least an event is drawn as on the hours, in minutes. 30 by default. */
    shortest?: number
    /** What a slot and a carried event move by, in minutes. 30 by default. */
    step?: number
    /** The body scrolls by itself and the headings stick: give the schedule a height. */
    scroll?: boolean
    messages?: ScheduleMessages
    labels?: ScheduleLabels
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { schedule, scheduleLayout, type ScheduleItem } from '@master/ui/behaviors/schedule.js'
  import { behavior } from './behavior.svelte.js'

  let { events, value = $bindable(), onValueChange, onEventClick, editable, onCreate, onEventMove, onEventResize, today, locale, weekStart, lanes, from, to, work, timeZone, shortest, step, scroll, messages, labels = {}, class: className, ...root }: ScheduleProps = $props()
  const id = $props.id()
  const settings = () => ({ today, locale, weekStart, lanes, from, to, work, timeZone, shortest, messages })
  const first = untrack(() => scheduleLayout(value, settings()).value)
  let shown = $state(first)
  const layout = $derived(scheduleLayout(shown, { ...settings(), events }))
  // The events are the owner's. The behavior is told of them, so it can carry one, and a change it asks for is
  // the owner's to take: it is cancelled here, and arrives when `events` come back with the new times.
  let handle: ReturnType<typeof schedule> | null = null
  const attach = behavior(schedule, () => ({ ...settings(), editable, step, value: first, draw: (next: ScheduleValue) => { shown = next } }), {
    value: () => value,
    change: (next) => { value = next; onValueChange?.(next) },
    attached: (attached) => {
      handle = attached as ReturnType<typeof schedule> | null
      if (handle) handle.events = untrack(() => events)
    },
    on: {
      // The behavior's own event and not a click: the click that ends a drag is not a press of the event.
      select: (pressed) => { const { detail } = pressed as CustomEvent<{ event: ScheduleEvent } | undefined>; if (detail?.event) onEventClick?.(detail.event) },
      create: asked => onCreate?.((asked as CustomEvent<ScheduleStretch>).detail),
      move: (asked) => { asked.preventDefault(); onEventMove?.((asked as CustomEvent<ScheduleChange>).detail) },
      resize: (asked) => { asked.preventDefault(); onEventResize?.((asked as CustomEvent<ScheduleChange>).detail) },
    },
  })
  $effect(() => {
    const next = events
    if (handle) handle.events = next
  })
  const slot = $derived(messages?.slot ?? 'New event')
  // Where a slot rests until the reader moves it: an hour from where work begins.
  const rest = $derived(Math.max(layout.from, Math.min(layout.to - 1, layout.work ? layout.work[0] : Math.max(layout.from, 9))))
  const stop = $derived(layout.days.find(day => day.selected) ?? layout.days[0])
  // A day of a month owns the events beside its cell: each gets a name, counted through the month.
  const named = $derived.by(() => {
    let serial = 0
    return layout.weeks.map(week => week.days.map(day => ({ items: day.items.map(() => `${id}e${++serial}`), list: day.hidden ? `${id}e${++serial}` : '' })))
  })
  const more = $derived(messages?.more ?? ((count: number) => `+${count} more`))
  const moreLabel = $derived(messages?.moreLabel ?? ((count: number, day: string) => `${count} more ${count === 1 ? 'event' : 'events'}, ${day}`))
  const words = $derived({ today: 'Today', previous: 'Previous', next: 'Next', view: 'View', day: 'Day', week: 'Week', month: 'Month', agenda: 'Agenda', ...labels })
  const views = ['day', 'week', 'month', 'agenda'] as const
  const lane = (item: ScheduleItem) => `--column: ${item.column}; --span: ${item.span}; --lane: ${item.lane}`
</script>

<!--
  @component
  A schedule the reader moves through by the day, the week, the month or as an agenda. Svelte writes the
  period from `scheduleLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior
  answers the header and the day numbers and asks for the period to show.
-->
{#snippet event(item: ScheduleItem, style?: string, name?: string)}
  {#if item.event.href}
    <a id={name} class={['schedule-event', item.classes]} {style} href={item.event.href} aria-label={item.label}><span class="schedule-title">{item.title}</span>{#if item.time && !item.allDay}{' '}<span class="schedule-time">{item.time}</span>{/if}</a>
  {:else}
    <button type="button" id={name} class={['schedule-event', item.classes]} {style} value={item.id} aria-label={item.label}><span class="schedule-title">{item.title}</span>{#if item.time && !item.allDay}{' '}<span class="schedule-time">{item.time}</span>{/if}</button>
  {/if}
{/snippet}

{#snippet list(items: ScheduleItem[])}
  <ol class="schedule-list">
    {#each items as item (item.id)}<li>{@render event(item)}</li>{/each}
  </ol>
{/snippet}

<section class={['schedule-view', className]} aria-labelledby="{id}title" {@attach attach} {...root}>
  <div class="schedule-view-header">
    <button type="button" class="btn btn-sm schedule-view-today">{words.today}</button>
    <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-previous" aria-label={words.previous}>
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(180 8 8)" /></svg>
    </button>
    <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-next" aria-label={words.next}>
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>
    </button>
    <h2 class="schedule-view-title" id="{id}title" aria-live="polite">{layout.title}</h2>
    <div class="segmented segmented-sm schedule-view-switch" role="radiogroup" aria-label={words.view}>
      {#each views as name (name)}
        <label class="segmented-item"><input type="radio" class="segmented-input" name="{id}view" value={name} checked={first.view === name} />{words[name]}</label>
      {/each}
    </div>
  </div>
  <div class={['schedule-view-body', scroll && 'schedule-view-scroll']}>
    {#if layout.value.view === 'month'}
      <div class="schedule-month">
        <div class="schedule-weekdays" aria-hidden="true">
          {#each layout.weekdays as weekday (weekday.name)}<span class="schedule-weekday">{weekday.short}</span>{/each}
        </div>
        <div class="schedule-weeks" role="grid" aria-label={layout.title}>
          {#each layout.weeks as week, row (week.days[0]!.date)}
            <div class="schedule-week" role="row" style="--lanes: {week.lanes}">
              {#each week.days as day, index (day.date)}
                {@const names = named[row]![index]!}
                <div class={['schedule-date', day.outside && 'schedule-date-outside']} role="gridcell" style="--column: {index + 1}; --count: {day.count}" aria-current={day.today ? 'date' : undefined} aria-selected={day.selected ? 'true' : undefined} aria-owns={[...names.items, ...(names.list ? [`${names.list}more`, names.list] : [])].join(' ') || undefined}>
                  <button type="button" class="schedule-date-number" value={day.date} tabindex={day.selected ? 0 : -1} aria-label={day.summary}>{day.text}</button>
                </div>
                {#each day.items as item, at (item.id)}{@render event(item, lane(item), names.items[at])}{/each}
                {#if names.list}
                  <button type="button" id="{names.list}more" class="schedule-more" style="--column: {index + 1}" popovertarget={names.list} aria-label={moreLabel(day.hidden, day.label)}>{more(day.hidden)}</button>
                  <div id={names.list} popover="" class="popover"><p class="schedule-agenda-date">{day.label}</p>{@render list(day.all)}</div>
                {/if}
              {/each}
            </div>
          {/each}
        </div>
        {#if layout.selected}
          <section class="schedule-selected" aria-label={layout.selected.label}>
            <h3 class="schedule-agenda-date">{layout.selected.label}</h3>
            {#if layout.selected.items.length}{@render list(layout.selected.items)}{:else}<div class="empty"><p class="empty-title">{layout.words.empty}</p></div>{/if}
          </section>
        {/if}
      </div>
    {:else if layout.value.view === 'agenda'}
      {#if layout.agenda.length}
        <ol class="schedule-agenda">
          {#each layout.agenda as day (day.date)}
            <li class="schedule-agenda-day" aria-current={day.today ? 'date' : undefined}><h3 class="schedule-agenda-date">{day.heading}</h3>{@render list(day.items)}</li>
          {/each}
        </ol>
      {:else}
        <div class="empty"><p class="empty-title">{layout.words.empty}</p></div>
      {/if}
    {:else}
      <div
        class={['schedule', layout.now !== null && 'schedule-now', editable && 'schedule-editable']}
        style="--schedule-from: {layout.from}; --schedule-to: {layout.to}; --schedule-days: {layout.days.length}{layout.now === null ? '' : `; --now: ${Math.round(layout.now * 1000) / 1000}`}{layout.work ? `; --schedule-work-from: ${layout.work[0]}; --schedule-work-to: ${layout.work[1]}` : ''}"
      >
        {#if layout.zone}<span class="schedule-zone" role="note" title={layout.zone.name} aria-label={layout.zone.name}>{layout.zone.label}</span>{/if}
        <ol class="schedule-rail" aria-hidden="true">
          {#each layout.rail as label, index (index)}<li>{label}</li>{/each}
        </ol>
        {#each layout.days as day, index (day.date)}
          <div class="schedule-day" data-value={day.date} style="--column: {index + 1}{day.off ? '; --schedule-work-from: 0; --schedule-work-to: 0' : ''}" aria-current={day.today ? 'date' : undefined}>
            {#if layout.days.length > 1}
              <h3 class="schedule-heading"><span aria-hidden="true">{day.weekday}</span>{' '}<button type="button" class="schedule-date-number" value={day.date} aria-pressed={day.selected} aria-label={day.summary}>{day.text}</button></h3>
            {:else}
              <h3 class="schedule-heading" aria-label={day.label}>{day.label}</h3>
            {/if}
            <ol class="schedule-events" aria-label={day.label}>
              {#if editable}
                <li>
                  <div class="schedule-slot" role="slider" tabindex={day === stop ? 0 : -1} aria-orientation="vertical" aria-label="{slot}, {day.label}" aria-valuemin={layout.from * 60} aria-valuemax={layout.to * 60} aria-valuenow={rest * 60} style="--start: {rest}; --end: {rest + 1}">
                    <span class="schedule-title">{slot}</span><span class="schedule-time"></span>
                  </div>
                </li>
              {/if}
              {#each day.items as item (item.id)}<li>{@render event(item, `--start: ${item.start}; --end: ${item.end}; --lane: ${item.lane}; --lanes: ${item.lanes}`)}</li>{/each}
            </ol>
          </div>
        {/each}
        {#if layout.allDay.length}
          <div class="schedule-allday" role="group" aria-label={layout.words.allDay}>
            <span class="schedule-allday-label" aria-hidden="true">{layout.words.allDay}</span>
            {#each layout.allDay as item (item.id)}{@render event(item, lane(item))}{/each}
            {#each layout.allDaySelected as item (item.id)}{@render event(item, lane(item))}{/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
  <p class="schedule-status" role="status"></p>
</section>
