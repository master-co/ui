<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { panZoom } from '@master/ui/behaviors/pan-zoom.js'
import { toolbar } from '@master/ui/behaviors/toolbar.js'
import { useBehavior } from './use-behavior'

const { min, max, controlsLabel = 'Zoom', outLabel = 'Further away', inLabel = 'Nearer', fitLabel = 'Show it whole', actualLabel = 'Show at its own size, now', describe } = defineProps<{
  /** The furthest, .1 by default, and the nearest, 4. */
  min?: number
  max?: number
  /** The name of the view: what is looked at. */
  label: string
  /** The names of the row of buttons and of the buttons, which show only an icon. */
  controlsLabel?: string
  outLabel?: string
  inLabel?: string
  fitLabel?: string
  /** Read before the level on the button that shows the content at its own size. */
  actualLabel?: string
  /** What the status says of a zoom. A percentage by default. */
  describe?: (zoom: number) => string
  /** Classes for the view, such as a `texture` for the ground under the content. */
  viewClass?: string
  /** Classes for the content, such as its width. */
  contentClass?: string
}>()
/** The zoom, where 1 is the content's own size; null while the content is fitted to the view: `v-model`. It changes once a zoom has come to rest. */
const model = defineModel<number | null>()

/*
 * A view onto something larger than its room, with the buttons that go nearer and further. The default slot is what
 * is looked at. `--pan-zoom` in `style` says how the content stands before the page has its script.
 */
const root = useTemplateRef<HTMLDivElement>('root')
const controls = useTemplateRef<HTMLDivElement>('controls')
useBehavior(root, panZoom, () => ({ min, max, describe }), model)
useBehavior(controls, toolbar)
</script>

<template>
  <div class="pan-zoom" ref="root">
    <div class="pan-zoom-view" :class="viewClass" role="region" tabindex="0" :aria-label="label">
      <div class="pan-zoom-content" :class="contentClass"><slot /></div>
    </div>
    <div class="toolbar pan-zoom-controls" role="toolbar" :aria-label="controlsLabel" focusgroup="toolbar wrap" ref="controls">
      <button type="button" class="btn btn-sm btn-square btn-quiet pan-zoom-out" :aria-label="outLabel">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8L13 8" /></svg>
      </button>
      <button type="button" class="btn btn-sm btn-quiet pan-zoom-actual">
        <span class="sr-only">{{ `${actualLabel} ` }}</span>
        <span class="pan-zoom-level" />
      </button>
      <button type="button" class="btn btn-sm btn-square btn-quiet pan-zoom-in" :aria-label="inLabel">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8L13 8" /><path d="M8 3L8 13" /></svg>
      </button>
      <span class="toolbar-separator" role="separator" aria-orientation="vertical" />
      <button type="button" class="btn btn-sm btn-square btn-quiet pan-zoom-fit" :aria-label="fitLabel">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6667 6L2.6667 3.6667A1 1 0 0 1 3.6667 2.6667L6 2.6667" /><path d="M10 2.6667L12.3333 2.6667A1 1 0 0 1 13.3333 3.6667L13.3333 6" /><path d="M13.3333 10L13.3333 12.3333A1 1 0 0 1 12.3333 13.3333L10 13.3333" /><path d="M6 13.3333L3.6667 13.3333A1 1 0 0 1 2.6667 12.3333L2.6667 10" /></svg>
      </button>
    </div>
    <p class="pan-zoom-status" role="status" />
  </div>
</template>
