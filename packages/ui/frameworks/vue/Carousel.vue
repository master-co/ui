<script lang="ts">
export interface CarouselItem {
  /** What the slide stands for: the carousel's value while it is current. Keep it the same when items move. */
  value: string
  /** The small picture that chooses the slide, in a carousel with `thumbnails`. */
  thumbnail?: string
  /** What the slide shows, in a few words: the end of its thumbnail's name. */
  label?: string
}
</script>

<script setup lang="ts" generic="T extends CarouselItem">
import { useId, useTemplateRef } from 'vue'
import { carousel, type CarouselOptions } from '@master/ui/behaviors/carousel.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { items, label, vertical, trackClass, slideClass, previousLabel = 'Previous slide', nextLabel = 'Next slide', dotLabel = (index: number, count: number) => `Slide ${index + 1} of ${count}`, thumbnails, split, thumbnailsLabel = 'Choose a slide', thumbnailLabel = (index: number, count: number, item: T) => `Show slide ${index + 1} of ${count}${item.label ? `: ${item.label}` : ''}`, status = false } = defineProps<{
  /** The slides. An item's `value` is what the slide stands for; keep it the same when items move. */
  items: T[]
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
}>()
/** The current slide, as its item's value: `v-model`. */
const model = defineModel<string>()
defineSlots<{
  /** What a slide shows. */
  default: (props: { item: T }) => unknown
}>()

/*
 * A carousel whose slide in view the application can read and set. Vue writes the slides from the items and
 * the controls beside them, the dots or a strip of thumbnails, and a counter when it is asked for; the
 * carousel behavior follows the scroll, marks the current dot or thumbnail, says the count and moves the track
 * through the platform when a control is pressed.
 */
const id = useId()
// The first value is drawn into the first render; after that the behavior marks what is current.
const first = model.value ?? items[0]?.value
const at = items.findIndex(item => item.value === first)
const root = useTemplateRef<HTMLDivElement>('root')
// The behavior marks the thumbnails and holds the counter's width as it attaches: it attaches again when
// either is written or taken away.
const told = (element: HTMLDivElement, options?: CarouselOptions & { thumbnails?: boolean, counted?: boolean }) => carousel(element, { value: options?.value, status: options?.status })
const current = useBehavior(root, told, () => ({ value: first, status: typeof status === 'function' ? status : undefined, thumbnails: !!thumbnails, counted: !!status }), model)
const counted = (place: number, count: number) => `${place} of ${count}`
// The counter's words are written for the slide the carousel holds, since words given later are not for the
// first slide.
const words = () => (typeof status === 'function' ? status : counted)(items.findIndex(item => item.value === (current() ?? first)) + 1, items.length)
</script>

<template>
  <div class="carousel-view" :class="{ 'carousel-view-split': split }" ref="root" v-bind="$attrs">
    <div class="carousel" :class="[{ 'carousel-vertical': vertical }, trackClass]" role="region" :aria-label="label" tabindex="0">
      <div v-for="item in items" :key="item.value" class="carousel-slide" :class="slideClass" :id="`${id}-${item.value}`" :data-value="item.value"><slot :item="item" /></div>
    </div>
    <button type="button" class="btn btn-square btn-sm btn-pill carousel-previous" :aria-label="previousLabel" :disabled="at <= 0">
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" :transform="vertical ? 'rotate(-90 8 8)' : 'rotate(180 8 8)'" /></svg>
    </button>
    <button type="button" class="btn btn-square btn-sm btn-pill carousel-next" :aria-label="nextLabel" :disabled="at >= items.length - 1">
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" :transform="vertical ? 'rotate(90 8 8)' : undefined" /></svg>
    </button>
    <!-- An output is announced when its words change; the first words are in the first HTML, so none are said as the page loads. -->
    <output v-if="status && items.length" class="badge carousel-status">{{ words() }}</output>
    <nav v-if="thumbnails" class="carousel-thumbnails" :aria-label="thumbnailsLabel">
      <!-- A link to the slide: the browser follows it before the behavior is attached, and where no script runs. -->
      <a v-for="(item, index) in items" :key="item.value" class="carousel-thumbnail" :href="`#${id}-${item.value}`" :aria-label="thumbnailLabel(index, items.length, item)" :aria-current="item.value === first ? 'true' : undefined">
        <img v-if="item.thumbnail" class="carousel-thumbnail-image" :src="item.thumbnail" alt="">
      </a>
    </nav>
    <div v-else class="carousel-dots">
      <button v-for="(item, index) in items" :key="item.value" type="button" class="carousel-dot" :aria-controls="`${id}-${item.value}`" :aria-label="dotLabel(index, items.length)" :aria-current="item.value === first ? 'true' : undefined"></button>
    </div>
  </div>
</template>
