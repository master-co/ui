<script lang="ts" module>
  import type { HTMLButtonAttributes } from 'svelte/elements'

  export interface CascaderOption {
    /** What choosing the option gives `onValueChange`. An option with children is not a value: it leads to them. */
    value: string
    label: string
    disabled?: boolean
    /**
     * The next level: an option with children opens their column, one without is a choice. An empty list is a
     * level still to come: its column waits until the options are given.
     */
    children?: CascaderOption[]
  }

  export interface CascaderProps extends Omit<HTMLButtonAttributes, 'value' | 'children' | 'type' | 'name' | 'popovertarget' | 'popovertargetaction'> {
    /** The first level; each option holds the level under it. */
    options: CascaderOption[]
    /** The value of the chosen option, null for none. Bind it, or leave it out. */
    value?: string | null
    onValueChange?: (value: string | null) => void
    /** The name a form submits the value under. */
    name?: string
    /** What the field says while nothing is chosen. */
    placeholder: string
    /** What stands between two levels of the path in the field. " / " by default. */
    separator?: string
    /** The accessible name of a button that empties the value. Without it there is no such button. */
    clearLabel?: string
    /** What the row that returns to the level before says ahead of that level's name, for assistive technology. `Back from` by default. */
    backLabel?: string
    /** The accessible name of a column, from the option that opens it, null for the first. The field's name, then each option's label, by default. */
    levelLabel?: (parent: CascaderOption | null) => string
    /** Lets an option with children be chosen itself: what the row for it says, the first of its column. */
    wholeLabel?: (parent: CascaderOption) => string
    /**
     * Called with an option's value each time its level opens. An option with `children: []` is waiting for
     * its level: give it its children in `options`, or take `children` away when there are none.
     */
    onExpand?: (value: string) => void
    /** What a column says while it waits for its options, such as `Loading regions`. */
    loadingLabel?: string
  }

  /** A column: the options that lead to it, from the first level, and the options it holds. */
  interface Level { at: string, trail: CascaderOption[], options: CascaderOption[] }

  /** Every column, the first one first and each option's column after the column the option is in. */
  const levels = (options: CascaderOption[], trail: CascaderOption[] = [], at = ''): Level[] => [
    { at, trail, options },
    ...options.flatMap((option, index) => (option.children ? levels(option.children, [...trail, option], `${at}-${index}`) : [])),
  ]

  /** The values and the names on the way to a value, from the first level: what the first render checks and writes. */
  function pathTo(options: CascaderOption[], value: string | null | undefined, whole: boolean) {
    for (const { trail, options: rows } of value === null || value === undefined ? [] : levels(options)) {
      const parent = trail.at(-1)
      // A row that stands for its parent ends the path at the parent.
      const leaf = whole && parent?.value === value ? parent : rows.find(option => !option.children && option.value === value)
      if (leaf) return { values: [...trail.map(option => option.value), value], names: leaf === parent ? trail.map(option => option.label) : [...trail, leaf].map(option => option.label) }
    }
    return { values: [], names: [] }
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { cascader } from '@master/ui/behaviors/cascader.js'
  import { behavior } from './behavior.svelte.js'

  let { options, value = $bindable(), onValueChange, name, placeholder, separator = ' / ', clearLabel, backLabel = 'Back from', levelLabel, wholeLabel, onExpand, loadingLabel, class: className, 'aria-label': label, 'aria-labelledby': labelledby, ...field }: CascaderProps = $props()
  const id = $props.id()
  const columns = $derived(levels(options))
  // The first value's path is checked, opened and written in the first render; after that the behavior does it.
  const first = untrack(() => ({ value: value ?? null, separator, ...pathTo(options, value, Boolean(wholeLabel)) }))
  /** Whether the first render opens a column: the options that lead to it are the first value's. */
  const opened = (trail: CascaderOption[]) => trail.length < first.values.length && trail.every((option, depth) => option.value === first.values[depth])
  /** Whether the first render checks a row of a column: an option on the way to the first value, or the value. */
  const checked = (trail: CascaderOption[], row: string, last: boolean) => opened(trail) && first.values[trail.length] === row && last === (trail.length === first.values.length - 1)
  const fieldId = $derived(field.id ?? `${id}field`)

  // Options given later are the behavior's to find: it hears them written and takes the path of the value.
  const attach = behavior(cascader, () => ({ separator }), {
    value: () => value,
    change: (next) => { value = next; onValueChange?.(next) },
    on: { expand: (event) => onExpand?.((event as CustomEvent<{ value: string }>).detail.value) },
  })
</script>

{#snippet chevron(turn: string)}
  <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={turn} /></svg>
{/snippet}

<!--
  @component
  A cascader. Name the field with `aria-label` or `aria-labelledby`; every other attribute of a button goes to
  the field, and the class to the root. Svelte writes the columns from the options; the behavior opens them,
  checks the way to the value and writes the path into the field.
-->
<div class={['cascader', className]} {@attach attach}>
  <!-- The field is read as its name and the path: a name given as `aria-label` is pointed at beside the path. -->
  <button type="button" class="btn cascader-field" popovertarget="{id}panel" aria-haspopup="dialog" {...field} id={fieldId} aria-label={label} aria-labelledby="{labelledby ?? fieldId} {id}value">
    <span class="cascader-value" id="{id}value"><span class="cascader-placeholder">{placeholder}</span>{#if first.names.length > 1}<span class="cascader-lead">{first.names.slice(0, -1).join(first.separator)}</span><span class="cascader-separator">{first.separator}</span>{/if}{#if first.names.length > 0}<span class="cascader-leaf">{first.names.at(-1)}</span>{/if}</span>
    {@render chevron('rotate(90 8 8)')}
  </button>
  {#if clearLabel !== undefined}<button type="button" class="btn btn-quiet btn-square btn-xs cascader-clear" aria-label={clearLabel}><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>{/if}
  <input type="hidden" {name} form={field.form} value={first.value ?? ''} />
  <div class="cascader-panel" id="{id}panel" popover="auto" role="dialog" aria-label={labelledby ? undefined : label} aria-labelledby={labelledby}>
    <button type="button" class="cascader-back">{@render chevron('rotate(180 8 8)')}<span class="sr-only">{`${backLabel} `}</span><span class="cascader-title"></span></button>
    {#each columns as { at, trail, options: rows } (trail.map(option => option.value).join('\n'))}
      {@const parent = trail.at(-1) ?? null}
      <!-- A column is named by `levelLabel`, or by the option that opens it; the first one as the field is. -->
      {@const title = levelLabel ? levelLabel(parent) : parent ? parent.label : labelledby ? undefined : label}
      <div class="listbox cascader-column" role="listbox" id="{id}level{at}" aria-label={title} aria-labelledby={title === undefined ? labelledby : undefined} tabindex={0} hidden={parent !== null && !opened(trail)}>
        <!-- The behavior writes `aria-selected` on the option the keys are on. -->
        <!-- svelte-ignore a11y_role_has_required_aria_props -->
        <!-- A level still to come holds no row, not the parent's own: the behavior reads an empty column as one that waits. -->
        {#if parent && wholeLabel && rows.length > 0}<div class="listbox-option" role="option" data-value={parent.value} aria-checked={checked(trail, parent.value, true)}>{wholeLabel(parent)}</div>{/if}
        {#each rows as option, index (option.value)}
          <!-- svelte-ignore a11y_role_has_required_aria_props -->
          <div class="listbox-option" role="option" data-value={option.value} aria-checked={checked(trail, option.value, !option.children)} aria-disabled={option.disabled || undefined} aria-controls={option.children ? `${id}level${at}-${index}` : undefined}>{option.label}{#if option.children}<svg class="icon cascader-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>{/if}</div>
        {/each}
        {#if parent && rows.length === 0 && loadingLabel !== undefined}<div class="cascader-busy"><span class="spinner" aria-hidden="true"></span>{loadingLabel}</div>{/if}
      </div>
    {/each}
  </div>
</div>
