<script lang="ts">
export interface ComboboxOption {
  /** What choosing the option gives the model. */
  value: string
  /** What the option says, and what the field holds once it is chosen. */
  label: string
  description?: string
  /** The caption of the group the option belongs to. Options of one group are written together, under it. */
  group?: string
  disabled?: boolean
}
</script>

<script setup lang="ts">
import { computed, h, onMounted, ref, useAttrs, useId, useTemplateRef, watch, type FunctionalComponent } from 'vue'
import { combobox } from '@master/ui/behaviors/combobox.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { options, filter = true, multiple, removeLabel = (label: string) => `Remove ${label}` } = defineProps<{
  options: ComboboxOption[]
  /** False when `options` are already the matches: search for the query and give the matches as `options`. */
  filter?: boolean
  /** Several values, each a chip in the field; the model is then the list of them. */
  multiple?: boolean
  /** With `multiple`: the name each value is submitted with, in a hidden input of its chip. */
  name?: string
  /** With `multiple`: the accessible name of a chip's remove button. `Remove <label>` by default. */
  removeLabel?: (label: string) => string
  /** The name of the list, for assistive technology. */
  listLabel: string
  /** The name of the button that opens the list. */
  toggleLabel: string
  /** What the list says when no option matches: words. What can be done about it goes in the `action` slot. */
  empty?: string
  /**
   * True while the options are on their way from a server: the list says `aria-busy`, shows `loading` where
   * it would say it is empty, and Enter waits for the answer instead of choosing an option of an older one.
   */
  busy?: boolean
  /** What the list says while it is busy and has no option to show, such as "Searching people…". */
  loading?: string
}>()
/**
 * The value of the chosen option; null while the field holds text no option was chosen for. With
 * `multiple`, the chosen values in the order they were chosen: `v-model`.
 */
const model = defineModel<string | string[] | null>()
/**
 * The text in the field, what the reader is looking for: `v-model:query`. It is not the value; with one value
 * it holds the chosen option's label once one is chosen.
 */
const query = defineModel<string>('query')

/*
 * A combobox. Name the field with `aria-label`, or give it an `id` a label points at; every attribute but
 * the class goes to the field, so `@input` hears what is typed. With `multiple`, the chosen values are chips in
 * the field, which Vue writes from the list the behavior asks for.
 *
 * The `action` slot holds an action of the list, written after `empty`: "Create “atlas-edge”", "Retry". It
 * is an option the keys land on, so bind the attributes the slot is given on a `div` and listen for its click;
 * Enter in the field clicks it. It is never filtered out or chosen: render nothing when it does not apply.
 */
defineSlots<{
  action?: (attributes: { class: 'listbox-option listbox-action', role: 'option' }) => unknown
}>()
const id = useId()
const attrs = useAttrs()
const field = () => {
  const { class: _, ...rest } = attrs
  return rest
}
const first = model.value
const firsts = [first ?? []].flat() as string[]
const several = multiple
// The first label is the field's default value, an attribute: what is typed after is not Vue's to write.
const firstLabel = (several ? undefined : options.find(option => option.value === first)?.label) ?? query.value
// With several values the behavior asks for the chips it wants; Vue writes them from this list.
const chips = ref<string[]>(several ? firsts : [])
/** The names seen so far: a chip keeps its own while the options answer another query. */
const labels = new Map<string, string>()
const labelOf = (each: string) => {
  const label = options.find(option => option.value === each)?.label
  if (label !== undefined) labels.set(each, label)
  return label ?? labels.get(each) ?? each
}
const checked = (option: ComboboxOption) => (several ? firsts.includes(option.value) : option.value === first)
const root = useTemplateRef<HTMLDivElement>('root')
/** The last query the owner gave or was told. */
// The first render drew the field, the chosen option's name before the query: the first query is known.
let known: string | undefined = !several && options.some(option => option.value === first) ? query.value : undefined
const behavior = useBehavior(root, combobox, () => (multiple ? { filter, removeLabel, draw: (values: string[]) => { chips.value = values } } : { filter }), model, {
  input: () => {
    const next = handle()?.query
    if (next === undefined || next === known) return
    query.value = known = next
  },
})
const handle = () => behavior.handle() as ReturnType<typeof combobox> | undefined
/** Query in: a query the owner gives is written into the field, and filters the options as typing does. */
const write = () => {
  const given = query.value
  const current = handle()
  if (given === undefined || !current || given === known) return
  current.query = known = given
}
onMounted(write)
watch(query, write, { flush: 'post' })

const groups = computed(() => [...new Set(options.map(option => option.group))])
const Row: FunctionalComponent<{ option: ComboboxOption }> = ({ option }) => h('div', {
  'class': 'listbox-option',
  'role': 'option',
  'data-value': option.value,
  'aria-checked': checked(option),
  'aria-disabled': option.disabled || undefined,
}, option.description
  ? h('span', { class: 'listbox-body' }, [h('span', option.label), h('span', { class: 'listbox-description' }, option.description)])
  : option.label)
Row.props = ['option']
</script>

<template>
  <div class="combobox" :class="$attrs.class" ref="root">
    <div :class="several ? 'input-group input-group-wrap' : 'input-group'">
      <span v-for="each in chips" :key="each" class="chip" :data-value="each">
        {{ labelOf(each) }}
        <input v-if="name" type="hidden" :name="name" :form="$attrs.form as string | undefined" :value="each">
        <button type="button" class="chip-remove" tabindex="-1" :aria-label="removeLabel(labelOf(each))"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>
      </span>
      <input class="input-group-field" role="combobox" aria-expanded="false" :aria-controls="`${id}-list`" aria-autocomplete="list" autocomplete="off" :value.attr="firstLabel" v-bind="field()">
      <button type="button" class="combobox-toggle" tabindex="-1" :aria-label="toggleLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(90 8 8)" /></svg><span v-if="loading !== undefined" class="spinner" aria-hidden="true" /></button>
    </div>
    <div :id="`${id}-list`" popover="manual" class="listbox" role="listbox" :aria-label="listLabel" :aria-multiselectable="several || undefined" :aria-busy="busy || undefined">
      <template v-for="(group, index) in groups" :key="group ?? ''">
        <template v-if="group === undefined">
          <template v-for="option in options" :key="option.value"><Row v-if="option.group === undefined" :option="option" /></template>
        </template>
        <div v-else class="listbox-group" role="group" :aria-labelledby="`${id}-group-${index}`">
          <div class="listbox-label" :id="`${id}-group-${index}`">{{ group }}</div>
          <template v-for="option in options" :key="option.value"><Row v-if="option.group === group" :option="option" /></template>
        </div>
      </template>
      <div v-if="loading !== undefined" class="listbox-busy">{{ loading }}</div>
      <div v-if="empty !== undefined" class="listbox-empty">{{ empty }}</div>
      <slot name="action" v-bind="{ class: 'listbox-option listbox-action' as const, role: 'option' as const }" />
    </div>
    <!-- The behavior writes what the list shows in place of options. -->
    <p v-if="loading !== undefined || empty !== undefined" class="combobox-status" role="status" />
  </div>
</template>
