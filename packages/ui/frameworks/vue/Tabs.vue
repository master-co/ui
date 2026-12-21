<script lang="ts">
export interface Tab {
  /** What selecting the tab gives the model. */
  value: string
  label: string
  /** The panel the tab shows, as text. The `panel` slot writes richer panels. */
  content?: string
  disabled?: boolean
  /** The reader may close it: a close button follows the tab, and Delete closes it while it has focus. */
  closable?: boolean
}
</script>

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { tabs as tablist } from '@master/ui/behaviors/tabs.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  tabs: Tab[]
  /** Let Find in Page and fragment links reveal inactive panels where supported. */
  searchable?: boolean
  /** Classes for each panel, such as its padding. */
  panelClass?: string
  /** What a closable tab's description says, in the page's language. `Press Delete to close this tab` by default. */
  closeHint?: string
}>()
const emit = defineEmits<{
  /**
   * The reader asked to close a tab: its value. Take it out of `tabs`: the tab after it takes a selection it
   * held, and the focus that was on it.
   */
  close: [value: string]
}>()
/** The value of the selected tab: `v-model`. The first tab by default. */
const model = defineModel<string>()
defineSlots<{
  /** What a tab's panel holds, in place of its `content`. */
  panel?: (scope: { tab: Tab }) => unknown
}>()

/*
 * Tabs that switch panels in place. Name the tablist with `aria-label` or `aria-labelledby`. Vue writes the
 * tabs, so a tab the reader closes is asked for through `close` and leaves when it is taken out of `tabs`.
 */
const id = useId()
const first = model.value ?? props.tabs.find(tab => !tab.disabled)?.value
const root = useTemplateRef<HTMLDivElement>('root')
useBehavior(root, tablist, () => ({ searchable: props.searchable }), model, {
  // The tab is Vue's to remove: the behavior is told to leave it, and the owner hears which one.
  close: (event) => { event.preventDefault(); emit('close', (event as CustomEvent<{ value: string }>).detail.value) },
})
</script>

<template>
  <div class="tabs" role="tablist" ref="root" v-bind="$attrs">
    <template v-for="(tab, index) in tabs" :key="tab.value">
      <button type="button" class="tabs-item" role="tab" :id="`${id}-tab-${index}`" :data-value="tab.value" :aria-selected="tab.value === first" :aria-controls="`${id}-panel-${index}`" :aria-describedby="tab.closable ? `${id}-hint` : undefined" :tabindex="tab.value === first ? 0 : -1" :disabled="tab.disabled">{{ tab.label }}</button>
      <button v-if="tab.closable" type="button" class="tabs-close" tabindex="-1" aria-hidden="true"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4L12 12"/><path d="M4 12L12 4"/></svg></button>
    </template>
  </div>
  <span v-if="tabs.some(tab => tab.closable)" :id="`${id}-hint`" hidden>{{ closeHint ?? 'Press Delete to close this tab' }}</span>
  <div v-for="(tab, index) in tabs" :key="tab.value" v-bind="panelClass ? { class: panelClass } : {}" role="tabpanel" :id="`${id}-panel-${index}`" :aria-labelledby="`${id}-tab-${index}`" :hidden="tab.value !== first"><slot name="panel" :tab="tab">{{ tab.content }}</slot></div>
</template>
