<script setup lang="ts">
import PanZoom from '../../../frameworks/vue/PanZoom.vue'

defineOptions({ inheritAttrs: false })
</script>

<template>
  <PanZoom label="The landscape" v-bind="$attrs">
    <img src="/demo/moonstone.svg" alt="A grey landscape" width="1600" height="1000">
  </PanZoom>
</template>
