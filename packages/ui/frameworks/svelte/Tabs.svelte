<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  export interface Tab {
    /** What selecting the tab gives `onValueChange`. */
    value: string
    label: string
    /** The panel the tab shows, as text. Leave it out when `panel` writes it. */
    content?: string
    disabled?: boolean
    /** The reader may close it: a close button follows the tab, and Delete closes it while it has focus. */
    closable?: boolean
  }

  export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'children'> {
    tabs: Tab[]
    /** The value of the selected tab. Bind it, or leave it out: the first tab is selected. */
    value?: string
    onValueChange?: (value: string) => void
    /**
     * Called with the value of a tab the reader asked to close. Take it out of `tabs`: the tab after it takes a
     * selection it held, and the focus that was on it.
     */
    onClose?: (value: string) => void
    /** What a closable tab's description says, in the page's language. `Press Delete to close this tab` by default. */
    closeHint?: string
    /** Let Find in Page and fragment links reveal inactive panels where supported. */
    searchable?: boolean
    /** Writes the panel of a tab, when it is more than text. */
    panel?: Snippet<[Tab]>
    /** Classes for each panel, such as its padding. */
    panelClass?: string
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { tabs } from '@master/ui/behaviors/tabs.js'
  import { behavior } from './behavior.svelte.js'

  let { tabs: list, value = $bindable(), onValueChange, onClose, closeHint = 'Press Delete to close this tab', searchable, panel, panelClass, class: className, ...root }: TabsProps = $props()
  const id = $props.id()
  // The first value is drawn into the first render; after that the behavior marks the selected tab. A tab
  // written later, from new tabs, is drawn with the value as it is then, which is not read as state.
  const selected = { value: untrack(() => value ?? list.find(tab => !tab.disabled)?.value) }
  const attach = behavior(tabs, () => ({ searchable }), {
    value: () => value,
    change: (next) => {
      if (next === null) return
      selected.value = next
      value = next
      onValueChange?.(next)
    },
    settled: (held) => { if (held !== null) selected.value = held },
    // The tab is Svelte's to remove: the behavior is told to leave it, and the owner hears which one.
    on: { close: (event) => { event.preventDefault(); onClose?.((event as CustomEvent<{ value: string }>).detail.value) } },
  })
</script>

<!--
  @component
  Tabs that switch panels in place. Name the tablist with `aria-label` or `aria-labelledby`. Svelte writes the
  tabs, so a tab the reader closes is asked for through `onClose` and leaves when it is taken out of `tabs`.
-->
<div class={['tabs', className]} role="tablist" {@attach attach} {...root}>
  {#each list as tab, index (tab.value)}
    <button type="button" class="tabs-item" role="tab" id="{id}tab{index}" data-value={tab.value} aria-selected={tab.value === selected.value} aria-controls="{id}panel{index}" aria-describedby={tab.closable ? `${id}hint` : undefined} tabindex={tab.value === selected.value ? 0 : -1} disabled={tab.disabled}>{tab.label}</button>
    {#if tab.closable}<button type="button" class="tabs-close" tabindex={-1} aria-hidden="true"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12"/><path d="M4 12L12 4"/></svg></button>{/if}
  {/each}
</div>
{#if list.some(tab => tab.closable)}<span id="{id}hint" hidden>{closeHint}</span>{/if}
{#each list as tab, index (tab.value)}
  <div class={panelClass} role="tabpanel" id="{id}panel{index}" aria-labelledby="{id}tab{index}" hidden={tab.value !== selected.value}>
    {#if panel}{@render panel(tab)}{:else}{tab.content}{/if}
  </div>
{/each}
