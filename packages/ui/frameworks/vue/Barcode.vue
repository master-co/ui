<script setup lang="ts">
import { computed } from 'vue'
import { barcodeLayout } from '@master/ui/behaviors/barcode.js'

defineOptions({ inheritAttrs: false })

const { value, label } = defineProps<{
  /** What the code holds: letters, figures and signs of ASCII. */
  value: string
  /** What is scanned, as the image's name: "Barcode of parcel ATL-2048-7719". */
  label: string
}>()
defineSlots<{
  /** The characters under the bars, for a value that reads better in groups. The value itself unless given. */
  default?: () => unknown
}>()

/*
 * A Code 128 barcode. Vue writes the drawing from `barcodeLayout()`, the same one the barcode behavior writes, so
 * the code is in the first HTML and needs no script on the page. A character outside ASCII throws a RangeError as
 * it renders.
 */
const layout = computed(() => barcodeLayout(value))
</script>

<template>
  <div class="barcode" v-bind="$attrs">
    <svg class="barcode-code" role="img" :aria-label="label" :viewBox="layout.viewBox" preserveAspectRatio="none">
      <path :d="layout.d" />
    </svg>
    <span><slot>{{ value }}</slot></span>
  </div>
</template>
