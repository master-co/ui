<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'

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

  export interface EmojiProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** The emoji the picker offers. The library ships none. */
    groups: EmojiGroup[]
    /**
     * Called with the emoji the reader chose. A popover the picker is, or stands in, closes after it, unless the
     * event's default is prevented.
     */
    onSelect?: (choice: EmojiChoice, event: Event) => void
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
    /** The chosen tone. Bind it, or leave it out and the picker keeps its own. */
    tone?: string
    onToneChange?: (tone: string) => void
    /** What the status says of a search that left emoji, in the page's language. `12 emoji` by default. */
    announce?: (count: number) => string
  }
</script>

<script lang="ts">
  import { emoji, emojiTone } from '@master/ui/behaviors/emoji.js'
  import { behavior } from './behavior.svelte.js'

  let { groups, onSelect, label, searchLabel, placeholder, empty, tones, toneLabel, tone = $bindable(''), onToneChange, announce, class: className, ...root }: EmojiProps = $props()
  const id = $props.id()
  const attach = behavior(emoji, () => ({ announce }), {
    on: { select: event => onSelect?.((event as CustomEvent<EmojiChoice>).detail, event) },
  })
</script>

<!--
  @component
  An emoji picker. Svelte writes the search, the groups and the tones from data, each emoji in the chosen tone;
  the emoji behavior walks the grid with the arrow keys, filters it and says which emoji was chosen. Give it
  the `popover` attribute, an `id` and `class="popover"` to open it from a button with `popovertarget`.
-->
<div class={[className, 'emoji']} {@attach attach} {...root}>
  {#if searchLabel !== undefined}
    <label class="input-group input-group-sm emoji-search">
      <svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.182 10.182L14 14"/></svg>
      <!-- The popover gives the field focus as it opens. -->
      <!-- svelte-ignore a11y_autofocus -->
      <input class="input-group-field" type="search" aria-label={searchLabel} placeholder={placeholder ?? searchLabel} autocomplete="off" spellcheck="false" autofocus />
    </label>
  {/if}
  <div class="emoji-grid" aria-label={label}>
    {#each groups as group, index (group.name)}
      <div class="emoji-group" role="group" aria-labelledby="{id}group{index}">
        <div class="emoji-label" id="{id}group{index}">{group.name}</div>
        {#each group.emoji as entry (entry.emoji)}
          <button type="button" class="emoji-option" aria-label={entry.name} data-keywords={[entry.keywords ?? []].flat().join(' ') || undefined}>{emojiTone(entry.emoji, tone)}</button>
        {/each}
      </div>
    {/each}
    {#if empty !== undefined}<p class="emoji-empty">{empty}</p>{/if}
  </div>
  {#if tones !== undefined}
    <div class="emoji-footer">
      <label for="{id}tone">{toneLabel}</label>
      <select class="select select-sm emoji-tones" id="{id}tone" value={tone} onchange={(event) => { tone = event.currentTarget.value; onToneChange?.(tone) }}>
        {#each tones as each (each.value)}<option class="select-option" value={each.value}>{each.label}</option>{/each}
      </select>
    </div>
  {/if}
  <div class="emoji-status" role="status"></div>
</div>
