'use client'
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from 'react'
import { schedule, scheduleLayout, type ScheduleChange, type ScheduleEvent, type ScheduleItem, type ScheduleMessages, type ScheduleValue } from '@master/ui/behaviors/schedule.js'
import { useBehavior } from './use-behavior'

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

export interface ScheduleProps extends Omit<ComponentProps<'section'>, 'defaultValue' | 'children' | 'ref'> {
  events: ScheduleEvent[]
  /** The day and the view on show. Today's month by default. */
  value?: ScheduleValue
  defaultValue?: ScheduleValue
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

const chevron = (turn?: number) => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={turn ? `rotate(${turn} 8 8)` : undefined} /></svg>
)

const style = (properties: Record<string, string | number>) => properties as CSSProperties

/**
 * A schedule the reader moves through by the day, the week, the month or as an agenda. React writes the
 * period from `scheduleLayout()`, the same layout the behavior writes, so it is in the first HTML; the behavior
 * answers the header and the day numbers and asks for the period to show.
 */
export function Schedule({ events, value, defaultValue, onValueChange, onEventClick, editable, onCreate, onEventMove, onEventResize, today, locale, weekStart, lanes, from, to, work, timeZone, shortest, step, scroll, messages, labels = {}, className, ...root }: ScheduleProps) {
  const id = useId()
  const settings = { today, locale, weekStart, lanes, from, to, work, timeZone, shortest, messages }
  const [first] = useState(() => scheduleLayout(value ?? defaultValue, settings).value)
  const [shown, setShown] = useState(first)
  const layout = useMemo(() => scheduleLayout(shown, { ...settings, events }), [shown, events, today, locale, weekStart, lanes, from, to, work?.[0], work?.[1], timeZone, shortest, messages])
  // The events are the owner's. The behavior is told of them, so it can carry one, and a change it asks for is
  // the owner's to take: it is cancelled here, and arrives when `events` come back with the new times.
  const handle = useRef<ReturnType<typeof schedule> | null>(null)
  const heard = useRef({ onEventClick, onCreate, onEventMove, onEventResize, events })
  heard.current = { onEventClick, onCreate, onEventMove, onEventResize, events }
  const ref = useBehavior(schedule, { ...settings, editable, step, value: first, draw: setShown }, {
    value,
    defaultValue,
    onValueChange,
    attached: (attached) => {
      handle.current = attached as ReturnType<typeof schedule> | null
      if (handle.current) handle.current.events = heard.current.events
    },
    on: {
      // The behavior's own event and not a click: the click that ends a drag is not a press of the event.
      select: pressed => { const { detail } = pressed as CustomEvent<{ event: ScheduleEvent } | undefined>; if (detail?.event) heard.current.onEventClick?.(detail.event) },
      create: asked => heard.current.onCreate?.((asked as CustomEvent<ScheduleStretch>).detail),
      move: (asked) => { asked.preventDefault(); heard.current.onEventMove?.((asked as CustomEvent<ScheduleChange>).detail) },
      resize: (asked) => { asked.preventDefault(); heard.current.onEventResize?.((asked as CustomEvent<ScheduleChange>).detail) },
    },
  })
  useEffect(() => { if (handle.current) handle.current.events = events }, [events])
  const more = messages?.more ?? ((count: number) => `+${count} more`)
  const moreLabel = messages?.moreLabel ?? ((count: number, day: string) => `${count} more ${count === 1 ? 'event' : 'events'}, ${day}`)
  const slot = messages?.slot ?? 'New event'
  const words = { today: 'Today', previous: 'Previous', next: 'Next', view: 'View', day: 'Day', week: 'Week', month: 'Month', agenda: 'Agenda', ...labels }

  let serial = 0
  const event = (item: ScheduleItem, place?: Record<string, number>, name?: string) => {
    const content = <><span className="schedule-title">{item.title}</span>{item.time && !item.allDay ? <>{' '}<span className="schedule-time">{item.time}</span></> : null}</>
    const shared = { id: name, className: `schedule-event ${item.classes}`.trim(), style: place && style(Object.fromEntries(Object.entries(place).map(([name, number]) => [`--${name}`, number]))), 'aria-label': item.label }
    return item.event.href
      ? <a {...shared} href={item.event.href} key={`${item.id}${item.column}${item.day ? 'day' : ''}`}>{content}</a>
      : <button type="button" {...shared} value={item.id} key={`${item.id}${item.column}${item.day ? 'day' : ''}`}>{content}</button>
  }
  const listed = (items: ScheduleItem[]) => <ol className="schedule-list">{items.map(item => <li key={item.id}>{event(item)}</li>)}</ol>

  let body
  if (layout.value.view === 'month') {
    const chosen = layout.selected
    body = (
      <div className="schedule-month">
        <div className="schedule-weekdays" aria-hidden="true">{layout.weekdays.map(weekday => <span className="schedule-weekday" key={weekday.name}>{weekday.short}</span>)}</div>
        <div className="schedule-weeks" role="grid" aria-label={layout.title}>
          {layout.weeks.map(week => (
            <div className="schedule-week" role="row" style={style({ '--lanes': week.lanes })} key={week.days[0]!.date}>
              {week.days.map((day, index) => {
                // The events that start on a day stand beside its cell, which owns them, so they are read with it.
                const names = day.items.map(() => `${id}e${++serial}`)
                const list = day.hidden ? `${id}e${++serial}` : ''
                return [
                  <div className={day.outside ? 'schedule-date schedule-date-outside' : 'schedule-date'} role="gridcell" style={style({ '--column': index + 1, '--count': day.count })} aria-current={day.today ? 'date' : undefined} aria-selected={day.selected ? true : undefined} aria-owns={[...names, ...(list ? [`${list}more`, list] : [])].join(' ') || undefined} key={day.date}>
                    <button type="button" className="schedule-date-number" value={day.date} tabIndex={day.selected ? 0 : -1} aria-label={day.summary}>{day.text}</button>
                  </div>,
                  ...day.items.map((item, at) => event(item, { column: item.column, span: item.span, lane: item.lane }, names[at])),
                  ...(list ? [
                    <button type="button" id={`${list}more`} className="schedule-more" style={style({ '--column': index + 1 })} popoverTarget={list} aria-label={moreLabel(day.hidden, day.label)} key={`${day.date}more`}>{more(day.hidden)}</button>,
                    <div id={list} popover="" className="popover" key={`${day.date}list`}><p className="schedule-agenda-date">{day.label}</p>{listed(day.all)}</div>,
                  ] : []),
                ]
              })}
            </div>
          ))}
        </div>
        {chosen ? (
          <section className="schedule-selected" aria-label={chosen.label}>
            <h3 className="schedule-agenda-date">{chosen.label}</h3>
            {chosen.items.length ? listed(chosen.items) : <div className="empty"><p className="empty-title">{layout.words.empty}</p></div>}
          </section>
        ) : null}
      </div>
    )
  } else if (layout.value.view === 'agenda') {
    body = layout.agenda.length
      ? <ol className="schedule-agenda">{layout.agenda.map(day => <li className="schedule-agenda-day" aria-current={day.today ? 'date' : undefined} key={day.date}><h3 className="schedule-agenda-date">{day.heading}</h3>{listed(day.items)}</li>)}</ol>
      : <div className="empty"><p className="empty-title">{layout.words.empty}</p></div>
  } else {
    const several = layout.days.length > 1
    // Where a slot rests until the reader moves it: an hour from where work begins.
    const rest = Math.max(layout.from, Math.min(layout.to - 1, layout.work ? layout.work[0] : Math.max(layout.from, 9)))
    const stop = layout.days.find(day => day.selected) ?? layout.days[0]
    body = (
      <div
        className={['schedule', layout.now !== null && 'schedule-now', editable && 'schedule-editable'].filter(Boolean).join(' ')}
        style={style({
          '--schedule-from': layout.from, '--schedule-to': layout.to, '--schedule-days': layout.days.length,
          ...(layout.now === null ? {} : { '--now': Math.round(layout.now * 1000) / 1000 }),
          ...(layout.work ? { '--schedule-work-from': layout.work[0], '--schedule-work-to': layout.work[1] } : {}),
        })}
      >
        {layout.zone ? <span className="schedule-zone" role="note" title={layout.zone.name} aria-label={layout.zone.name}>{layout.zone.label}</span> : null}
        <ol className="schedule-rail" aria-hidden="true">{layout.rail.map((label, index) => <li key={index}>{label}</li>)}</ol>
        {layout.days.map((day, index) => (
          <div className="schedule-day" data-value={day.date} style={style({ '--column': index + 1, ...(day.off ? { '--schedule-work-from': 0, '--schedule-work-to': 0 } : {}) })} aria-current={day.today ? 'date' : undefined} key={day.date}>
            {several
              ? <h3 className="schedule-heading"><span aria-hidden="true">{day.weekday}</span>{' '}<button type="button" className="schedule-date-number" value={day.date} aria-pressed={day.selected} aria-label={day.summary}>{day.text}</button></h3>
              : <h3 className="schedule-heading" aria-label={day.label}>{day.label}</h3>}
            <ol className="schedule-events" aria-label={day.label}>
              {editable ? (
                <li key="slot">
                  <div className="schedule-slot" role="slider" tabIndex={day === stop ? 0 : -1} aria-orientation="vertical" aria-label={`${slot}, ${day.label}`} aria-valuemin={layout.from * 60} aria-valuemax={layout.to * 60} aria-valuenow={rest * 60} style={style({ '--start': rest, '--end': rest + 1 })}>
                    <span className="schedule-title">{slot}</span><span className="schedule-time" />
                  </div>
                </li>
              ) : null}
              {day.items.map(item => <li key={item.id}>{event(item, { start: item.start, end: item.end, lane: item.lane, lanes: item.lanes })}</li>)}
            </ol>
          </div>
        ))}
        {layout.allDay.length ? (
          <div className="schedule-allday" role="group" aria-label={layout.words.allDay}>
            <span className="schedule-allday-label" aria-hidden="true">{layout.words.allDay}</span>
            {[...layout.allDay, ...layout.allDaySelected].map(item => event(item, { column: item.column, span: item.span, lane: item.lane }))}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <section className={className ? `schedule-view ${className}` : 'schedule-view'} aria-labelledby={`${id}title`} ref={ref} {...root}>
      <div className="schedule-view-header">
        <button type="button" className="btn btn-sm schedule-view-today">{words.today}</button>
        <button type="button" className="btn btn-sm btn-square btn-quiet schedule-view-previous" aria-label={words.previous}>{chevron(180)}</button>
        <button type="button" className="btn btn-sm btn-square btn-quiet schedule-view-next" aria-label={words.next}>{chevron()}</button>
        <h2 className="schedule-view-title" id={`${id}title`} aria-live="polite">{layout.title}</h2>
        <div className="segmented segmented-sm schedule-view-switch" role="radiogroup" aria-label={words.view}>
          {(['day', 'week', 'month', 'agenda'] as const).map(name => (
            <label className="segmented-item" key={name}><input type="radio" className="segmented-input" name={`${id}view`} value={name} defaultChecked={first.view === name} />{words[name]}</label>
          ))}
        </div>
      </div>
      <div className={scroll ? 'schedule-view-body schedule-view-scroll' : 'schedule-view-body'}>{body}</div>
      <p className="schedule-status" role="status" />
    </section>
  )
}
