'use client'
import type { ComponentProps, ReactNode } from 'react'
import { hold } from '@master/ui/behaviors/hold.js'
import { useBehavior } from './use-behavior'

export interface HoldProps extends Omit<ComponentProps<'button'>, 'onClick' | 'type' | 'ref'> {
  /** What the button says at rest, and how it is worked: `Hold to delete`. An icon before the words goes in with them. */
  children: ReactNode
  /** What it says once a press was let go early, when one more press acts: `Press again to delete`. */
  again: string
  /** Called once, when the button has been held long enough or was pressed again. */
  onHold?: () => void
}

/**
 * A button that acts once it has been held down. React writes the button, its two labels and the status after it;
 * the hold behavior times the press, turns the label when it is let go early and says when to act. A click alone
 * never does, so there is no `onClick`. The button's class is `btn` by default; `--hold-duration` in its `style` sets
 * how long it is held.
 */
export function Hold({ children, again, onHold, className, ...button }: HoldProps) {
  const ref = useBehavior(hold, undefined, { on: { hold: () => onHold?.() } })
  return (
    <>
      <button {...button} type="button" className={`${className ?? 'btn'} hold`} ref={ref}>
        <span className="hold-label">{children}</span>
        <span className="hold-label" hidden>{again}</span>
      </button>
      <output className="hold-status" />
    </>
  )
}
