<script lang="ts">
import type { ScheduleChange, ScheduleEvent, ScheduleValue } from '@master/ui/behaviors/schedule.js'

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
</script>

<script setup lang="ts">
import { computed, onMounted, onUpdated, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { schedule, scheduleLayout, type ScheduleItem, type ScheduleMessages } from '@master/ui/behaviors/schedule.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { events, editable, today, locale, weekStart, lanes, from, to, work, timeZone, shortest, step, scroll, messages, labels = {} } = defineProps<{
  events: ScheduleEvent[]
  /** The reader may take empty time for a new event and move the events on the hours. */
  editable?: boolean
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
}>()
/** The day and the view on show: `v-model`. Today's month by default. */
const model = defineModel<ScheduleValue>()
/**
 * An event without an `href` is a button: `eventClick` hears it pressed. `create` hears a stretch of empty time
 * asked for. `eventMove` and `eventResize` hear a change of an event's times: give `events` with the new times
 * to take it; leave them and the event stays.
 */
const emit = defineEmits<{ eventClick: [event: ScheduleEvent], create: [stretch: ScheduleStretch], eventMove: [change: ScheduleChange], eventResize: [change: ScheduleChange] }>()

/*
 * A schedule the reader moves through by the day, the week, the month or as an agenda. Vue writes the period
 * from `scheduleLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior answers
 * the header and the day numbers and asks for the period to show.
 */
const id = useId()
const settings = () => ({ today, locale, weekStart, lanes, from, to, work, timeZone, shortest, messages })
const first = scheduleLayout(model.value, settings()).value
const shown = shallowRef<ScheduleValue>(first)
const layout = computed(() => scheduleLayout(shown.value, { ...settings(), events }))
const root = useTemplateRef<HTMLElement>('root')
const behavior = useBehavior(root, schedule, () => ({ ...settings(), editable, step, value: first, draw: (next: ScheduleValue) => { shown.value = next } }), model, {
  // The behavior's own event and not a click: the click that ends a drag is not a press of the event.
  select: (pressed) => { const { detail } = pressed as CustomEvent<{ event: ScheduleEvent } | undefined>; if (detail?.event) emit('eventClick', detail.event) },
  create: asked => emit('create', (asked as CustomEvent<ScheduleStretch>).detail),
  move: (asked) => { asked.preventDefault(); emit('eventMove', (asked as CustomEvent<ScheduleChange>).detail) },
  resize: (asked) => { asked.preventDefault(); emit('eventResize', (asked as CustomEvent<ScheduleChange>).detail) },
})
// The events are the owner's. The behavior is told of them, so it can carry one, and a change it asks for is
// the owner's to take: it is cancelled above, and arrives when `events` come back with the new times.
let told: unknown
let given: unknown
const tell = () => {
  const handle = behavior.handle() as ReturnType<typeof schedule> | undefined
  if (!handle || (handle === told && events === given)) return
  told = handle
  given = events
  handle.events = events
}
onMounted(tell)
onUpdated(tell)
watch(() => events, tell, { flush: 'post' })
const slot = computed(() => messages?.slot ?? 'New event')
// Where a slot rests until the reader moves it: an hour from where work begins.
const rest = computed(() => Math.max(layout.value.from, Math.min(layout.value.to - 1, layout.value.work ? layout.value.work[0] : Math.max(layout.value.from, 9))))
const stop = computed(() => layout.value.days.find(day => day.selected) ?? layout.value.days[0])
// A day of a month owns the events beside its cell: each gets a name, counted through the month.
const named = computed(() => {
  let serial = 0
  return layout.value.weeks.map(week => week.days.map(day => ({ items: day.items.map(() => `${id}-e${++serial}`), list: day.hidden ? `${id}-e${++serial}` : '' })))
})
const owned = (names: { items: string[], list: string }) => [...names.items, ...(names.list ? [`${names.list}-more`, names.list] : [])].join(' ') || undefined
const more = computed(() => messages?.more ?? ((count: number) => `+${count} more`))
const moreLabel = computed(() => messages?.moreLabel ?? ((count: number, day: string) => `${count} more ${count === 1 ? 'event' : 'events'}, ${day}`))
const words = computed(() => ({ today: 'Today', previous: 'Previous', next: 'Next', view: 'View', day: 'Day', week: 'Week', month: 'Month', agenda: 'Agenda', ...labels }))
const views = ['day', 'week', 'month', 'agenda'] as const
const lane = (item: ScheduleItem) => `--column: ${item.column}; --span: ${item.span}; --lane: ${item.lane}`
const hours = (item: ScheduleItem) => `--start: ${item.start}; --end: ${item.end}; --lane: ${item.lane}; --lanes: ${item.lanes}`
</script>

<template>
  <section class="schedule-view" :aria-labelledby="`${id}-title`" ref="root" v-bind="$attrs">
    <div class="schedule-view-header">
      <button type="button" class="btn btn-sm schedule-view-today">{{ words.today }}</button>
      <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-previous" :aria-label="words.previous">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(180 8 8)" /></svg>
      </button>
      <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-next" :aria-label="words.next">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>
      </button>
      <h2 class="schedule-view-title" :id="`${id}-title`" aria-live="polite">{{ layout.title }}</h2>
      <div class="segmented segmented-sm schedule-view-switch" role="radiogroup" :aria-label="words.view">
        <label v-for="name in views" :key="name" class="segmented-item"><input type="radio" class="segmented-input" :name="`${id}-view`" :value="name" :checked="first.view === name" />{{ words[name] }}</label>
      </div>
    </div>
    <div class="schedule-view-body" :class="{ 'schedule-view-scroll': scroll }">
      <div v-if="layout.value.view === 'month'" class="schedule-month">
        <div class="schedule-weekdays" aria-hidden="true">
          <span v-for="weekday in layout.weekdays" :key="weekday.name" class="schedule-weekday">{{ weekday.short }}</span>
        </div>
        <div class="schedule-weeks" role="grid" :aria-label="layout.title">
          <div v-for="(week, row) in layout.weeks" :key="week.days[0]!.date" class="schedule-week" role="row" :style="`--lanes: ${week.lanes}`">
            <template v-for="(day, index) in week.days" :key="day.date">
              <div class="schedule-date" :class="{ 'schedule-date-outside': day.outside }" role="gridcell" :style="`--column: ${index + 1}; --count: ${day.count}`" :aria-current="day.today ? 'date' : undefined" :aria-selected="day.selected ? 'true' : undefined" :aria-owns="owned(named[row]![index]!)">
                <button type="button" class="schedule-date-number" :value="day.date" :tabindex="day.selected ? 0 : -1" :aria-label="day.summary">{{ day.text }}</button>
              </div>
              <template v-for="(item, at) in day.items" :key="item.id">
                <a v-if="item.event.href" :id="named[row]![index]!.items[at]" :class="['schedule-event', item.classes]" :style="lane(item)" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
                <button v-else type="button" :id="named[row]![index]!.items[at]" :class="['schedule-event', item.classes]" :style="lane(item)" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
              </template>
              <template v-if="day.hidden">
                <button type="button" :id="`${named[row]![index]!.list}-more`" class="schedule-more" :style="`--column: ${index + 1}`" :popovertarget="named[row]![index]!.list" :aria-label="moreLabel(day.hidden, day.label)">{{ more(day.hidden) }}</button>
                <div :id="named[row]![index]!.list" popover="" class="popover">
                  <p class="schedule-agenda-date">{{ day.label }}</p>
                  <ol class="schedule-list">
                    <li v-for="item in day.all" :key="item.id">
                      <a v-if="item.event.href" :class="['schedule-event', item.classes]" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
                      <button v-else type="button" :class="['schedule-event', item.classes]" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
                    </li>
                  </ol>
                </div>
              </template>
            </template>
          </div>
        </div>
        <section v-if="layout.selected" class="schedule-selected" :aria-label="layout.selected.label">
          <h3 class="schedule-agenda-date">{{ layout.selected.label }}</h3>
          <ol v-if="layout.selected.items.length" class="schedule-list">
            <li v-for="item in layout.selected.items" :key="item.id">
              <a v-if="item.event.href" :class="['schedule-event', item.classes]" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
              <button v-else type="button" :class="['schedule-event', item.classes]" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
            </li>
          </ol>
          <div v-else class="empty"><p class="empty-title">{{ layout.words.empty }}</p></div>
        </section>
      </div>
      <template v-else-if="layout.value.view === 'agenda'">
        <ol v-if="layout.agenda.length" class="schedule-agenda">
          <li v-for="day in layout.agenda" :key="day.date" class="schedule-agenda-day" :aria-current="day.today ? 'date' : undefined">
            <h3 class="schedule-agenda-date">{{ day.heading }}</h3>
            <ol class="schedule-list">
              <li v-for="item in day.items" :key="item.id">
                <a v-if="item.event.href" :class="['schedule-event', item.classes]" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
                <button v-else type="button" :class="['schedule-event', item.classes]" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
              </li>
            </ol>
          </li>
        </ol>
        <div v-else class="empty"><p class="empty-title">{{ layout.words.empty }}</p></div>
      </template>
      <div
        v-else
        class="schedule"
        :class="{ 'schedule-now': layout.now !== null, 'schedule-editable': editable }"
        :style="`--schedule-from: ${layout.from}; --schedule-to: ${layout.to}; --schedule-days: ${layout.days.length}${layout.now === null ? '' : `; --now: ${Math.round(layout.now * 1000) / 1000}`}${layout.work ? `; --schedule-work-from: ${layout.work[0]}; --schedule-work-to: ${layout.work[1]}` : ''}`"
      >
        <span v-if="layout.zone" class="schedule-zone" role="note" :title="layout.zone.name" :aria-label="layout.zone.name">{{ layout.zone.label }}</span>
        <ol class="schedule-rail" aria-hidden="true"><li v-for="(label, index) in layout.rail" :key="index">{{ label }}</li></ol>
        <div v-for="(day, index) in layout.days" :key="day.date" class="schedule-day" :data-value="day.date" :style="`--column: ${index + 1}${day.off ? '; --schedule-work-from: 0; --schedule-work-to: 0' : ''}`" :aria-current="day.today ? 'date' : undefined">
          <h3 v-if="layout.days.length > 1" class="schedule-heading"><span aria-hidden="true">{{ day.weekday }}</span>{{ ' ' }}<button type="button" class="schedule-date-number" :value="day.date" :aria-pressed="day.selected" :aria-label="day.summary">{{ day.text }}</button></h3>
          <h3 v-else class="schedule-heading" :aria-label="day.label">{{ day.label }}</h3>
          <ol class="schedule-events" :aria-label="day.label">
            <li v-if="editable">
              <div class="schedule-slot" role="slider" :tabindex="day === stop ? 0 : -1" aria-orientation="vertical" :aria-label="`${slot}, ${day.label}`" :aria-valuemin="layout.from * 60" :aria-valuemax="layout.to * 60" :aria-valuenow="rest * 60" :style="`--start: ${rest}; --end: ${rest + 1}`">
                <span class="schedule-title">{{ slot }}</span><span class="schedule-time"></span>
              </div>
            </li>
            <li v-for="item in day.items" :key="item.id">
              <a v-if="item.event.href" :class="['schedule-event', item.classes]" :style="hours(item)" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
              <button v-else type="button" :class="['schedule-event', item.classes]" :style="hours(item)" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
            </li>
          </ol>
        </div>
        <div v-if="layout.allDay.length" class="schedule-allday" role="group" :aria-label="layout.words.allDay">
          <span class="schedule-allday-label" aria-hidden="true">{{ layout.words.allDay }}</span>
          <template v-for="item in layout.allDay" :key="item.id">
            <a v-if="item.event.href" :class="['schedule-event', item.classes]" :style="lane(item)" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
            <button v-else type="button" :class="['schedule-event', item.classes]" :style="lane(item)" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
          </template>
          <template v-for="item in layout.allDaySelected" :key="`day:${item.id}`">
            <a v-if="item.event.href" :class="['schedule-event', item.classes]" :style="lane(item)" :href="item.event.href" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></a>
            <button v-else type="button" :class="['schedule-event', item.classes]" :style="lane(item)" :value="item.id" :aria-label="item.label"><span class="schedule-title">{{ item.title }}</span><template v-if="item.time && !item.allDay">{{ ' ' }}<span class="schedule-time">{{ item.time }}</span></template></button>
          </template>
        </div>
      </div>
    </div>
    <p class="schedule-status" role="status"></p>
  </section>
</template>
