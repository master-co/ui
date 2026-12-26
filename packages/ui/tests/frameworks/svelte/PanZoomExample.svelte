<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import PanZoom from '../../../frameworks/svelte/PanZoom.svelte'

  let props: Partial<ComponentProps<typeof PanZoom>> = $props()
</script>

<PanZoom label="The landscape" {...props}>
  <img src="/demo/moonstone.svg" alt="A grey landscape" width="1600" height="1000" />
</PanZoom>
