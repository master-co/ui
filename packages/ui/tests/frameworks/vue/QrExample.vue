<script setup lang="ts">
import Qr from '../../../frameworks/vue/Qr.vue'

defineOptions({ inheritAttrs: false })

// The scenarios hand every value over as a model. A code's value only goes in, so here it is a plain prop.
const { modelValue, label, marked, expired } = defineProps<{ modelValue: string, label: string, marked?: boolean, expired?: boolean }>()
</script>

<template>
  <!-- A ticket's code: its mark in the middle, and the veil it wears once it has expired. -->
  <Qr :value="modelValue" :label="label" v-bind="$attrs">
    <template v-if="marked" #mark>
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5H20Q21.5 5 21.5 6.5V9A3 3 0 0 0 21.5 15V17.5Q21.5 19 20 19H4Q2.5 19 2.5 17.5V15A3 3 0 0 0 2.5 9V6.5Q2.5 5 4 5Z" /><path d="M15 7.5L15 16.5" stroke-linecap="butt" stroke-dasharray="1.5 2.25" /></svg>
    </template>
    <div v-if="expired" class="qr-veil">
      <span>This code expired</span>
      <button type="button" class="btn btn-sm">New code</button>
    </div>
  </Qr>
</template>
