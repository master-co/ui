'use client'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { listbox } from '@master/ui/behaviors/listbox.js'
import { useBehavior } from './use-behavior'

export interface ListboxOption {
  /** What choosing the option gives `onValueChange`. */
  value: string
  label: string
  description?: string
  /** The caption of the group the option belongs to. Options of one group are written together, under it. */
  group?: string
  disabled?: boolean
}

export interface ListboxProps extends Omit<ComponentProps<'div'>, 'defaultValue' | 'children' | 'role' | 'ref'> {
  options: ListboxOption[]
  /** The value of the chosen option, null for none; a list of them when `multiple`. */
  value?: string | string[] | null
  defaultValue?: string | string[] | null
  onValueChange?: (value: string | string[] | null) => void
  /** Any number of options may be chosen. */
  multiple?: boolean
  /**
   * True while the options are on their way from a server: the list says `aria-busy`, shows `loading` where
   * it would say it is empty, and is given no active option until they arrive.
   */
  busy?: boolean
  /** What the list says, after a spinner, while it is busy and has no option to show, such as "Loading regions…". */
  loading?: string
  /** What the list says when it holds no option: words. What can be done about it goes in `action`. */
  empty?: string
  /**
   * An action of the list, written after `empty`: "Create “atlas-edge”", "Retry". It is an option the keys
   * land on, so spread the attributes it is given on a `div` and listen for its click; Enter and Space click
   * it. It is never checked or given as a value: leave it out of the render when it does not apply.
   */
  action?: (attributes: { className: 'listbox-option listbox-action', role: 'option' }) => ReactNode
}

/** A listbox that stands in the page. Name it with `aria-label` or `aria-labelledby`. */
export function Listbox({ options, value, defaultValue, onValueChange, multiple, busy, loading, empty, action, className, ...root }: ListboxProps) {
  const id = useId()
  const ref = useBehavior(listbox, undefined, { value, defaultValue, onValueChange })
  const [first] = useState(() => [value ?? defaultValue ?? []].flat())
  const groups = [...new Set(options.map(option => option.group))]
  const row = (option: ListboxOption) => (
    <div className="listbox-option" role="option" key={option.value} data-value={option.value} aria-checked={first.includes(option.value)} aria-disabled={option.disabled || undefined}>
      {option.description
        ? <span className="listbox-body"><span>{option.label}</span><span className="listbox-description">{option.description}</span></span>
        : option.label}
    </div>
  )
  return (
    <div className={className ? `listbox ${className}` : 'listbox'} role="listbox" tabIndex={0} aria-multiselectable={multiple || undefined} aria-busy={busy || undefined} ref={ref} {...root}>
      {groups.map((group, index) => group === undefined
        ? options.filter(option => option.group === undefined).map(row)
        : (
            <div className="listbox-group" role="group" aria-labelledby={`${id}group${index}`} key={group}>
              <div className="listbox-label" id={`${id}group${index}`}>{group}</div>
              {options.filter(option => option.group === group).map(row)}
            </div>
          ))}
      {loading !== undefined && <div className="listbox-busy"><span className="spinner" aria-hidden="true" />{loading}</div>}
      {empty !== undefined && <div className="listbox-empty">{empty}</div>}
      {action?.({ className: 'listbox-option listbox-action', role: 'option' })}
    </div>
  )
}
