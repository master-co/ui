<script setup lang="ts">
import Carousel from '../../../frameworks/vue/Carousel.vue'

defineOptions({ inheritAttrs: false })

const items = [
  { value: 'atlas', name: 'Atlas', line: 'A map of every deployment, live.', thumbnail: '/demo/scenes/interior-desk-window-3x2.webp', label: 'the map' },
  { value: 'borealis', name: 'Borealis', line: 'Edge functions close to the reader.', thumbnail: '/demo/scenes/interior-sunlit-wall-3x2.webp', label: 'the edge' },
  { value: 'cirrus', name: 'Cirrus', line: 'Storage that follows the project.', thumbnail: '/demo/scenes/still-ceramic-linen-3x2.webp', label: 'the storage' },
]
</script>

<template>
  <Carousel label="Featured projects" slide-class="card" :items="items" v-bind="$attrs">
    <template #default="{ item }">
      <h3 class="card-title">{{ item.name }}</h3>
      <p class="card-description">{{ item.line }}</p>
    </template>
  </Carousel>
</template>
