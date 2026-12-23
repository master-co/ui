'use client'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { emoji, emojiTone } from '@master/ui/behaviors/emoji.js'
import { useBehavior } from './use-behavior'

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

export interface EmojiProps extends Omit<ComponentProps<'div'>, 'onSelect' | 'children' | 'ref'> {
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
  empty?: ReactNode
  /** The skin tones to choose from, the first of them no tone. With them the picker has a footer. */
  tones?: EmojiTone[]
  /** The caption of the tones. */
  toneLabel?: string
  /** The chosen tone, when the owner keeps it. Leave it out and the picker keeps its own. */
  tone?: string
  defaultTone?: string
  onToneChange?: (tone: string) => void
  /** What the status says of a search that left emoji, in the page's language. `12 emoji` by default. */
  announce?: (count: number) => string
}

/**
 * The popover gives the field focus as it opens, by the field's attribute. React writes no `autofocus` in the page: its
 * own `autoFocus` gives focus once, as the field is mounted, which is while the popover is closed.
 */
const opened = (field: HTMLInputElement | null) => { field?.setAttribute('autofocus', '') }

/**
 * An emoji picker. React writes the search, the groups and the tones from data, each emoji in the chosen tone;
 * the emoji behavior walks the grid with the arrow keys, filters it and says which emoji was chosen. Give it
 * the `popover` attribute, an `id` and `className="popover"` to open it from a button with `popoverTarget`.
 */
export function Emoji({ groups, onSelect, label, searchLabel, placeholder, empty, tones, toneLabel, tone, defaultTone = '', onToneChange, announce, className, ...root }: EmojiProps) {
  const id = useId()
  const [held, hold] = useState(defaultTone)
  const chosen = tone ?? held
  const ref = useBehavior(emoji, { announce }, {
    on: { select: event => onSelect?.((event as CustomEvent<EmojiChoice>).detail, event) },
  })
  return (
    <div className={className ? `${className} emoji` : 'emoji'} ref={ref} {...root}>
      {searchLabel !== undefined && (
        <label className="input-group input-group-sm emoji-search">
          <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.182 10.182L14 14"/></svg>
          <input className="input-group-field" type="search" aria-label={searchLabel} placeholder={placeholder ?? searchLabel} autoComplete="off" spellCheck={false} ref={opened} />
        </label>
      )}
      <div className="emoji-grid" aria-label={label}>
        {groups.map((group, index) => (
          <div className="emoji-group" role="group" aria-labelledby={`${id}group${index}`} key={group.name}>
            <div className="emoji-label" id={`${id}group${index}`}>{group.name}</div>
            {group.emoji.map(entry => (
              <button type="button" className="emoji-option" aria-label={entry.name} data-keywords={[entry.keywords ?? []].flat().join(' ') || undefined} key={entry.emoji}>{emojiTone(entry.emoji, chosen)}</button>
            ))}
          </div>
        ))}
        {empty !== undefined && <p className="emoji-empty">{empty}</p>}
      </div>
      {tones !== undefined && (
        <div className="emoji-footer">
          <label htmlFor={`${id}tone`}>{toneLabel}</label>
          <select className="select select-sm emoji-tones" id={`${id}tone`} value={chosen} onChange={(event) => { hold(event.currentTarget.value); onToneChange?.(event.currentTarget.value) }}>
            {tones.map(each => <option className="select-option" value={each.value} key={each.value}>{each.label}</option>)}
          </select>
        </div>
      )}
      <div className="emoji-status" role="status" />
    </div>
  )
}
