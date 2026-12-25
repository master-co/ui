<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Hold from '../../../frameworks/svelte/Hold.svelte'

  let props: Omit<ComponentProps<typeof Hold>, 'children'> = $props()
</script>

<Hold {...props}>Hold to delete</Hold>
