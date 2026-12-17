'use client'
import type { ComponentProps, ReactNode } from 'react'
import { copy } from '@master/ui/behaviors/copy.js'
import { useBehavior } from './use-behavior'

export interface CopyProps extends Omit<ComponentProps<'button'>, 'value' | 'ref'> {
  /** What is copied: an id, a key, a command. It is the button's `value`. Leave it out to copy what `target` names. */
  text?: string
  /** The id of the element whose text, or of the field whose value, is copied when there is no `text`. */
  target?: string
  /** What the status says once the clipboard has taken the value, in the page's language. `Copied` by default. */
  label?: string
  /**
   * What the status says where the clipboard is missing or refuses, in the page's language: by then what `target`
   * names is selected, so the words can name the keys that copy it. Nothing by default.
   */
  refused?: string
  /** How long the status says it, in milliseconds. 2000 by default. */
  duration?: number
  /** Words beside the icon, such as Copy. Without them the button is its icon alone: name it with `aria-label`. */
  children?: ReactNode
}

/**
 * A button that hands a value to the clipboard and says so. React writes the button, its two icons and the status
 * after it; the copy behavior does the copying, swaps the icon for a check while the status says "Copied", and
 * selects the value where the clipboard refuses, saying `refused` when it is given. The button's classes are
 * `btn btn-quiet btn-square` by default.
 */
export function Copy({ text, target, label, refused, duration, children, className, ...button }: CopyProps) {
  const ref = useBehavior(copy, { label, refused, duration })
  // React's types do not list the invoker attributes yet, so they are spread.
  const invoker = target ? { commandfor: target, command: '--copy' } : {}
  return (
    <>
      <button type="button" className={`${className ?? 'btn btn-quiet btn-square'} copy`} value={text} ref={ref} {...invoker} {...button}>
        <svg className="icon copy-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 1.5H9A1.4999 1.4999 0 0 1 10.5 3V4.25H9.5V3A0.5002 0.5002 0 0 0 9 2.5H3A0.5002 0.5002 0 0 0 2.5 3V9A0.5002 0.5002 0 0 0 3 9.5H4.25V10.5H3A1.4999 1.4999 0 0 1 1.5 9V3A1.4999 1.4999 0 0 1 3 1.5Z" fill="currentColor" stroke="none" fillRule="evenodd"/><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1"/></svg>
        <svg className="icon copy-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8L6.3532 11.3532A0.2 0.2 0 0 0 6.6412 11.3479L13 4.5"/></svg>
        {children}
      </button>
      <output className="copy-status" />
    </>
  )
}
