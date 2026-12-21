<script setup lang="ts">
import Listbox from '../../../frameworks/vue/Listbox.vue'

defineOptions({ inheritAttrs: false })
defineProps<{ onAction?: () => void }>()
</script>

<!-- A list with an action: when no framework fits, the reader can suggest one. -->
<template>
  <Listbox v-bind="($attrs as any)">
    <template #action="attributes"><div v-bind="attributes" @click="onAction?.()">Suggest a framework</div></template>
  </Listbox>
</template>
