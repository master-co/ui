<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Combobox from '../../../frameworks/svelte/Combobox.svelte'

  let { onAction, ...props }: ComponentProps<typeof Combobox> & { onAction?: () => void } = $props()
</script>

<!-- A list with an action: when no region matches, the reader can ask for one. -->
<Combobox {...props}>
  {#snippet action(attributes)}
    <!-- Focus stays in the field, and Enter there clicks the option. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus, a11y_role_has_required_aria_props -->
    <div {...attributes} onclick={onAction}>Request a region</div>
  {/snippet}
</Combobox>
