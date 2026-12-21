<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLFormAttributes, HTMLTextareaAttributes } from 'svelte/elements'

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

  export interface ComposerProps extends Omit<HTMLTextareaAttributes, 'children' | 'class' | 'style' | 'onsubmit' | 'value'> {
    /** The text in the field. Bind it. */
    value?: string
    /** The lists the field opens for the word at its caret, one for each sign. */
    suggestions?: ComposerSuggestions[]
    /** False when the options of each list are already the matches: answer `onSuggest` with them. */
    filter?: boolean
    /** Called with the sign and what was typed after it, each time either changes. */
    onSuggest?: (trigger: string, query: string) => void
    /**
     * Called before an accepted option is written into the field. Prevent the event's default to keep the text
     * as it is and do something else with the option, such as run a command.
     */
    onAccept?: (accepted: ComposerAccepted, event: Event) => void
    /** What the status says of an open list, in the page's language. `3 suggestions` by default. */
    announce?: (count: number) => string
    /** What goes with the message, above the field: chips or thumbnails. */
    attachments?: Snippet
    /** The row of tools under the field: buttons, a `composer-end` with the send button. */
    children?: Snippet
    /** The form's own. Every other attribute goes to the textarea. */
    class?: HTMLFormAttributes['class']
    style?: HTMLFormAttributes['style']
    onsubmit?: HTMLFormAttributes['onsubmit']
  }
</script>

<script lang="ts">
  import { suggest } from '@master/ui/behaviors/suggest.js'
  import { behavior } from './behavior.svelte.js'

  let { value = $bindable(), suggestions = [], filter = true, onSuggest, onAccept, announce, attachments, children, class: className, style, onsubmit, ...field }: ComposerProps = $props()
  const id = $props.id()
  const attach = behavior(suggest, () => ({ filter, announce }), {
    on: {
      suggest: (event) => {
        const { trigger, query } = (event as CustomEvent<{ trigger: string, query: string }>).detail
        onSuggest?.(trigger, query)
      },
      accept: (event) => {
        const { trigger, query, value: accepted, start, end } = (event as CustomEvent<ComposerAccepted>).detail
        onAccept?.({ trigger, query, value: accepted, start, end }, event)
      },
    },
  })
</script>

<!--
  @component
  A composer: a form around a growing field and its tools. Svelte writes the lists of suggestions from data;
  the suggest behavior opens the one whose sign starts the word at the caret, moves its active option and
  writes the accepted one into the field as typing would, so `bind:value` hears it. Name the field with
  `aria-label`.
-->
<form class={['composer', className]} {style} {onsubmit} {@attach attach}>
  {#each suggestions as list, index (list.trigger)}
    <div id="{id}list{index}" popover="manual" class="listbox" role="listbox" aria-label={list.label} aria-busy={list.busy || undefined} data-trigger={list.trigger} data-trigger-at={list.at === 'line' ? 'line' : undefined}>
      {#each list.options as option (option.value)}
        <!-- Focus stays in the field, whose keys the behavior answers; it writes `aria-selected` on the active option. -->
        <!-- svelte-ignore a11y_role_has_required_aria_props -->
        <div class="listbox-option" role="option" data-value={option.value} aria-disabled={option.disabled || undefined}>
          {#if option.image !== undefined}<span class="avatar avatar-xs"><img class="avatar-image" src={option.image} alt="" /></span>{/if}
          {#if option.description !== undefined}
            <span class="listbox-body"><span>{option.label}</span><span class="listbox-description">{option.description}</span></span>
          {:else}{option.label}{/if}
          {#if option.hint !== undefined}<span class="listbox-end">{option.hint}</span>{/if}
        </div>
      {/each}
      {#if list.empty !== undefined}<div class="listbox-empty">{list.empty}</div>{/if}
    </div>
  {/each}
  {#if attachments}<div class="composer-attachments">{@render attachments()}</div>{/if}
  <textarea
    class="composer-field"
    aria-autocomplete={suggestions.length ? 'list' : undefined}
    aria-haspopup={suggestions.length ? 'listbox' : undefined}
    aria-controls={suggestions.length ? suggestions.map((_, index) => `${id}list${index}`).join(' ') : undefined}
    bind:value
    {...field}
  ></textarea>
  <div class="composer-status" role="status"></div>
  {#if children}<div class="composer-toolbar">{@render children()}</div>{/if}
</form>
