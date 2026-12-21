<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Carousel from '../../../frameworks/svelte/Carousel.svelte'

  type Project = { value: string, name: string, line: string, thumbnail: string, label: string }
  let props: Omit<ComponentProps<typeof Carousel<Project>>, 'children' | 'items' | 'label'> = $props()
  const items: Project[] = [
    { value: 'atlas', name: 'Atlas', line: 'A map of every deployment, live.', thumbnail: '/demo/scenes/interior-desk-window-3x2.webp', label: 'the map' },
    { value: 'borealis', name: 'Borealis', line: 'Edge functions close to the reader.', thumbnail: '/demo/scenes/interior-sunlit-wall-3x2.webp', label: 'the edge' },
    { value: 'cirrus', name: 'Cirrus', line: 'Storage that follows the project.', thumbnail: '/demo/scenes/still-ceramic-linen-3x2.webp', label: 'the storage' },
  ]
</script>

<Carousel label="Featured projects" slideClass="card" {items} {...props}>
  {#snippet children(project)}
    <h3 class="card-title">{project.name}</h3>
    <p class="card-description">{project.line}</p>
  {/snippet}
</Carousel>
