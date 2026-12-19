<script lang="ts">
export interface EmojiEntry {
  /** The character, or the sequence of characters, that is the emoji. */
  emoji: string
  /** Its name in words, in the page's language: what a screen reader says and a search finds. */
  name: string
  /** Other words a search finds it by. */
  keywords?: string | string[]
}

export interface EmojiGroup {
  /** The caption over the group. */
  name: string
  emoji: EmojiEntry[]
}

export interface EmojiTone {
  /** The modifier character of the tone, U+1F3FB to U+1F3FF; nothing for no tone. */
  value: string
  /** What the option says, such as "✋🏽 Medium". */
  label: string
}

export interface EmojiChoice {
  /** The character as it is shown, in the tone that is chosen. */
  emoji: string
  name: string
}
</script>

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { emoji, emojiTone } from '@master/ui/behaviors/emoji.js'
import { useBehavior } from './use-behavior'

const { groups, announce } = defineProps<{
  /** The emoji the picker offers. The library ships none. */
  groups: EmojiGroup[]
  /** The name of the grid, for assistive technology. */
  label: string
  /** The name of the search field, which is written when this is given, and the placeholder it shows. */
  searchLabel?: string
  placeholder?: string
  /** What the grid says when a search leaves no emoji. */
  empty?: string
  /** The skin tones to choose from, the first of them no tone. With them the picker has a footer. */
  tones?: EmojiTone[]
  /** The caption of the tones. */
  toneLabel?: string
  /** What the status says of a search that left emoji, in the page's language. `12 emoji` by default. */
  announce?: (count: number) => string
}>()
/** The chosen tone: `v-model:tone`. Leave it out and the picker keeps its own. */
const tone = defineModel<string>('tone', { default: '' })
const emit = defineEmits<{
  /**
   * The emoji the reader chose. A popover the picker is, or stands in, closes after it, unless the event's
   * default is prevented.
   */
  select: [choice: EmojiChoice, event: Event]
}>()

/*
 * An emoji picker. Vue writes the search, the groups and the tones from data, each emoji in the chosen tone;
 * the emoji behavior walks the grid with the arrow keys, filters it and says which emoji was chosen. Give it
 * the `popover` attribute, an `id` and `class="popover"` to open it from a button with `popovertarget`.
 */
const id = useId()
const root = useTemplateRef<HTMLDivElement>('root')
useBehavior(root, emoji, () => ({ announce }), undefined, {
  select: (event) => { if (event.target === event.currentTarget) emit('select', (event as CustomEvent<EmojiChoice>).detail, event) },
})
</script>

<template>
  <div class="emoji" ref="root">
    <label v-if="searchLabel !== undefined" class="input-group input-group-sm emoji-search">
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.182 10.182L14 14"/></svg>
      <input class="input-group-field" type="search" :aria-label="searchLabel" :placeholder="placeholder ?? searchLabel" autocomplete="off" spellcheck="false" autofocus>
    </label>
    <div class="emoji-grid" :aria-label="label">
      <div v-for="(group, index) in groups" :key="group.name" class="emoji-group" role="group" :aria-labelledby="`${id}-group-${index}`">
        <div class="emoji-label" :id="`${id}-group-${index}`">{{ group.name }}</div>
        <button v-for="entry in group.emoji" :key="entry.emoji" type="button" class="emoji-option" :aria-label="entry.name" :data-keywords="[entry.keywords ?? []].flat().join(' ') || undefined">{{ emojiTone(entry.emoji, tone) }}</button>
      </div>
      <p v-if="empty !== undefined" class="emoji-empty">{{ empty }}</p>
    </div>
    <div v-if="tones !== undefined" class="emoji-footer">
      <label :for="`${id}-tone`">{{ toneLabel }}</label>
      <select class="select select-sm emoji-tones" :id="`${id}-tone`" :value="tone" @change="tone = ($event.target as HTMLSelectElement).value">
        <option v-for="each in tones" :key="each.value" class="select-option" :value="each.value">{{ each.label }}</option>
      </select>
    </div>
    <div class="emoji-status" role="status"></div>
  </div>
</template>
