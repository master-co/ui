<script lang="ts" module>
  import type { HTMLDialogAttributes } from 'svelte/elements'

  export interface CommandItem {
    label: string
    /** A shortcut or a hint at the end of the row. */
    hint?: string
    /** The caption of the group the command belongs to. Commands of one group are written together. */
    group?: string
    /** Where the command goes. Without it, `onSelect` runs. */
    href?: string
    onSelect?: () => void
    disabled?: boolean
    /**
     * An action of the list and not one of its matches, such as "Search the documentation": typing never
     * filters it out, so it stays under whatever matches and under the line that says nothing does.
     */
    action?: boolean
  }

  export interface CommandProps extends Omit<HTMLDialogAttributes, 'open' | 'children'> {
    items: CommandItem[]
    /** Whether the palette is open. Bind it, or leave it out and the shortcut opens it. */
    open?: boolean
    onOpenChange?: (open: boolean) => void
    /** The key that opens and closes the palette with Command or Control. `'k'` by default, `false` for none. */
    shortcut?: string | false
    /** False when `items` are already the matches; `onSearch` then says what was typed. */
    filter?: boolean
    onSearch?: (text: string) => void
    /** The name of the search field, and the placeholder it shows. */
    searchLabel: string
    placeholder?: string
    /** The name of the list of commands. */
    listLabel: string
    /** What the list says when no command matches. */
    empty?: string
    /**
     * True while the results are on their way from a server: the list says `aria-busy`, shows `loading` where
     * it would say nothing matches, and Enter waits for the answer instead of running a result of an older one.
     */
    busy?: boolean
    /** What the list says while it is busy and has no result to show, such as "Searching…". */
    loading?: string
    /** The name of the button that closes the palette on a touch screen, where there is no Esc. Without it, none is written. */
    closeLabel?: string
  }
</script>

<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { command } from '@master/ui/behaviors/command.js'
  import { behavior } from './behavior.svelte.js'

  let { items, open = $bindable(), onOpenChange, shortcut = 'k', filter = true, onSearch, searchLabel, placeholder, listLabel, empty, busy, loading, closeLabel, class: className, ...dialog }: CommandProps = $props()
  const id = $props.id()
  const attach = behavior(command, () => ({ shortcut, filter }))
  const groups = $derived([...new Set(items.map(item => item.group))])
  /** What the owner knows: the last state it set or was told. */
  let known = false

  const presence: Attachment<HTMLDialogElement> = (root) => {
    const controller = new AbortController()
    /** What had focus as `open` opened it. */
    let before: Element | null = null
    // The shortcut, Esc and a command that ran all open or close the dialog without asking: say so.
    const report = () => {
      if (root.open === known) return
      open = known = root.open
      onOpenChange?.(known)
    }
    for (const type of ['toggle', 'close']) root.addEventListener(type, report, { signal: controller.signal })
    $effect(() => {
      if (open === undefined) return
      known = open
      if (open && !root.open) {
        before = document.activeElement
        root.showModal()
      }
      else if (!open && root.open) root.close()
    })
    return () => {
      controller.abort()
      // Svelte has taken it out of the page by now: a dialog that leaves without closing gives focus back to nothing.
      if (root.open && document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }
</script>

{#snippet option(item: CommandItem)}
  <!-- A command that is disabled goes nowhere and runs nothing, whatever presses it. -->
  <!-- The behavior writes `aria-selected` on the option the keys are on. -->
  <!-- svelte-ignore a11y_role_has_required_aria_props -->
  {#if item.href}
    <a class={item.action ? 'listbox-option listbox-action' : 'listbox-option'} role="option" href={item.disabled ? undefined : item.href} aria-disabled={item.disabled || undefined}>{item.label}{#if item.hint !== undefined}<span class="listbox-end">{item.hint}</span>{/if}</a>
  {:else}
    <!-- Focus stays in the field, and Enter there clicks the option. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
    <div class={item.action ? 'listbox-option listbox-action' : 'listbox-option'} role="option" onclick={item.disabled ? undefined : item.onSelect} aria-disabled={item.disabled || undefined}>{item.label}{#if item.hint !== undefined}<span class="listbox-end">{item.hint}</span>{/if}</div>
  {/if}
{/snippet}

<!--
  @component
  A command palette: a native dialog over a search field and a list. Name the dialog with `aria-label`.
-->
<dialog class={['dialog', 'command', className]} closedby="any" {@attach attach} {@attach presence} {...dialog}>
  <label class="command-search">
    <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.75" cy="8.75" r="5.75" /><path d="M12.8159 12.8159L17.5 17.5" /></svg>
    {#if loading !== undefined}<span class="spinner" aria-hidden="true"></span>{/if}
    <!-- The dialog gives the field focus as it opens. -->
    <!-- svelte-ignore a11y_autofocus -->
    <input class="command-input" type="search" role="combobox" aria-expanded="true" aria-controls="{id}list" aria-autocomplete="list" aria-label={searchLabel} autocomplete="off" {placeholder} autofocus oninput={event => onSearch?.(event.currentTarget.value)} />
  </label>
  {#if closeLabel !== undefined}<button type="button" class="btn btn-quiet btn-sm btn-square dialog-close" aria-label={closeLabel} onclick={event => event.currentTarget.closest('dialog')?.close()}><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>{/if}
  <div class="listbox command-list" id="{id}list" role="listbox" aria-label={listLabel} aria-busy={busy || undefined}>
    {#each groups as group, index (group)}
      {#if group === undefined}
        {#each items.filter(item => item.group === undefined) as item}{@render option(item)}{/each}
      {:else}
        <div class="listbox-group" role="group" aria-labelledby="{id}group{index}">
          <div class="listbox-label" id="{id}group{index}">{group}</div>
          {#each items.filter(item => item.group === group) as item}{@render option(item)}{/each}
        </div>
      {/if}
    {/each}
    {#if loading !== undefined}<div class="listbox-busy">{loading}</div>{/if}
    {#if empty !== undefined}<div class="listbox-empty">{empty}</div>{/if}
  </div>
  <!-- The behavior writes what the list shows in place of commands. -->
  {#if loading !== undefined || empty !== undefined}<p class="command-status" role="status"></p>{/if}
</dialog>
