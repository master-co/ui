<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import type { QrLevel } from '@master/ui/behaviors/qr.js'

  export type { QrLevel }

  export interface QrProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** What the code holds: an address, a setup URI, any text. */
    value: string
    /** What scanning the code does, as the image's name: "QR code to add Atlas to an authenticator app". Never the value. */
    label: string
    /** How much of the code may be lost and still read: L, M, Q or H. M unless set; with a mark, H unless Q is asked for. */
    level?: QrLevel
    /** A mark for the middle of the code, a fifth of the plate across: an icon or a picture with an empty alt. */
    mark?: Snippet
    /** What lies on the plate: a `qr-veil` over a code that expired or is being made. */
    children?: Snippet
  }
</script>

<script lang="ts">
  import { qrLayout } from '@master/ui/behaviors/qr.js'

  let { value, label, level, mark, children, class: className, ...root }: QrProps = $props()
  const layout = $derived(qrLayout(value, { level, mark: !!mark }))
</script>

<!--
  @component
  A QR code. Svelte writes the drawing from `qrLayout()`, the same one the qr behavior writes, so the code
  is in the first HTML and needs no script on the page. A value too long for a code throws a RangeError as
  it renders. Show the same destination as text beside it.
-->
<div class={['qr', className]} {...root}>
  <svg class="qr-code" role="img" aria-label={label} viewBox={layout.viewBox}>
    <path class="qr-modules" d={layout.d} />
  </svg>
  {#if mark}<span class="qr-mark">{@render mark()}</span>{/if}
  {@render children?.()}
</div>
