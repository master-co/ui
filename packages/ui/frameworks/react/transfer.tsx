'use client'
import { useId, useState, type ComponentProps } from 'react'
import { transfer, type TransferMessages } from '@master/ui/behaviors/transfer.js'
import { useBehavior } from './use-behavior'

export interface TransferOption {
  /** What the option stands for in the value. */
  value: string
  label: string
  /** An option that stays in the list it is in. */
  disabled?: boolean
}

export interface TransferProps extends Omit<ComponentProps<'div'>, 'children' | 'defaultValue' | 'role' | 'ref'> {
  /** Every option, in the order the available ones are listed in. */
  options: TransferOption[]
  /**
   * The values of the chosen options, in their order. A value no option stands for is kept: it is drawn in
   * neither list, a move leaves it in its place, it is submitted and it counts toward `max`.
   */
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
  /** The name each chosen value is submitted with, in a hidden input of its own. */
  name?: string
  /** How many options may be chosen at most. */
  max?: number
  /** What the counts and the status region say, in the page's language. */
  messages?: TransferMessages
  /** The name of the first list, what is available: its header, and what the list is called. */
  availableLabel: string
  /** The name of the second list, what is chosen. */
  chosenLabel: string
  /** The accessible name of the button that moves the checked options to the chosen list. */
  addLabel: string
  /** The accessible name of the button that moves the checked options back. */
  removeLabel: string
  /** The accessible name of a button that chooses every option shown. Without it there is no such button. */
  addAllLabel?: string
  /** The accessible name of a button that moves every chosen option back. Without it there is no such button. */
  removeAllLabel?: string
  /** The accessible names of the buttons that move the checked chosen options one place. Both, or the chosen list has no order to set. */
  upLabel?: string
  downLabel?: string
  /** The accessible name of a field that filters the available options. Without it there is no filter. */
  filterLabel?: string
  filterPlaceholder?: string
  /** What the available list says once every option is chosen. */
  emptyAvailable?: string
  /** What the chosen list says while nothing is chosen. */
  emptyChosen?: string
  /** What the available list says when the filter matches none of its options. */
  unmatched?: string
}

const arrow = (turn?: string) => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13.6362 7.5189A0.4947 0.4947 0 0 0 13.5 7.5L2.4755 7.5006A0.5 0.5 0 0 0 2.4266 8.4946L2.5 8.5H13.5A0.4947 0.4947 0 0 0 13.6362 8.4811A0.7009 0.7009 0 0 0 13.6362 7.5189Z" fill="currentColor" stroke="none" fillRule="evenodd" transform={turn} /><path d="M8 4.5L13.2348 7.8313A0.2 0.2 0 0 1 13.2348 8.1687L8 11.5" transform={turn} /></svg>
)
const chevrons = (turn?: string) => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4L7.5428 7.8649A0.2 0.2 0 0 1 7.5428 8.1351L4 12" transform={turn} /><path d="M8.6667 4L12.2094 7.8649A0.2 0.2 0 0 1 12.2094 8.1351L8.6667 12" transform={turn} /></svg>
)

/**
 * Two lists and the buttons that move options across. Name the group with `aria-label` or `aria-labelledby`;
 * every other prop of a div goes to it. React writes both lists from the value; the behavior checks options,
 * asks React for the chosen ones after each move and gives focus once they are written.
 */
export function Transfer({ options, value, defaultValue, onValueChange, name, max, messages, availableLabel, chosenLabel, addLabel, removeLabel, addAllLabel, removeAllLabel, upLabel, downLabel, filterLabel, filterPlaceholder, emptyAvailable, emptyChosen, unmatched, className, ...root }: TransferProps) {
  const id = useId()
  const [shown, setShown] = useState(() => value ?? defaultValue ?? [])
  // The behavior keeps the values it asked for, so the lists may be written after it has said so.
  const draw = setShown
  const ref = useBehavior(transfer, { max, messages, draw }, { value, defaultValue, onValueChange })
  const values = [...new Set(value ?? shown)]
  const chosen = values.flatMap(each => options.find(option => option.value === each) ?? [])
  const available = options.filter(option => !values.includes(option.value))
  // An option is checked and hidden by the behavior, so React writes neither again: one that crosses is written anew, unchecked.
  const row = (option: TransferOption) => (
    <div className="listbox-option" role="option" key={option.value} data-value={option.value} aria-checked="false" aria-disabled={option.disabled || undefined}>{option.label}</div>
  )
  return (
    <div className={className ? `transfer ${className}` : 'transfer'} role="group" ref={ref} {...root}>
      <div className="transfer-pane">
        <div className="transfer-header"><span id={`${id}available`}>{availableLabel}</span><span className="transfer-count" /></div>
        {filterLabel !== undefined && (
          <div className="input-group input-group-sm transfer-filter">
            <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.182 10.182L14 14" /></svg>
            <input className="input-group-field" type="search" autoComplete="off" aria-label={filterLabel} placeholder={filterPlaceholder} />
          </div>
        )}
        <div className="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby={`${id}available`} tabIndex={0}>
          {available.map(row)}
          {emptyAvailable !== undefined && <div className="listbox-empty">{emptyAvailable}</div>}
          {unmatched !== undefined && <div className="listbox-empty transfer-unmatched">{unmatched}</div>}
        </div>
      </div>
      <div className="transfer-actions">
        {addAllLabel !== undefined && <button type="button" className="btn btn-square transfer-move" value="add-all" aria-label={addAllLabel}>{chevrons()}</button>}
        <button type="button" className="btn btn-square transfer-move" value="add" aria-label={addLabel}>{arrow()}</button>
        <button type="button" className="btn btn-square transfer-move" value="remove" aria-label={removeLabel}>{arrow('rotate(180 8 8)')}</button>
        {removeAllLabel !== undefined && <button type="button" className="btn btn-square transfer-move" value="remove-all" aria-label={removeAllLabel}>{chevrons('translate(16 0) scale(-1 1)')}</button>}
      </div>
      <div className="transfer-pane">
        <div className="transfer-header">
          <span id={`${id}chosen`}>{chosenLabel}</span>
          <span className="transfer-count" />
          {upLabel !== undefined && downLabel !== undefined && (
            <>
              <button type="button" className="btn btn-quiet btn-square btn-xs transfer-move" value="up" aria-label={upLabel}>{arrow('rotate(-90 8 8)')}</button>
              <button type="button" className="btn btn-quiet btn-square btn-xs transfer-move" value="down" aria-label={downLabel}>{arrow('rotate(90 8 8)')}</button>
            </>
          )}
        </div>
        <div className="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby={`${id}chosen`} tabIndex={0}>
          {chosen.map(row)}
          {emptyChosen !== undefined && <div className="listbox-empty">{emptyChosen}</div>}
        </div>
      </div>
      {name !== undefined && values.map(each => <input type="hidden" name={name} value={each} key={each} />)}
      <p className="transfer-status" role="status" />
    </div>
  )
}
