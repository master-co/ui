'use client'
import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, type ComponentProps, type ReactNode } from 'react'
import { command } from '@master/ui/behaviors/command.js'
import { useBehavior } from './use-behavior'

export interface CommandItem {
  label: string
  /** A shortcut or a hint at the end of the row. */
  hint?: ReactNode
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

export interface CommandProps extends Omit<ComponentProps<'dialog'>, 'open' | 'onSelect' | 'children' | 'ref'> {
  items: CommandItem[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The key that opens and closes the palette with Command or Control. `'k'` by default, `false` for none. */
  shortcut?: string | false
  /** False when `items` are already the matches; `onSearch` then says what was typed. */
  filter?: boolean
  onSearch?: (text: string) => void
  /** The name of the search field, and the placeholder it shows. */
  searchLabel: string
  placeholder?: string
  /** The name of the list of commands. */
  listLabel: string
  /** What the list says when no command matches. */
  empty?: ReactNode
  /**
   * True while the results are on their way from a server: the list says `aria-busy`, shows `loading` where
   * it would say nothing matches, and Enter waits for the answer instead of running a result of an older one.
   */
  busy?: boolean
  /** What the list says while it is busy and has no result to show, such as "Searching…". */
  loading?: ReactNode
  /** The name of the button that closes the palette on a touch screen, where there is no Esc. Without it, none is written. */
  closeLabel?: string
}

/** A command palette: a native dialog over a search field and a list. Name the dialog with `aria-label`. */
export function Command({ items, open, onOpenChange, shortcut = 'k', filter = true, onSearch, searchLabel, placeholder, listLabel, empty, busy, loading, closeLabel, className, ...dialog }: CommandProps) {
  const id = useId()
  const element = useRef<HTMLDialogElement | null>(null)
  const attach = useBehavior(command, { shortcut, filter })
  const ref = useCallback((root: HTMLDialogElement | null) => {
    element.current = root
    return attach(root) ?? undefined
  }, [attach])
  const [tick, again] = useReducer((count: number) => count + 1, 0)
  const heard = useRef(onOpenChange)
  /** What the owner knows: the last state it set or was told. */
  const known = useRef(false)
  useEffect(() => { heard.current = onOpenChange })

  useEffect(() => {
    const root = element.current
    if (!root || open === undefined) return
    known.current = open
    if (open && !root.open) root.showModal()
    else if (!open && root.open) root.close()
  }, [open, tick])

  // Taken out of the page while it is open, it closes first: a dialog that only leaves gives focus back to nothing.
  useLayoutEffect(() => () => {
    const root = element.current
    if (!root?.open) return
    known.current = false
    root.close()
  }, [])

  useEffect(() => {
    const root = element.current
    if (!root) return
    const controller = new AbortController()
    // The shortcut, Esc and a command that ran all open or close the dialog without asking: say so.
    const report = () => {
      if (root.open !== known.current) heard.current?.(known.current = root.open)
      again()
    }
    for (const type of ['toggle', 'close']) root.addEventListener(type, report, { signal: controller.signal })
    return () => controller.abort()
  }, [])

  const groups = [...new Set(items.map(item => item.group))]
  // A command that is disabled goes nowhere and runs nothing, whatever presses it.
  const option = (item: CommandItem, at: number) => item.href
    ? <a className={item.action ? 'listbox-option listbox-action' : 'listbox-option'} role="option" key={at} href={item.disabled ? undefined : item.href} aria-disabled={item.disabled || undefined}>{item.label}{item.hint !== undefined && <span className="listbox-end">{item.hint}</span>}</a>
    : <div className={item.action ? 'listbox-option listbox-action' : 'listbox-option'} role="option" key={at} onClick={item.disabled ? undefined : item.onSelect} aria-disabled={item.disabled || undefined}>{item.label}{item.hint !== undefined && <span className="listbox-end">{item.hint}</span>}</div>

  return (
    <dialog
      className={className ? `dialog command ${className}` : 'dialog command'}
      ref={ref}
      {...{ closedby: 'any' }}
      {...dialog}
    >
      <label className="command-search">
        <svg className="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8.75" cy="8.75" r="5.75" /><path d="M12.8159 12.8159L17.5 17.5" /></svg>
        {loading !== undefined && <span className="spinner" aria-hidden="true" />}
        <input className="command-input" type="search" role="combobox" aria-expanded="true" aria-controls={`${id}list`} aria-autocomplete="list" aria-label={searchLabel} autoComplete="off" placeholder={placeholder} autoFocus onInput={event => onSearch?.(event.currentTarget.value)} />
      </label>
      {closeLabel !== undefined && <button type="button" className="btn btn-quiet btn-sm btn-square dialog-close" aria-label={closeLabel} onClick={() => element.current?.close()}><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>}
      <div className="listbox command-list" id={`${id}list`} role="listbox" aria-label={listLabel} aria-busy={busy || undefined}>
        {groups.map((group, index) => group === undefined
          ? items.map((item, at) => item.group === undefined && option(item, at))
          : (
              <div className="listbox-group" role="group" aria-labelledby={`${id}group${index}`} key={group}>
                <div className="listbox-label" id={`${id}group${index}`}>{group}</div>
                {items.map((item, at) => item.group === group && option(item, at))}
              </div>
            ))}
        {loading !== undefined && <div className="listbox-busy">{loading}</div>}
        {empty !== undefined && <div className="listbox-empty">{empty}</div>}
      </div>
      {/* The behavior writes what the list shows in place of commands; React gives it no children to write over. */}
      {(loading !== undefined || empty !== undefined) && <p className="command-status" role="status" />}
    </dialog>
  )
}
