<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  export interface CarouselItem {
    /** What the slide stands for: the carousel's value while it is current. Keep it the same when items move. */
    value: string
    /** The small picture that chooses the slide, in a carousel with `thumbnails`. */
    thumbnail?: string
    /** What the slide shows, in a few words: the end of its thumbnail's name. */
    label?: string
  }

  export interface CarouselProps<T extends CarouselItem> extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    items: T[]
    /** The current slide, as its item's value. Bind it, or leave it out and the first slide is current. */
    value?: string
    onValueChange?: (value: string) => void
    /** What a slide shows. */
    children: Snippet<[T]>
    /** The accessible name of the track. */
    label: string
    /** A column that scrolls up and down. */
    vertical?: boolean
    /** Classes of the track, such as `carousel-2` or `carousel-center`. */
    trackClass?: string
    /** Classes of each slide. */
    slideClass?: string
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
</script>

<script lang="ts" generics="T extends CarouselItem">
  import { untrack } from 'svelte'
  import { carousel, type CarouselOptions } from '@master/ui/behaviors/carousel.js'
  import { behavior } from './behavior.svelte.js'

  let { items, value = $bindable(), onValueChange, children, label, vertical, trackClass, slideClass, previousLabel = 'Previous slide', nextLabel = 'Next slide', dotLabel = (index, count) => `Slide ${index + 1} of ${count}`, thumbnails, split, thumbnailsLabel = 'Choose a slide', thumbnailLabel = (index, count, item) => `Show slide ${index + 1} of ${count}${item.label ? `: ${item.label}` : ''}`, status, class: className, ...root }: CarouselProps<T> = $props()
  const id = $props.id()
  // The first value is drawn into the first render; after that the behavior marks what is current.
  const first = untrack(() => value ?? items[0]?.value)
  // Drawn into the first render only; after that the behavior marks the buttons and the dots. The first state is
  // spread from a constant, so the template's own updates never draw it over the state the behavior gave.
  const atStart = { disabled: untrack(() => items.findIndex(item => item.value === first) <= 0) }
  const atEnd = { disabled: untrack(() => items.findIndex(item => item.value === first) >= items.length - 1) }
  // A dot written later, from new items, is drawn with the slide current then, which is not read as state.
  const current = { value: first }
  const counted = (place: number, count: number) => `${place} of ${count}`
  // The counter's words are written for the slide the carousel holds, since words given later are not for the
  // first slide. The behavior writes into the text Svelte rendered, so what Svelte writes next is seen.
  // When its item goes, the behavior holds the one that takes its place.
  let held: { value?: string | null } | null = null
  let stood = 1
  const place = () => {
    const found = items.findIndex(item => item.value === (held?.value ?? current.value)) + 1
    if (found) stood = found
    return found || Math.min(stood, items.length)
  }
  const words = $derived((typeof status === 'function' ? status : counted)(place(), items.length))
  // The behavior marks the thumbnails and holds the counter's width as it attaches: it attaches again when
  // either is written or taken away.
  const told = (root: HTMLDivElement, options?: CarouselOptions & { thumbnails?: boolean, counted?: boolean }) => carousel(root, { value: options?.value, status: options?.status })
  const attach = behavior(told, () => ({ value: first, status: typeof status === 'function' ? status : undefined, thumbnails: !!thumbnails, counted: !!status }), {
    value: () => value,
    // The behavior's value is null only for a carousel with no slides, which never reports a change.
    change: (next) => { if (next === null) return; current.value = next; value = next; onValueChange?.(next) },
    settled: (value) => { if (value !== null) current.value = value },
    attached: (handle) => { held = handle },
  })
</script>

<!--
  @component
  A carousel whose slide in view the application can read and set. Svelte writes the slides from the items
  and the controls beside them, the dots or a strip of thumbnails, and a counter when it is asked for; the
  carousel behavior follows the scroll, marks the current dot or thumbnail, says the count and moves the track
  through the platform when a control is pressed.
-->
<div class={['carousel-view', split && 'carousel-view-split', className]} {@attach attach} {...root}>
  <!-- The track is a scroll container: in the tab order, so the arrow keys scroll it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class={['carousel', vertical && 'carousel-vertical', trackClass]} role="region" aria-label={label} tabindex="0">
    {#each items as item (item.value)}
      <div class={['carousel-slide', slideClass]} id="{id}{item.value}" data-value={item.value}>{@render children(item)}</div>
    {/each}
  </div>
  <button type="button" class="btn btn-square btn-sm btn-pill carousel-previous" aria-label={previousLabel} {...atStart}>
    <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={vertical ? 'rotate(-90 8 8)' : 'rotate(180 8 8)'} /></svg>
  </button>
  <button type="button" class="btn btn-square btn-sm btn-pill carousel-next" aria-label={nextLabel} {...atEnd}>
    <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={vertical ? 'rotate(90 8 8)' : undefined} /></svg>
  </button>
  {#if status && items.length}
    <!-- An output is announced when its words change; the first words are in the first HTML, so none are said as the page loads. -->
    <output class="badge carousel-status">{words}</output>
  {/if}
  {#if thumbnails}
    <nav class="carousel-thumbnails" aria-label={thumbnailsLabel}>
      {#each items as item, index (item.value)}
        <!-- A link to the slide: the browser follows it before the behavior is attached, and where no script runs. -->
        <a class="carousel-thumbnail" href="#{id}{item.value}" aria-label={thumbnailLabel(index, items.length, item)} aria-current={item.value === current.value ? 'true' : undefined}>
          {#if item.thumbnail}<img class="carousel-thumbnail-image" src={item.thumbnail} alt="" />{/if}
        </a>
      {/each}
    </nav>
  {:else}
    <div class="carousel-dots">
      {#each items as item, index (item.value)}
        <button type="button" class="carousel-dot" aria-controls="{id}{item.value}" aria-label={dotLabel(index, items.length)} aria-current={item.value === current.value ? 'true' : undefined}></button>
      {/each}
    </div>
  {/if}
</div>
