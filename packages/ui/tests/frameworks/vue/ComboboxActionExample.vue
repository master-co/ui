<script setup lang="ts">
import Combobox from '../../../frameworks/vue/Combobox.vue'

defineOptions({ inheritAttrs: false })
defineProps<{ onAction?: () => void }>()
</script>

<!-- A list with an action: when no region matches, the reader can ask for one. -->
<template>
  <Combobox v-bind="($attrs as any)">
    <template #action="attributes"><div v-bind="attributes" @click="onAction?.()">Request a region</div></template>
  </Combobox>
</template>
