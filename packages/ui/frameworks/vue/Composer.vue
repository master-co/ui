<script lang="ts">
export interface ComposerSuggestion {
  /** What accepting it writes in place of the sign and what was typed, with the sign: `@misaki`, `/deploy`. */
  value: string
  /** What the row says. */
  label: string
  /** A line under the label. */
  description?: string
  /** Quiet words at the row's end, such as a handle. */
  hint?: string
  /** A picture before the label, such as a person's. */
  image?: string
  disabled?: boolean
}

export interface ComposerSuggestions {
  /** The sign that opens the list: `@`, `/`, `#`, `:`. */
  trigger: string
  /** Where the sign opens it: where a word starts, or only where a line starts. `word` by default. */
  at?: 'word' | 'line'
  /** The name of the list, for assistive technology. */
  label: string
  options: ComposerSuggestion[]
  /** What the list says when no option matches. Without it, a list with no match is not opened. */
  empty?: string
  /** True while the options are on their way from a server: Enter waits for them. */
  busy?: boolean
}

export interface ComposerAccepted {
  trigger: string
  /** What was typed after the sign. */
  query: string
  /** The value of the accepted option. */
  value: string
  /** Where the sign stands in the field's text, and where the caret was. */
  start: number
  end: number
}
</script>

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { suggest } from '@master/ui/behaviors/suggest.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { suggestions = [], filter = true, announce } = defineProps<{
  /** The lists the field opens for the word at its caret, one for each sign. */
  suggestions?: ComposerSuggestions[]
  /** False when the options of each list are already the matches: answer `suggest` with them. */
  filter?: boolean
  /** What the status says of an open list, in the page's language. `3 suggestions` by default. */
  announce?: (count: number) => string
}>()
/** The text in the field: `v-model`. */
const model = defineModel<string>()
const emit = defineEmits<{
  /** The sign and what was typed after it, each time either changes. */
  suggest: [trigger: string, query: string]
  /**
   * Before an accepted option is written into the field. Prevent the event's default to keep the text as it
   * is and do something else with the option, such as run a command.
   */
  accept: [accepted: ComposerAccepted, event: Event]
}>()
defineSlots<{
  /** The row of tools under the field: buttons, a `composer-end` with the send button. */
  default?: () => unknown
  /** What goes with the message, above the field: chips or thumbnails. */
  attachments?: () => unknown
}>()

/*
 * A composer: a form around a growing field and its tools. Vue writes the lists of suggestions from data; the
 * suggest behavior opens the one whose sign starts the word at the caret, moves its active option and writes
 * the accepted one into the field as typing would, so `v-model` hears it. The class and the style go to the
 * form, and every other attribute to the textarea: name it with `aria-label`.
 */
const id = useId()
const root = useTemplateRef<HTMLFormElement>('root')
useBehavior(root, suggest, () => ({ filter, announce }), undefined, {
  suggest: (event) => {
    const { trigger, query } = (event as CustomEvent<{ trigger: string, query: string }>).detail
    emit('suggest', trigger, query)
  },
  accept: (event) => {
    const { trigger, query, value, start, end } = (event as CustomEvent<ComposerAccepted>).detail
    emit('accept', { trigger, query, value, start, end }, event)
  },
})
</script>

<template>
  <form :class="['composer', $attrs.class]" :style="($attrs.style as never)" ref="root">
    <div v-for="(list, index) in suggestions" :key="list.trigger" :id="`${id}-list-${index}`" popover="manual" class="listbox" role="listbox" :aria-label="list.label" :aria-busy="list.busy || undefined" :data-trigger="list.trigger" :data-trigger-at="list.at === 'line' ? 'line' : undefined">
      <div v-for="option in list.options" :key="option.value" class="listbox-option" role="option" :data-value="option.value" :aria-disabled="option.disabled || undefined">
        <span v-if="option.image !== undefined" class="avatar avatar-xs"><img class="avatar-image" :src="option.image" alt=""></span>
        <span v-if="option.description !== undefined" class="listbox-body"><span>{{ option.label }}</span><span class="listbox-description">{{ option.description }}</span></span>
        <template v-else>{{ option.label }}</template>
        <span v-if="option.hint !== undefined" class="listbox-end">{{ option.hint }}</span>
      </div>
      <div v-if="list.empty !== undefined" class="listbox-empty">{{ list.empty }}</div>
    </div>
    <div v-if="$slots.attachments" class="composer-attachments"><slot name="attachments" /></div>
    <textarea
      class="composer-field"
      :aria-autocomplete="suggestions.length ? 'list' : undefined"
      :aria-haspopup="suggestions.length ? 'listbox' : undefined"
      :aria-controls="suggestions.length ? suggestions.map((_, index) => `${id}-list-${index}`).join(' ') : undefined"
      v-model="model"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
    ></textarea>
    <div class="composer-status" role="status"></div>
    <div v-if="$slots.default" class="composer-toolbar"><slot /></div>
  </form>
</template>
