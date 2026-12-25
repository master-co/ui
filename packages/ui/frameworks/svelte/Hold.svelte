<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  export interface HoldProps extends Omit<HTMLButtonAttributes, 'children' | 'onclick' | 'type'> {
    /** What the button says at rest, and how it is worked: `Hold to delete`. An icon before the words goes in with them. */
    children: Snippet
    /** What it says once a press was let go early, when one more press acts: `Press again to delete`. */
    again: string
    /** Called once, when the button has been held long enough or was pressed again. */
    onHold?: () => void
  }
</script>

<script lang="ts">
  import { hold } from '@master/ui/behaviors/hold.js'
  import { behavior } from './behavior.svelte.js'

  let { children, again, onHold, class: className, ...button }: HoldProps = $props()
  const attach = behavior(hold, undefined, { on: { hold: () => onHold?.() } })
</script>

<!--
  @component
  A button that acts once it has been held down. Svelte writes the button, its two labels and the status after it;
  the hold behavior times the press, turns the label when it is let go early and says when to act. A click alone
  never does, so there is no `onclick`. The button's class is `btn` by default; `--hold-duration` in its `style` sets
  how long it is held.
-->
<button {...button} type="button" class={[className ?? 'btn', 'hold']} {@attach attach}>
  <span class="hold-label">{@render children()}</span>
  <span class="hold-label" hidden>{again}</span>
</button>
<output class="hold-status"></output>
