'use client'
import { useId, useRef, useState, type ComponentProps } from 'react'
import { cascader } from '@master/ui/behaviors/cascader.js'
import { useBehavior } from './use-behavior'

export interface CascaderOption {
  /** What choosing the option gives `onValueChange`. An option with children is not a value: it leads to them. */
  value: string
  label: string
  disabled?: boolean
  /**
   * The next level: an option with children opens their column, one without is a choice. An empty list is a
   * level still to come: its column waits until the options are given.
   */
  children?: CascaderOption[]
}

export interface CascaderProps extends Omit<ComponentProps<'button'>, 'value' | 'defaultValue' | 'children' | 'type' | 'name' | 'popoverTarget' | 'popoverTargetAction' | 'ref'> {
  /** The first level; each option holds the level under it. */
  options: CascaderOption[]
  /** The value of the chosen option, null for none. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  /** The name a form submits the value under. */
  name?: string
  /** What the field says while nothing is chosen. */
  placeholder: string
  /** What stands between two levels of the path in the field. " / " by default. */
  separator?: string
  /** The accessible name of a button that empties the value. Without it there is no such button. */
  clearLabel?: string
  /** What the row that returns to the level before says ahead of that level's name, for assistive technology. `Back from` by default. */
  backLabel?: string
  /** The accessible name of a column, from the option that opens it, null for the first. The field's name, then each option's label, by default. */
  levelLabel?: (parent: CascaderOption | null) => string
  /** Lets an option with children be chosen itself: what the row for it says, the first of its column. */
  wholeLabel?: (parent: CascaderOption) => string
  /**
   * Called with an option's value each time its level opens. An option with `children: []` is waiting for its
   * level: give it its children in `options`, or take `children` away when there are none.
   */
  onExpand?: (value: string) => void
  /** What a column says while it waits for its options, such as `Loading regions`. */
  loadingLabel?: string
}

/** A column: the options that lead to it, from the first level, and the options it holds. */
interface Level { at: string, trail: CascaderOption[], options: CascaderOption[] }

/** Every column, the first one first and each option's column after the column the option is in. */
const levels = (options: CascaderOption[], trail: CascaderOption[] = [], at = ''): Level[] => [
  { at, trail, options },
  ...options.flatMap((option, index) => (option.children ? levels(option.children, [...trail, option], `${at}-${index}`) : [])),
]

/** The values and the names on the way to a value, from the first level: what the first render checks and writes. */
function pathTo(options: CascaderOption[], value: string | null | undefined, whole: boolean) {
  for (const { trail, options: rows } of value === null || value === undefined ? [] : levels(options)) {
    const parent = trail.at(-1)
    // A row that stands for its parent ends the path at the parent.
    const leaf = whole && parent?.value === value ? parent : rows.find(option => !option.children && option.value === value)
    if (leaf) return { values: [...trail.map(option => option.value), value], names: leaf === parent ? trail.map(option => option.label) : [...trail, leaf].map(option => option.label) }
  }
  return { values: [], names: [] }
}

const chevron = (turn: string) => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform={turn} /></svg>
)

/**
 * A cascader. Name the field with `aria-label` or `aria-labelledby`; every other prop of a button goes to the
 * field, and the class to the root. React writes the columns from the options; the behavior opens them, checks
 * the way to the value and writes the path into the field.
 */
export function Cascader({ options, value, defaultValue, onValueChange, name, placeholder, separator = ' / ', clearLabel, backLabel = 'Back from', levelLabel, wholeLabel, onExpand, loadingLabel, className, 'aria-label': label, 'aria-labelledby': labelledby, ...field }: CascaderProps) {
  const id = useId()
  // The first value's path is checked, opened and written in the first render; after that the behavior does it.
  const [first] = useState(() => pathTo(options, value ?? defaultValue, Boolean(wholeLabel)))
  /** The value the cascader holds. */
  const held = useRef(value ?? defaultValue ?? null)
  // Options given later are the behavior's to find: it hears them written and takes the path of the value.
  const ref = useBehavior(cascader, { separator }, {
    value,
    defaultValue,
    onValueChange: (next: string | null) => { held.current = next; onValueChange?.(next) },
    on: { expand: (event: Event) => onExpand?.((event as CustomEvent<{ value: string }>).detail.value) },
  })

  /** Whether the first render opens a column: the options that lead to it are the first value's. */
  const opened = (trail: CascaderOption[]) => trail.length < first.values.length && trail.every((option, depth) => option.value === first.values[depth])
  /** Whether the first render checks a row of a column: an option on the way to the first value, or the value. */
  const checked = (trail: CascaderOption[], row: string, last: boolean) => opened(trail) && first.values[trail.length] === row && last === (trail.length === first.values.length - 1)
  const fieldId = field.id ?? `${id}field`
  const lead = first.names.slice(0, -1).join(separator)
  return (
    <div className={className ? `cascader ${className}` : 'cascader'} ref={ref}>
      {/* The field is read as its name and the path: a name given as `aria-label` is pointed at beside the path. */}
      <button type="button" className="btn cascader-field" popoverTarget={`${id}panel`} aria-haspopup="dialog" {...field} id={fieldId} aria-label={label} aria-labelledby={`${labelledby ?? fieldId} ${id}value`}>
        <span className="cascader-value" id={`${id}value`}>
          <span className="cascader-placeholder">{placeholder}</span>
          {first.names.length > 1 && <span className="cascader-lead">{lead}</span>}
          {first.names.length > 1 && <span className="cascader-separator">{separator}</span>}
          {first.names.length > 0 && <span className="cascader-leaf">{first.names.at(-1)}</span>}
        </span>
        {chevron('rotate(90 8 8)')}
      </button>
      {clearLabel !== undefined && <button type="button" className="btn btn-quiet btn-square btn-xs cascader-clear" aria-label={clearLabel}><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4L12 12" /><path d="M4 12L12 4" /></svg></button>}
      {/* React writes a field's value with every render, so it writes the value the cascader holds. */}
      <input type="hidden" name={name} form={field.form} value={(value === undefined ? held.current : value) ?? ''} />
      <div className="cascader-panel" id={`${id}panel`} popover="auto" role="dialog" aria-label={labelledby ? undefined : label} aria-labelledby={labelledby}>
        <button type="button" className="cascader-back">{chevron('rotate(180 8 8)')}<span className="sr-only">{`${backLabel} `}</span><span className="cascader-title" /></button>
        {levels(options).map(({ at, trail, options: rows }) => {
          const parent = trail.at(-1) ?? null
          // A column is named by `levelLabel`, or by the option that opens it; the first one as the field is.
          const title = levelLabel ? levelLabel(parent) : parent ? parent.label : labelledby ? undefined : label
          return (
            <div className="listbox cascader-column" role="listbox" key={trail.map(option => option.value).join('\n')} id={`${id}level${at}`} aria-label={title} aria-labelledby={title === undefined ? labelledby : undefined} tabIndex={0} hidden={parent !== null && !opened(trail)}>
              {/* A level still to come holds no row, not the parent's own: the behavior reads an empty column as one that waits. */}
              {parent && wholeLabel && rows.length > 0 && <div className="listbox-option" role="option" data-value={parent.value} aria-checked={checked(trail, parent.value, true)}>{wholeLabel(parent)}</div>}
              {rows.map((option, index) => (
                <div className="listbox-option" role="option" key={option.value} data-value={option.value} aria-checked={checked(trail, option.value, !option.children)} aria-disabled={option.disabled || undefined} aria-controls={option.children ? `${id}level${at}-${index}` : undefined}>
                  {option.label}
                  {option.children && <svg className="icon cascader-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>}
                </div>
              ))}
              {parent && rows.length === 0 && loadingLabel !== undefined && <div className="cascader-busy"><span className="spinner" aria-hidden="true" />{loadingLabel}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
