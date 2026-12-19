<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'
  import type { TransferMessages } from '@master/ui/behaviors/transfer.js'

  export interface TransferOption {
    /** What the option stands for in the value. */
    value: string
    label: string
    /** An option that stays in the list it is in. */
    disabled?: boolean
  }

  export interface TransferProps extends Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'children'> {
    /** Every option, in the order the available ones are listed in. */
    options: TransferOption[]
    /**
     * The values of the chosen options, in their order. Bind it, or leave it out. A value no option stands for is
     * kept: it is drawn in neither list, a move leaves it in its place, it is submitted and it counts toward `max`.
     */
    value?: string[]
    onValueChange?: (value: string[]) => void
    /** The name each chosen value is submitted with, in a hidden input of its own. */
    name?: string
    /** How many options may be chosen at most. */
    max?: number
    /** What the counts and the status region say, in the page's language. */
    messages?: TransferMessages
    /** The name of the first list, what is available: its header, and what the list is called. */
    availableLabel: string
    /** The name of the second list, what is chosen. */
    chosenLabel: string
    /** The accessible name of the button that moves the checked options to the chosen list. */
    addLabel: string
    /** The accessible name of the button that moves the checked options back. */
    removeLabel: string
    /** The accessible name of a button that chooses every option shown. Without it there is no such button. */
    addAllLabel?: string
    /** The accessible name of a button that moves every chosen option back. Without it there is no such button. */
    removeAllLabel?: string
    /** The accessible names of the buttons that move the checked chosen options one place. Both, or the chosen list has no order to set. */
    upLabel?: string
    downLabel?: string
    /** The accessible name of a field that filters the available options. Without it there is no filter. */
    filterLabel?: string
    filterPlaceholder?: string
    /** What the available list says once every option is chosen. */
    emptyAvailable?: string
    /** What the chosen list says while nothing is chosen. */
    emptyChosen?: string
    /** What the available list says when the filter matches none of its options. */
    unmatched?: string
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { transfer } from '@master/ui/behaviors/transfer.js'
  import { behavior } from './behavior.svelte.js'

  let { options, value = $bindable(), onValueChange, name, max, messages, availableLabel, chosenLabel, addLabel, removeLabel, addAllLabel, removeAllLabel, upLabel, downLabel, filterLabel, filterPlaceholder, emptyAvailable, emptyChosen, unmatched, class: className, ...root }: TransferProps = $props()
  const id = $props.id()
  // The behavior asks for the values it wants chosen; Svelte writes both lists from this list.
  let shown = $state([...new Set(untrack(() => value) ?? [])])
  const chosen = $derived(shown.flatMap(each => options.find(option => option.value === each) ?? []))
  const available = $derived(options.filter(option => !shown.includes(option.value)))
  const attach = behavior(transfer, () => ({ max, messages, draw: (values: string[]) => { shown = values } }), {
    value: () => value,
    change: (next) => { value = next; onValueChange?.(next) },
  })
</script>

{#snippet arrow(turn?: string)}
  <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fill-rule="evenodd" transform={turn} /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" transform={turn} /></svg>
{/snippet}

{#snippet chevrons(turn?: string)}
  <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L7.5428 7.8649A0.2 0.2 0 0 1 7.5428 8.1351L4 12" transform={turn} /><path d="M8.6667 4L12.2094 7.8649A0.2 0.2 0 0 1 12.2094 8.1351L8.6667 12" transform={turn} /></svg>
{/snippet}

{#snippet row(option: TransferOption)}
  <!-- The behavior checks an option, hides it under a filter and writes `aria-selected` on the one the keys are on. -->
  <!-- svelte-ignore a11y_role_has_required_aria_props -->
  <div class="listbox-option" role="option" data-value={option.value} aria-checked="false" aria-disabled={option.disabled || undefined}>{option.label}</div>
{/snippet}

<!--
  @component
  Two lists and the buttons that move options across. Name the group with `aria-label` or `aria-labelledby`;
  every other attribute of a div goes to it. Svelte writes both lists from the value; the behavior checks
  options, asks Svelte for the chosen ones after each move and gives focus once they are written.
-->
<div class={['transfer', className]} role="group" {@attach attach} {...root}>
  <div class="transfer-pane">
    <div class="transfer-header"><span id="{id}available">{availableLabel}</span><span class="transfer-count"></span></div>
    {#if filterLabel !== undefined}
      <div class="input-group input-group-sm transfer-filter">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.182 10.182L14 14" /></svg>
        <input class="input-group-field" type="search" autocomplete="off" aria-label={filterLabel} placeholder={filterPlaceholder} />
      </div>
    {/if}
    <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby="{id}available" tabindex={0}>
      {#each available as option (option.value)}{@render row(option)}{/each}
      {#if emptyAvailable !== undefined}<div class="listbox-empty">{emptyAvailable}</div>{/if}
      {#if unmatched !== undefined}<div class="listbox-empty transfer-unmatched">{unmatched}</div>{/if}
    </div>
  </div>
  <div class="transfer-actions">
    {#if addAllLabel !== undefined}<button type="button" class="btn btn-square transfer-move" value="add-all" aria-label={addAllLabel}>{@render chevrons()}</button>{/if}
    <button type="button" class="btn btn-square transfer-move" value="add" aria-label={addLabel}>{@render arrow()}</button>
    <button type="button" class="btn btn-square transfer-move" value="remove" aria-label={removeLabel}>{@render arrow('rotate(180 8 8)')}</button>
    {#if removeAllLabel !== undefined}<button type="button" class="btn btn-square transfer-move" value="remove-all" aria-label={removeAllLabel}>{@render chevrons('translate(16 0) scale(-1 1)')}</button>{/if}
  </div>
  <div class="transfer-pane">
    <div class="transfer-header">
      <span id="{id}chosen">{chosenLabel}</span><span class="transfer-count"></span>
      {#if upLabel !== undefined && downLabel !== undefined}
        <button type="button" class="btn btn-quiet btn-square btn-xs transfer-move" value="up" aria-label={upLabel}>{@render arrow('rotate(-90 8 8)')}</button>
        <button type="button" class="btn btn-quiet btn-square btn-xs transfer-move" value="down" aria-label={downLabel}>{@render arrow('rotate(90 8 8)')}</button>
      {/if}
    </div>
    <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby="{id}chosen" tabindex={0}>
      {#each chosen as option (option.value)}{@render row(option)}{/each}
      {#if emptyChosen !== undefined}<div class="listbox-empty">{emptyChosen}</div>{/if}
    </div>
  </div>
  {#if name !== undefined}
    {#each shown as each (each)}<input type="hidden" {name} value={each} />{/each}
  {/if}
  <p class="transfer-status" role="status"></p>
</div>
