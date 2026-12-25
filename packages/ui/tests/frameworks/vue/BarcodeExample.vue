<script setup lang="ts">
import Barcode from '../../../frameworks/vue/Barcode.vue'

defineOptions({ inheritAttrs: false })

// The scenarios hand every value over as a model. A code's value only goes in, so here it is a plain prop.
const { modelValue, label, characters } = defineProps<{ modelValue: string, label: string, characters?: string }>()
</script>

<template>
  <!-- A parcel's code, with its number in groups where the page writes it so. -->
  <Barcode :value="modelValue" :label="label" v-bind="$attrs">
    <template v-if="characters" #default>{{ characters }}</template>
  </Barcode>
</template>
