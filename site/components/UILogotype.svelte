<script lang="ts">
  import type { SVGAttributes } from 'svelte/elements'
  import light from '../assets/brand/logo/master-ui/master-ui-horizontal-small-on-light.svg?url'
  import dark from '../assets/brand/logo/master-ui/master-ui-horizontal-small-on-dark.svg?url'

  let { class: className, ...props }: SVGAttributes<SVGSVGElement> = $props()
</script>

<!-- The 20px header uses the small cut. Align the M and allow ascenders and descenders outside its box. -->
<svg {...props} class={className} viewBox="0 -122 396.587229 124" role="img" aria-label="Master UI">
  <image x="0" y="-122" href={light} width="396.587229" height="124" class="hidden@apply(--site-dark)" />
  <image x="0" y="-122" href={dark} width="396.587229" height="124" class="hidden@apply(--site-light)" />
</svg>
