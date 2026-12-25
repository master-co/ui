<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  export interface BarcodeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** What the code holds: letters, figures and signs of ASCII. */
    value: string
    /** What is scanned, as the image's name: "Barcode of parcel ATL-2048-7719". */
    label: string
    /** The characters under the bars, for a value that reads better in groups. The value itself unless given. */
    children?: Snippet
  }
</script>

<script lang="ts">
  import { barcodeLayout } from '@master/ui/behaviors/barcode.js'

  let { value, label, children, class: className, ...root }: BarcodeProps = $props()
  const layout = $derived(barcodeLayout(value))
</script>

<!--
  @component
  A Code 128 barcode. Svelte writes the drawing from `barcodeLayout()`, the same one the barcode behavior writes,
  so the code is in the first HTML and needs no script on the page. A character outside ASCII throws a RangeError
  as it renders.
-->
<div class={['barcode', className]} {...root}>
  <svg class="barcode-code" role="img" aria-label={label} viewBox={layout.viewBox} preserveAspectRatio="none">
    <path d={layout.d} />
  </svg>
  <span>{#if children}{@render children()}{:else}{value}{/if}</span>
</div>
