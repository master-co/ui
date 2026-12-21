<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Listbox from '../../../frameworks/svelte/Listbox.svelte'

  let { onAction, ...props }: ComponentProps<typeof Listbox> & { onAction?: () => void } = $props()
</script>

<!-- A list with an action: when no framework fits, the reader can suggest one. -->
<Listbox {...props}>
  {#snippet action(attributes)}
    <!-- The list holds focus, and Enter or Space there clicks the option. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus, a11y_role_has_required_aria_props -->
    <div {...attributes} onclick={onAction}>Suggest a framework</div>
  {/snippet}
</Listbox>
