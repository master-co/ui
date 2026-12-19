'use client'
import { useId, useRef, type ComponentProps } from 'react'
import { password } from '@master/ui/behaviors/password.js'
import { useBehavior } from './use-behavior'

export interface PasswordProps extends Omit<ComponentProps<'input'>, 'type' | 'ref'> {
  /**
   * The name of the button that shows the password, in the page's language, such as `Show password`. It says
   * one thing in both states: `aria-pressed` says whether the password shows.
   */
  revealLabel: string
}

/**
 * A password field with the button that shows what was typed. React writes the group, the field and the button
 * with its two icons, and joins the button to the field by an id; the password behavior changes the field's type
 * and keeps the caret, hides the password again when its form is submitted, and shows a `field-caps` hint of the
 * field this stands in while Caps Lock is on. `autoComplete`, `name` and every other prop of an input go to the
 * field; `disabled` disables the button too; `className` goes to the group, as `input-group-sm` does.
 */
export function Password({ revealLabel, id, disabled, className, ...field }: PasswordProps) {
  const ref = useBehavior(password)
  const own = useId()
  const target = id ?? own
  // React writes an input's type again each time it renders one, so it is told the type the behavior left: a
  // render, as every key of a controlled field makes, does not hide a password the reader chose to see.
  const input = useRef<HTMLInputElement>(null)
  const type = input.current?.type === 'text' ? 'text' : 'password'
  return (
    <div className={className ? `input-group ${className}` : 'input-group'}>
      <input className="input-group-field" type={type} id={target} spellCheck={false} autoCapitalize="none" disabled={disabled} {...field} ref={input} />
      <button type="button" className="btn btn-quiet btn-square input-group-reveal" aria-label={revealLabel} aria-pressed="false" aria-controls={target} disabled={disabled} ref={ref}>
        <svg className="icon input-group-reveal-off" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.6667 8C3.3333 5 5.3333 3.6667 8 3.6667C10.6667 3.6667 12.6667 5 14.3333 8C12.6667 11 10.6667 12.3333 8 12.3333C5.3333 12.3333 3.3333 11 1.6667 8Z" /><circle cx="8" cy="8" r="2" /></svg>
        <svg className="icon input-group-reveal-on" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.7343 10.9665Q13.8402 9.9172 14.7704 8.2428A0.5001 0.5001 0 0 0 14.7704 7.7572Q13.4687 5.4141 11.8228 4.2949Q10.1637 3.1667 8 3.1667Q6.5981 3.1667 5.408 3.6403L6.1925 4.4248Q7.0353 4.1667 8 4.1667Q9.8559 4.1667 11.2605 5.1218Q12.6262 6.0505 13.7583 8Q12.9519 9.3886 12.0271 10.2593L12.7343 10.9665ZM9.8075 11.5752L10.592 12.3597Q9.4019 12.8333 8 12.8333Q5.8363 12.8333 4.1772 11.7051Q2.5313 10.5859 1.2296 8.2428A0.5001 0.5001 0 0 1 1.2296 7.7572Q2.1598 6.0828 3.2657 5.0335L3.9729 5.7407Q3.0481 6.6114 2.2417 8Q3.3738 9.9495 4.7395 10.8782Q6.1441 11.8333 8 11.8333Q8.9647 11.8333 9.8075 11.5752ZM10.415 8.6473A2.5004 2.5004 0 0 0 7.3527 5.585L8.2973 6.5295A1.5012 1.5012 0 0 1 9.4705 7.7027L10.415 8.6473ZM7.7027 9.4705L8.6473 10.415A2.5004 2.5004 0 0 1 5.585 7.3527L6.5295 8.2973A1.5012 1.5012 0 0 0 7.7027 9.4705Z" fill="currentColor" stroke="none" fillRule="evenodd" /><path d="M2.3333 2.3333L13.6667 13.6667" /></svg>
      </button>
    </div>
  )
}
