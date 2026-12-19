'use client'
import { Fragment, useId, useState, type ComponentProps, type ReactNode } from 'react'
import { tabs } from '@master/ui/behaviors/tabs.js'
import { useBehavior } from './use-behavior'

export interface Tab {
  /** What selecting the tab gives `onValueChange`. */
  value: string
  label: ReactNode
  /** The panel the tab shows. */
  content: ReactNode
  disabled?: boolean
  /** The reader may close it: a close button follows the tab, and Delete closes it while it has focus. */
  closable?: boolean
}

export interface TabsProps extends Omit<ComponentProps<'div'>, 'defaultValue' | 'children' | 'role' | 'ref'> {
  tabs: Tab[]
  /** The value of the selected tab. The first tab by default. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /**
   * Called with the value of a tab the reader asked to close. Take it out of `tabs`: the tab after it takes a
   * selection it held, and the focus that was on it.
   */
  onClose?: (value: string) => void
  /** What a closable tab's description says, in the page's language. `Press Delete to close this tab` by default. */
  closeHint?: string
  /** Let Find in Page and fragment links reveal inactive panels where supported. */
  searchable?: boolean
  /** Classes for each panel, such as its padding. */
  panelClassName?: string
}

/**
 * Tabs that switch panels in place. Name the tablist with `aria-label` or `aria-labelledby`. React writes the
 * tabs, so a tab the reader closes is asked for through `onClose` and leaves when it is taken out of `tabs`.
 */
export function Tabs({ tabs: list, value, defaultValue, onValueChange, onClose, closeHint = 'Press Delete to close this tab', searchable, panelClassName, className, ...root }: TabsProps) {
  const id = useId()
  const ref = useBehavior(tabs, { searchable }, {
    value,
    defaultValue,
    onValueChange: onValueChange as ((value: string | null) => void) | undefined,
    // The tab is React's to remove: the behavior is told to leave it, and the owner hears which one.
    on: { close: (event) => { event.preventDefault(); onClose?.((event as CustomEvent<{ value: string }>).detail.value) } },
  })
  const [first] = useState(value ?? defaultValue ?? list.find(tab => !tab.disabled)?.value)
  return (
    <>
      <div className={className ? `tabs ${className}` : 'tabs'} role="tablist" ref={ref} {...root}>
        {list.map((tab, index) => (
          <Fragment key={tab.value}>
            <button type="button" className="tabs-item" role="tab" id={`${id}tab${index}`} data-value={tab.value} aria-selected={tab.value === first} aria-controls={`${id}panel${index}`} aria-describedby={tab.closable ? `${id}hint` : undefined} tabIndex={tab.value === first ? 0 : -1} disabled={tab.disabled}>{tab.label}</button>
            {tab.closable && <button type="button" className="tabs-close" tabIndex={-1} aria-hidden="true"><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4L12 12"/><path d="M4 12L12 4"/></svg></button>}
          </Fragment>
        ))}
      </div>
      {list.some(tab => tab.closable) && <span id={`${id}hint`} hidden>{closeHint}</span>}
      {list.map((tab, index) => (
        <div className={panelClassName} role="tabpanel" key={tab.value} id={`${id}panel${index}`} aria-labelledby={`${id}tab${index}`} hidden={tab.value !== first}>{tab.content}</div>
      ))}
    </>
  )
}
