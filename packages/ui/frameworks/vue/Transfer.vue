<script lang="ts">
export interface TransferOption {
  /** What the option stands for in the value. */
  value: string
  label: string
  /** An option that stays in the list it is in. */
  disabled?: boolean
}
</script>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { transfer, type TransferMessages } from '@master/ui/behaviors/transfer.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { options, name, max, messages, availableLabel, chosenLabel, addLabel, removeLabel, addAllLabel, removeAllLabel, upLabel, downLabel, filterLabel, filterPlaceholder, emptyAvailable, emptyChosen, unmatched } = defineProps<{
  /** Every option, in the order the available ones are listed in. */
  options: TransferOption[]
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
}>()
/**
 * The values of the chosen options, in their order: `v-model`. A value no option stands for is kept: it is
 * drawn in neither list, a move leaves it in its place, it is submitted and it counts toward `max`.
 */
const model = defineModel<string[]>()

/*
 * Two lists and the buttons that move options across. Name the group with `aria-label` or `aria-labelledby`;
 * every other attribute goes to it. Vue writes both lists from the value; the behavior checks options, asks
 * Vue for the chosen ones after each move and gives focus once they are written.
 */
const id = useId()
// The behavior asks for the values it wants chosen; Vue writes both lists from this list.
const shown = ref<string[]>([...new Set(model.value ?? [])])
const chosen = computed(() => shown.value.flatMap(each => options.find(option => option.value === each) ?? []))
const available = computed(() => options.filter(option => !shown.value.includes(option.value)))
const root = useTemplateRef<HTMLDivElement>('root')
useBehavior(root, transfer, () => ({ max, messages, draw: (values: string[]) => { shown.value = values } }), model)
</script>

<template>
  <div class="transfer" role="group" ref="root" v-bind="$attrs">
    <div class="transfer-pane">
      <div class="transfer-header"><span :id="`${id}-available`">{{ availableLabel }}</span><span class="transfer-count" /></div>
      <div v-if="filterLabel !== undefined" class="input-group input-group-sm transfer-filter">
        <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.182 10.182L14 14" /></svg>
        <input class="input-group-field" type="search" autocomplete="off" :aria-label="filterLabel" :placeholder="filterPlaceholder">
      </div>
      <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" :aria-labelledby="`${id}-available`" tabindex="0">
        <!-- The behavior checks an option and hides it under a filter, so Vue writes neither again. -->
        <div v-for="option in available" :key="option.value" class="listbox-option" role="option" :data-value="option.value" aria-checked="false" :aria-disabled="option.disabled || undefined">{{ option.label }}</div>
        <div v-if="emptyAvailable !== undefined" class="listbox-empty">{{ emptyAvailable }}</div>
        <div v-if="unmatched !== undefined" class="listbox-empty transfer-unmatched">{{ unmatched }}</div>
      </div>
    </div>
    <div class="transfer-actions">
      <button v-if="addAllLabel !== undefined" type="button" class="btn btn-square transfer-move" value="add-all" :aria-label="addAllLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L7.5428 7.8649A0.2 0.2 0 0 1 7.5428 8.1351L4 12" /><path d="M8.6667 4L12.2094 7.8649A0.2 0.2 0 0 1 12.2094 8.1351L8.6667 12" /></svg></button>
      <button type="button" class="btn btn-square transfer-move" value="add" :aria-label="addLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fill-rule="evenodd" /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" /></svg></button>
      <button type="button" class="btn btn-square transfer-move" value="remove" :aria-label="removeLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fill-rule="evenodd" transform="rotate(180 8 8)" /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" transform="rotate(180 8 8)" /></svg></button>
      <button v-if="removeAllLabel !== undefined" type="button" class="btn btn-square transfer-move" value="remove-all" :aria-label="removeAllLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L7.5428 7.8649A0.2 0.2 0 0 1 7.5428 8.1351L4 12" transform="translate(16 0) scale(-1 1)" /><path d="M8.6667 4L12.2094 7.8649A0.2 0.2 0 0 1 12.2094 8.1351L8.6667 12" transform="translate(16 0) scale(-1 1)" /></svg></button>
    </div>
    <div class="transfer-pane">
      <div class="transfer-header">
        <span :id="`${id}-chosen`">{{ chosenLabel }}</span><span class="transfer-count" />
        <template v-if="upLabel !== undefined && downLabel !== undefined">
          <button type="button" class="btn btn-quiet btn-square btn-xs transfer-move" value="up" :aria-label="upLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fill-rule="evenodd" transform="rotate(-90 8 8)" /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" transform="rotate(-90 8 8)" /></svg></button>
          <button type="button" class="btn btn-quiet btn-square btn-xs transfer-move" value="down" :aria-label="downLabel"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fill-rule="evenodd" transform="rotate(90 8 8)" /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" transform="rotate(90 8 8)" /></svg></button>
        </template>
      </div>
      <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" :aria-labelledby="`${id}-chosen`" tabindex="0">
        <div v-for="option in chosen" :key="option.value" class="listbox-option" role="option" :data-value="option.value" aria-checked="false" :aria-disabled="option.disabled || undefined">{{ option.label }}</div>
        <div v-if="emptyChosen !== undefined" class="listbox-empty">{{ emptyChosen }}</div>
      </div>
    </div>
    <template v-if="name !== undefined">
      <input v-for="each in shown" :key="each" type="hidden" :name="name" :value="each">
    </template>
    <p class="transfer-status" role="status" />
  </div>
</template>
