<script lang="ts">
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
</script>

<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, onMounted, useId, useTemplateRef, watch, type FunctionalComponent } from 'vue'
import { command } from '@master/ui/behaviors/command.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { items, shortcut = 'k', filter = true } = defineProps<{
  items: CommandItem[]
  /** The key that opens and closes the palette with Command or Control. `'k'` by default, `false` for none. */
  shortcut?: string | false
  /** False when `items` are already the matches; `search` then says what was typed. */
  filter?: boolean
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
}>()
/** Whether the palette is open: `v-model:open`. */
const open = defineModel<boolean>('open')
const emit = defineEmits<{
  /** What was typed in the search field. */
  search: [text: string]
}>()

/* A command palette: a native dialog over a search field and a list. Name the dialog with `aria-label`. */
const id = useId()
const root = useTemplateRef<HTMLDialogElement>('root')
useBehavior(root, command, () => ({ shortcut, filter }))

/** What the owner knows: the last state it set or was told. */
let known = false
const sync = () => {
  const dialog = root.value
  if (!dialog || open.value === undefined) return
  known = open.value
  if (open.value && !dialog.open) dialog.showModal()
  else if (!open.value && dialog.open) dialog.close()
}
// The shortcut, Esc and a command that ran all open or close the dialog without asking: say so.
const report = () => {
  const dialog = root.value
  if (!dialog) return
  if (dialog.open !== known) open.value = known = dialog.open
  void nextTick(sync)
}
onMounted(sync)
// Taken out of the page while it is open, it closes first: a dialog that only leaves gives focus back to nothing.
onBeforeUnmount(() => {
  if (!root.value?.open) return
  known = false
  root.value.close()
})
watch(open, sync, { flush: 'post' })

const groups = computed(() => [...new Set(items.map(item => item.group))])
const Row: FunctionalComponent<{ item: CommandItem }> = ({ item }) => {
  const content = [item.label, item.hint !== undefined ? h('span', { class: 'listbox-end' }, item.hint) : undefined]
  // A command that is disabled goes nowhere and runs nothing, whatever presses it.
  return item.href
    ? h('a', { 'class': item.action ? 'listbox-option listbox-action' : 'listbox-option', 'role': 'option', 'href': item.disabled ? undefined : item.href, 'aria-disabled': item.disabled || undefined }, content)
    : h('div', { 'class': item.action ? 'listbox-option listbox-action' : 'listbox-option', 'role': 'option', 'onClick': () => { if (!item.disabled) item.onSelect?.() }, 'aria-disabled': item.disabled || undefined }, content)
}
Row.props = ['item']
</script>

<template>
  <dialog class="dialog command" closedby="any" ref="root" v-bind="$attrs" @toggle="report" @close="report">
    <label class="command-search">
      <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.75" cy="8.75" r="5.75" /><path d="M12.8159 12.8159L17.5 17.5" /></svg>
      <span v-if="loading !== undefined" class="spinner" aria-hidden="true" />
      <input class="command-input" type="search" role="combobox" aria-expanded="true" :aria-controls="`${id}-list`" aria-autocomplete="list" :aria-label="searchLabel" autocomplete="off" :placeholder="placeholder" autofocus @input="emit('search', ($event.target as HTMLInputElement).value)">
    </label>
    <button v-if="closeLabel !== undefined" type="button" class="btn btn-quiet btn-sm btn-square dialog-close" :aria-label="closeLabel" @click="root?.close()"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>
    <div class="listbox command-list" :id="`${id}-list`" role="listbox" :aria-label="listLabel" :aria-busy="busy || undefined">
      <template v-for="(group, index) in groups" :key="group ?? ''">
        <template v-if="group === undefined">
          <template v-for="(item, at) in items" :key="at"><Row v-if="item.group === undefined" :item="item" /></template>
        </template>
        <div v-else class="listbox-group" role="group" :aria-labelledby="`${id}-group-${index}`">
          <div class="listbox-label" :id="`${id}-group-${index}`">{{ group }}</div>
          <template v-for="(item, at) in items" :key="at"><Row v-if="item.group === group" :item="item" /></template>
        </div>
      </template>
      <div v-if="loading !== undefined" class="listbox-busy">{{ loading }}</div>
      <div v-if="empty !== undefined" class="listbox-empty">{{ empty }}</div>
    </div>
    <!-- The behavior writes what the list shows in place of commands. -->
    <p v-if="loading !== undefined || empty !== undefined" class="command-status" role="status" />
  </dialog>
</template>
