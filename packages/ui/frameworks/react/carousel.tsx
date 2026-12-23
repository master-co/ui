'use client'
import { useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { carousel, type CarouselOptions } from '@master/ui/behaviors/carousel.js'
import { useBehavior } from './use-behavior'

export interface CarouselItem {
  /** What the slide stands for: the carousel's value while it is current. Keep it the same when items move. */
  value: string
  /** The small picture that chooses the slide, in a carousel with `thumbnails`. */
  thumbnail?: string
  /** What the slide shows, in a few words: the end of its thumbnail's name. */
  label?: string
}

export interface CarouselProps<T extends CarouselItem> extends Omit<ComponentProps<'div'>, 'children' | 'defaultValue' | 'ref'> {
  items: T[]
  /** The current slide, as its item's value. The first slide by default. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** What a slide shows. */
  children: (item: T) => ReactNode
  /** The accessible name of the track. */
  label: string
  /** A column that scrolls up and down. */
  vertical?: boolean
  /** Classes of the track, such as `carousel-2` or `carousel-center`. */
  trackClassName?: string
  /** Classes of each slide. */
  slideClassName?: string
  previousLabel?: string
  nextLabel?: string
  /** The accessible name of a dot. `Slide 2 of 5` by default. */
  dotLabel?: (index: number, count: number) => string
  /** A strip of small pictures that choose the slide, in place of the dots: one for each item, from its `thumbnail`. */
  thumbnails?: boolean
  /** Stand the strip of thumbnails beside the slides where the carousel is wide enough. */
  split?: boolean
  /** The accessible name of the strip of thumbnails. `Choose a slide` by default. */
  thumbnailsLabel?: string
  /** The accessible name of a thumbnail. `Show slide 2 of 5: ` and the item's `label` by default. */
  thumbnailLabel?: (index: number, count: number, item: T) => string
  /**
   * A counter over the slides, announced as the slide changes: `3 of 8`, or the words a function returns for
   * the slide's place, counted from 1, among how many.
   */
  status?: boolean | ((place: number, count: number) => string)
}

type Words = (place: number, count: number) => string
interface Told extends Pick<CarouselOptions, 'value'> {
  /** The counter's words, read as they are in the latest render each time the behavior says a count. */
  words: { current: Words }
  thumbnails: boolean
  counted: boolean
}

/**
 * The carousel behavior. It marks the thumbnails and holds the counter's width as it attaches, so it is
 * attached again when either is written or taken away.
 */
const told = (root: HTMLDivElement, options?: Told) => carousel(root, { value: options?.value, status: options && ((place, count) => options.words.current(place, count)) })
const counted: Words = (place, count) => `${place} of ${count}`

const chevron = (turn?: number) => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={turn ? `rotate(${turn} 8 8)` : undefined} /></svg>
)

/**
 * A carousel whose slide in view the application can read and set. React writes the slides from the items
 * and the controls beside them, the dots or a strip of thumbnails, and a counter when it is asked for; the
 * carousel behavior follows the scroll, marks the current dot or thumbnail, says the count and moves the track
 * through the platform when a control is pressed.
 */
export function Carousel<T extends CarouselItem>({ items, value, defaultValue, onValueChange, children, label, vertical, trackClassName, slideClassName, previousLabel = 'Previous slide', nextLabel = 'Next slide', dotLabel = (index, count) => `Slide ${index + 1} of ${count}`, thumbnails, split, thumbnailsLabel = 'Choose a slide', thumbnailLabel = (index, count, item) => `Show slide ${index + 1} of ${count}${item.label ? `: ${item.label}` : ''}`, status, className, ...root }: CarouselProps<T>) {
  const id = useId()
  // The first value is drawn into the first render; after that the behavior marks what is current.
  const [first] = useState(() => value ?? defaultValue ?? items[0]?.value)
  // Drawn into the first render only; after that the behavior marks the buttons, and a render with other items
  // does not draw the first state over the one it gave.
  const [at] = useState(() => items.findIndex(item => item.value === first))
  /** The behavior, which knows the slide the carousel holds: what the counter's words are written for, since words given later are not for the first slide. */
  const held = useRef<{ value?: string | null } | null>(null)
  /** Where that slide stood in the last render. When its item goes, the behavior holds the one that takes its place. */
  const stood = useRef(1)
  const words = useRef(counted)
  words.current = typeof status === 'function' ? status : counted
  // The behavior's value is null only for a carousel with no slides, which never reports a change.
  const ref = useBehavior<HTMLDivElement, Told, string | null>(told, { value: first, words, thumbnails: !!thumbnails, counted: !!status }, { value, defaultValue, onValueChange: (next) => { if (next !== null) onValueChange?.(next) }, attached: (handle) => { held.current = handle } })
  const track = ['carousel', vertical && 'carousel-vertical', trackClassName].filter(Boolean).join(' ')
  const found = items.findIndex(item => item.value === (value ?? held.current?.value ?? first)) + 1
  if (found) stood.current = found
  const place = found || Math.min(stood.current, items.length)
  return (
    <div className={['carousel-view', split && 'carousel-view-split', className].filter(Boolean).join(' ')} ref={ref} {...root}>
      <div className={track} role="region" aria-label={label} tabIndex={0}>
        {items.map(item => (
          <div className={slideClassName ? `carousel-slide ${slideClassName}` : 'carousel-slide'} id={`${id}${item.value}`} data-value={item.value} key={item.value}>{children(item)}</div>
        ))}
      </div>
      <button type="button" className="btn btn-square btn-sm btn-pill carousel-previous" aria-label={previousLabel} disabled={at <= 0}>{chevron(vertical ? -90 : 180)}</button>
      <button type="button" className="btn btn-square btn-sm btn-pill carousel-next" aria-label={nextLabel} disabled={at >= items.length - 1}>{chevron(vertical ? 90 : 0)}</button>
      {/* An output is announced when its words change; the first words are in the first HTML, so none are said as the page loads. */}
      {status && place > 0 && <output className="badge carousel-status">{words.current(place, items.length)}</output>}
      {thumbnails ? (
        <nav className="carousel-thumbnails" aria-label={thumbnailsLabel}>
          {items.map((item, index) => (
            // A link to the slide: the browser follows it before the behavior is attached, and where no script runs.
            <a className="carousel-thumbnail" href={`#${id}${item.value}`} aria-label={thumbnailLabel(index, items.length, item)} aria-current={item.value === first ? 'true' : undefined} key={item.value}>
              {item.thumbnail && <img className="carousel-thumbnail-image" src={item.thumbnail} alt="" />}
            </a>
          ))}
        </nav>
      ) : (
        <div className="carousel-dots">
          {items.map((item, index) => (
            <button type="button" className="carousel-dot" aria-controls={`${id}${item.value}`} aria-label={dotLabel(index, items.length)} aria-current={item.value === first ? 'true' : undefined} key={item.value} />
          ))}
        </div>
      )}
    </div>
  )
}
