<script lang="ts">
export interface CascaderOption {
  /** What choosing the option gives the model. An option with children is not a value: it leads to them. */
  value: string
  label: string
  disabled?: boolean
  /**
   * The next level: an option with children opens their column, one without is a choice. An empty list is a
   * level still to come: its column waits until the options are given.
   */
  children?: CascaderOption[]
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

<script setup lang="ts">
import { computed, useAttrs, useId, useTemplateRef } from 'vue'
import { cascader } from '@master/ui/behaviors/cascader.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { options, name, placeholder, separator = ' / ', clearLabel, backLabel = 'Back from', levelLabel, wholeLabel, loadingLabel } = defineProps<{
  /** The first level; each option holds the level under it. */
  options: CascaderOption[]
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
  /** What a column says while it waits for its options, such as `Loading regions`. */
  loadingLabel?: string
}>()
const emit = defineEmits<{
  /**
   * An option's level opened: its value. An option with `children: []` is waiting for its level: give it its
   * children in `options`, or take `children` away when there are none.
   */
  expand: [value: string]
}>()
/** The value of the chosen option, null for none: `v-model`. */
const model = defineModel<string | null>()

/*
 * A cascader. Name the field with `aria-label` or `aria-labelledby`; every attribute but the class goes to
 * the field. Vue writes the columns from the options; the behavior opens them, checks the way to the value
 * and writes the path into the field.
 */
const id = useId()
const attrs = useAttrs()
const field = () => {
  const { class: _, ...rest } = attrs
  return rest
}
const label = computed(() => attrs['aria-label'] as string | undefined)
const labelledby = computed(() => attrs['aria-labelledby'] as string | undefined)
const fieldId = computed(() => (attrs.id as string | undefined) ?? `${id}-field`)
const columns = computed(() => levels(options))
const parentOf = (trail: CascaderOption[]) => trail.at(-1) ?? null
// A column is named by `levelLabel`, or by the option that opens it; the first one as the field is.
const titleOf = (trail: CascaderOption[]) => {
  const parent = parentOf(trail)
  return levelLabel ? levelLabel(parent) : parent ? parent.label : labelledby.value ? undefined : label.value
}

// The first value's path is checked, opened and written in the first render; after that the behavior does it.
const first = { value: model.value ?? null, separator, ...pathTo(options, model.value, Boolean(wholeLabel)) }
/** Whether the first render opens a column: the options that lead to it are the first value's. */
const opened = (trail: CascaderOption[]) => trail.length < first.values.length && trail.every((option, depth) => option.value === first.values[depth])
/** Whether the first render checks a row of a column: an option on the way to the first value, or the value. */
const checked = (trail: CascaderOption[], row: string, last: boolean) => opened(trail) && first.values[trail.length] === row && last === (trail.length === first.values.length - 1)

const root = useTemplateRef<HTMLDivElement>('root')
// Options given later are the behavior's to find: it hears them written and takes the path of the value.
const current = useBehavior(root, cascader, () => ({ separator }), model, {
  expand: (event) => emit('expand', (event as CustomEvent<{ value: string }>).detail.value),
})
// Vue writes a field's value with every render, so it writes the value the behavior holds, not the first one.
const held = () => {
  const now = current()
  return (now === undefined ? first.value : now) ?? ''
}
</script>

<template>
  <div class="cascader" :class="$attrs.class" ref="root">
    <!-- The field is read as its name and the path: a name given as `aria-label` is pointed at beside the path. -->
    <button type="button" class="btn cascader-field" :popovertarget="`${id}-panel`" aria-haspopup="dialog" v-bind="field()" :id="fieldId" :aria-labelledby="`${labelledby ?? fieldId} ${id}-value`">
      <span class="cascader-value" :id="`${id}-value`"><span class="cascader-placeholder">{{ placeholder }}</span><span v-if="first.names.length > 1" class="cascader-lead">{{ first.names.slice(0, -1).join(first.separator) }}</span><span v-if="first.names.length > 1" class="cascader-separator">{{ first.separator }}</span><span v-if="first.names.length > 0" class="cascader-leaf">{{ first.names.at(-1) }}</span></span>
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(90 8 8)" /></svg>
    </button>
    <button v-if="clearLabel !== undefined" type="button" class="btn btn-quiet btn-square btn-xs cascader-clear" :aria-label="clearLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>
    <input type="hidden" :name="name" :form="$attrs.form as string | undefined" :value="held()">
    <div class="cascader-panel" :id="`${id}-panel`" popover="auto" role="dialog" :aria-label="labelledby ? undefined : label" :aria-labelledby="labelledby">
      <button type="button" class="cascader-back"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(180 8 8)" /></svg><span class="sr-only">{{ `${backLabel} ` }}</span><span class="cascader-title" /></button>
      <div v-for="{ at, trail, options: rows } in columns" :key="trail.map(option => option.value).join('\n')" class="listbox cascader-column" role="listbox" :id="`${id}-level${at}`" :aria-label="titleOf(trail)" :aria-labelledby="titleOf(trail) === undefined ? labelledby : undefined" tabindex="0" :hidden="trail.length > 0 && !opened(trail)">
        <!-- A level still to come holds no row, not the parent's own: the behavior reads an empty column as one that waits. -->
        <div v-if="wholeLabel && trail.length > 0 && rows.length > 0" class="listbox-option" role="option" :data-value="trail.at(-1)!.value" :aria-checked="checked(trail, trail.at(-1)!.value, true)">{{ wholeLabel(trail.at(-1)!) }}</div>
        <div v-for="(option, index) in rows" :key="option.value" class="listbox-option" role="option" :data-value="option.value" :aria-checked="checked(trail, option.value, !option.children)" :aria-disabled="option.disabled || undefined" :aria-controls="option.children ? `${id}-level${at}-${index}` : undefined">{{ option.label }}<svg v-if="option.children" class="icon cascader-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg></div>
        <div v-if="trail.length > 0 && rows.length === 0 && loadingLabel !== undefined" class="cascader-busy"><span class="spinner" aria-hidden="true" />{{ loadingLabel }}</div>
      </div>
    </div>
  </div>
</template>
