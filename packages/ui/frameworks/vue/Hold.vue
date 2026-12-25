<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { hold } from '@master/ui/behaviors/hold.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

defineProps<{
  /** What the button says once a press was let go early, when one more press acts: `Press again to delete`. */
  again: string
}>()
const emit = defineEmits<{
  /** Once, when the button has been held long enough or was pressed again. */
  hold: []
}>()
defineSlots<{
  /** What the button says at rest, and how it is worked: `Hold to delete`. An icon before the words goes in with them. */
  default: () => unknown
}>()

/*
 * A button that acts once it has been held down. Vue writes the button, its two labels and the status after it;
 * the hold behavior times the press, turns the label when it is let go early and says when to act, which comes out
 * as `hold`. A click alone never does. The button's class is `btn` unless a class is given; `--hold-duration` in its
 * `style` sets how long it is held. The attributes go to the button, not to the status after it.
 */
const root = useTemplateRef<HTMLButtonElement>('root')
useBehavior(root, hold, undefined, undefined, { hold: () => emit('hold') })
</script>

<template>
  <button v-bind="{ ...$attrs, class: undefined }" type="button" :class="[$attrs.class ?? 'btn', 'hold']" ref="root">
    <span class="hold-label"><slot /></span>
    <span class="hold-label" hidden>{{ again }}</span>
  </button>
  <output class="hold-status"></output>
</template>
