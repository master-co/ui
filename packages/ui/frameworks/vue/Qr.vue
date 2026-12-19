<script setup lang="ts">
import { computed, onBeforeUpdate, shallowRef, useSlots } from 'vue'
import { qrLayout, type QrLevel } from '@master/ui/behaviors/qr.js'

defineOptions({ inheritAttrs: false })

const { value, label, level } = defineProps<{
  /** What the code holds: an address, a setup URI, any text. */
  value: string
  /** What scanning the code does, as the image's name: "QR code to add Atlas to an authenticator app". Never the value. */
  label: string
  /** How much of the code may be lost and still read: L, M, Q or H. M unless set; with a mark, H unless Q is asked for. */
  level?: QrLevel
}>()
defineSlots<{
  /** A mark for the middle of the code, a fifth of the plate across: an icon or a picture with an empty alt. */
  mark?: () => unknown
  /** What lies on the plate: a `qr-veil` over a code that expired or is being made. */
  default?: () => unknown
}>()

/*
 * A QR code. Vue writes the drawing from `qrLayout()`, the same one the qr behavior writes, so the code
 * is in the first HTML and needs no script on the page. A value too long for a code throws a RangeError as
 * it renders. Show the same destination as text beside it.
 */
const slots = useSlots()
// A slot that comes or goes is not a change Vue tells a computed value of, so it is read again before each render.
const marked = shallowRef(!!slots.mark)
onBeforeUpdate(() => { marked.value = !!slots.mark })
const layout = computed(() => qrLayout(value, { level, mark: marked.value }))
</script>

<template>
  <div class="qr" v-bind="$attrs">
    <svg class="qr-code" role="img" :aria-label="label" :viewBox="layout.viewBox">
      <path class="qr-modules" :d="layout.d" />
    </svg>
    <span v-if="marked" class="qr-mark"><slot name="mark" /></span>
    <slot />
  </div>
</template>
