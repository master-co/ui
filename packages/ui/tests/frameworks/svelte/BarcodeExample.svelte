<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Barcode from '../../../frameworks/svelte/Barcode.svelte'

  let { characters, ...props }: Omit<ComponentProps<typeof Barcode>, 'children'> & { characters?: string } = $props()
</script>

{#snippet grouped()}{characters}{/snippet}

<!-- A parcel's code, with its number in groups where the page writes it so. -->
<Barcode {...props} children={characters ? grouped : undefined} />
