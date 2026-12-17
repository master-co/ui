<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  export interface CopyProps extends Omit<HTMLButtonAttributes, 'value' | 'children'> {
    /** What is copied: an id, a key, a command. It is the button's `value`. Leave it out to copy what `target` names. */
    text?: string
    /** The id of the element whose text, or of the field whose value, is copied when there is no `text`. */
    target?: string
    /** What the status says once the clipboard has taken the value, in the page's language. `Copied` by default. */
    label?: string
    /**
     * What the status says where the clipboard is missing or refuses, in the page's language: by then what `target`
     * names is selected, so the words can name the keys that copy it. Nothing by default.
     */
    refused?: string
    /** How long the status says it, in milliseconds. 2000 by default. */
    duration?: number
    /** Words beside the icon, such as Copy. Without them the button is its icon alone: name it with `aria-label`. */
    children?: Snippet
  }
</script>

<script lang="ts">
  import { copy } from '@master/ui/behaviors/copy.js'
  import { behavior } from './behavior.svelte.js'

  let { text, target, label, refused, duration, children, class: className, ...button }: CopyProps = $props()
  const attach = behavior(copy, () => ({ label, refused, duration }))
</script>

<!--
  @component
  A button that hands a value to the clipboard and says so. Svelte writes the button, its two icons and the
  status after it; the copy behavior does the copying, swaps the icon for a check while the status says "Copied",
  and selects the value where the clipboard refuses, saying `refused` when it is given. The button's classes are
  `btn btn-quiet btn-square` by default.
-->
<button type="button" class={[className ?? 'btn btn-quiet btn-square', 'copy']} value={text} commandfor={target} command={target ? '--copy' : undefined} {@attach attach} {...button}>
  <svg class="icon copy-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 1.5H9A1.4999 1.4999 0 0 1 10.5 3V4.25H9.5V3A0.5002 0.5002 0 0 0 9 2.5H3A0.5002 0.5002 0 0 0 2.5 3V9A0.5002 0.5002 0 0 0 3 9.5H4.25V10.5H3A1.4999 1.4999 0 0 1 1.5 9V3A1.4999 1.4999 0 0 1 3 1.5Z" fill="currentColor" stroke="none" fill-rule="evenodd"/><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1"/></svg>
  <svg class="icon copy-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8L6.3532 11.3532A0.2 0.2 0 0 0 6.6412 11.3479L13 4.5"/></svg>
  {@render children?.()}
</button>
<output class="copy-status"></output>
