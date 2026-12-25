<script setup lang="ts">
import Hold from '../../../frameworks/vue/Hold.vue'

defineOptions({ inheritAttrs: false })
const { again = 'Press again to delete' } = defineProps<{ again?: string }>()
</script>

<template>
  <Hold :again="again" v-bind="$attrs">Hold to delete</Hold>
</template>
