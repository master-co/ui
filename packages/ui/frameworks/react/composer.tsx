'use client'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { suggest } from '@master/ui/behaviors/suggest.js'
import { useBehavior } from './use-behavior'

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
  empty?: ReactNode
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

export interface ComposerProps extends Omit<ComponentProps<'textarea'>, 'children' | 'ref' | 'className' | 'style' | 'onSubmit'> {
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
  attachments?: ReactNode
  /** The row of tools under the field: buttons, a `composer-end` with the send button. */
  children?: ReactNode
  /** The form's own. Every other attribute goes to the textarea. */
  className?: string
  style?: ComponentProps<'form'>['style']
  onSubmit?: ComponentProps<'form'>['onSubmit']
  action?: ComponentProps<'form'>['action']
}

/**
 * A composer: a form around a growing field and its tools. React writes the lists of suggestions from data;
 * the suggest behavior opens the one whose sign starts the word at the caret, moves its active option and
 * writes the accepted one into the field as typing would, so `onChange` hears it. Name the field with
 * `aria-label`.
 */
export function Composer({ suggestions = [], filter = true, onSuggest, onAccept, announce, attachments, children, className, style, onSubmit, action, ...field }: ComposerProps) {
  const id = useId()
  const ref = useBehavior(suggest, { filter, announce }, {
    on: {
      suggest: (event) => {
        const { trigger, query } = (event as CustomEvent<{ trigger: string, query: string }>).detail
        onSuggest?.(trigger, query)
      },
      accept: (event) => {
        const { trigger, query, value, start, end } = (event as CustomEvent<ComposerAccepted>).detail
        onAccept?.({ trigger, query, value, start, end }, event)
      },
    },
  })
  const listed = suggestions.length
    ? { 'aria-autocomplete': 'list' as const, 'aria-haspopup': 'listbox' as const, 'aria-controls': suggestions.map((_, index) => `${id}list${index}`).join(' ') }
    : {}
  // A condition that did not hold leaves null or false behind: that is nothing, and draws no empty row.
  const holds = (part: ReactNode) => part !== undefined && part !== null && typeof part !== 'boolean'
  return (
    <form className={className ? `composer ${className}` : 'composer'} style={style} onSubmit={onSubmit} action={action} ref={ref}>
      {suggestions.map((list, index) => (
        <div id={`${id}list${index}`} popover="manual" className="listbox" role="listbox" aria-label={list.label} aria-busy={list.busy || undefined} data-trigger={list.trigger} data-trigger-at={list.at === 'line' ? 'line' : undefined} key={list.trigger}>
          {list.options.map(option => (
            <div className="listbox-option" role="option" data-value={option.value} aria-disabled={option.disabled || undefined} key={option.value}>
              {option.image !== undefined && <span className="avatar avatar-xs"><img className="avatar-image" src={option.image} alt="" /></span>}
              {option.description !== undefined
                ? <span className="listbox-body"><span>{option.label}</span><span className="listbox-description">{option.description}</span></span>
                : option.label}
              {option.hint !== undefined && <span className="listbox-end">{option.hint}</span>}
            </div>
          ))}
          {list.empty !== undefined && <div className="listbox-empty">{list.empty}</div>}
        </div>
      ))}
      {holds(attachments) && <div className="composer-attachments">{attachments}</div>}
      <textarea className="composer-field" {...listed} {...field} />
      <div className="composer-status" role="status" />
      {holds(children) && <div className="composer-toolbar">{children}</div>}
    </form>
  )
}
