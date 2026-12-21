'use client'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { tree, type TreeMessages, type TreeMove } from '@master/ui/behaviors/tree.js'
import { useBehavior } from './use-behavior'

export interface TreeNode {
  label: ReactNode
  /**
   * What the row stands for: what selecting or checking a leaf gives `onValueChange`, and what `onExpand`
   * and `onRename` are called with. A row with neither `href` nor `children` can be selected, and a branch
   * that says `selectable`.
   */
  value?: string
  /**
   * A row that is a link. `current` marks the page that is open. A branch with `href` is a link too: a click on
   * it and Enter follow the link, and only its chevron and the horizontal arrows fold it.
   */
  href?: string
  current?: boolean
  /** The rows under a branch, and whether it starts open. `[]` is a branch whose rows are loaded when it opens. */
  children?: TreeNode[]
  open?: boolean
  /**
   * A branch that is also a row to select, as a folder is a place to open: a click on it, Enter and Space select
   * it as they select a leaf, and only its chevron and the horizontal arrows fold it. A checkbox tree checks a
   * branch instead.
   */
  selectable?: boolean
  /** With `children: []`: the branch is empty, not waiting for rows. It is drawn as a leaf, and takes rows in a movable tree. */
  empty?: boolean
  disabled?: boolean
  /** In a movable tree the row keeps its place: it is not carried, takes no rows, and no sibling crosses it. */
  locked?: boolean
}

/** A move, in the values of the rows: the row, the branch it goes into, null for the top level, and its place there. */
export interface TreeMoved {
  value: string
  parent: string | null
  index: number
  from: { parent: string | null, index: number }
}

interface Shared extends Omit<ComponentProps<'ul'>, 'defaultValue' | 'children' | 'role' | 'ref'> {
  nodes: TreeNode[]
  /**
   * Called with a branch's value each time it opens. A branch with `children: []` is busy until its rows
   * arrive: give it its children in `nodes`.
   */
  onExpand?: (value: string) => void
  /** Makes F2 rename the row in focus; called with the row's value and its new label. Keep the label in `nodes`. */
  onRename?: (value: string, label: string) => void
  /** The accessible name of the rename field. "Rename" and the label by default. */
  renameLabel?: (label: string) => string
  /**
   * Rows are moved among their siblings and into other branches, by a pointer and by the keys. A row takes rows
   * when its node has `children`. React writes the rows, so nothing moves by itself: put the row where `onMove`
   * says in `nodes`, and the tree opens the way to it and gives it focus.
   */
  movable?: boolean
  /**
   * With `movable`: the rows stand in an order you keep, as folders stand by their names, so a move chooses only
   * the branch a row goes into. `onMove` says the end of that branch; put the row where your order puts it there.
   */
  sorted?: boolean
  onMove?: (move: TreeMoved) => void
  /** Refuses a place before it is marked. */
  allow?: (move: TreeMoved) => boolean
  /** What the tree's description says about the keys, in the page's language. */
  moveHint?: string
  /** What the status region says about a move, in the page's language. */
  messages?: TreeMessages
  /** With `checkable`: each leaf holds a hidden field of this name with its value, so a form posts the checked leaves. */
  name?: string
}

interface One extends Shared {
  multiple?: false
  checkable?: false
  /** The value of the selected row, null for none. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
}

interface Several extends Shared {
  /** Any number of rows are selected. */
  multiple: true
  checkable?: false
  /** The values of the selected rows, in the order of the tree. */
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
}

interface Checks extends Shared {
  /** Every row has a check; checking a branch checks the rows under it. */
  checkable: true
  multiple?: false
  /** The values of the checked leaves, in the order of the tree. A branch is not in it: its check says its rows'. */
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (value: string[]) => void
}

export type TreeProps = One | Several | Checks

/** A tree walked and folded with the arrow keys. Name it with `aria-label` or `aria-labelledby`. */
export function Tree({ nodes, value, defaultValue, onValueChange, multiple, checkable, onExpand, onRename, renameLabel, movable, sorted, onMove, allow, moveHint = 'Press Alt+Enter to pick up a row, then the arrow keys to move it', messages, name, className, ...root }: TreeProps) {
  const id = useId()
  const valued = (row: HTMLElement | null) => row?.getAttribute('data-value') ?? null
  const moved = (move: TreeMove): TreeMoved => ({ value: move.value, parent: valued(move.parent), index: move.index, from: { parent: valued(move.from.parent), index: move.from.index } })
  const ref = useBehavior(tree, { rename: Boolean(onRename), renameLabel, movable, sorted, messages, allow: allow && ((move: TreeMove) => allow(moved(move))) }, {
    value,
    defaultValue,
    onValueChange,
    on: {
      // The rows are React's to move: the behavior is told to leave them, and the owner hears where one goes.
      move: (event: Event) => {
        event.preventDefault()
        onMove?.(moved((event as CustomEvent<TreeMove>).detail))
      },
      expand: (event: Event) => onExpand?.((event as CustomEvent<{ value: string }>).detail.value),
      rename: (event: Event) => {
        const { value, label } = (event as CustomEvent<{ value: string, label: string }>).detail
        onRename?.(value, label)
      },
    },
  } as never)
  // The first value's rows are selected or checked in the first render; after that the behavior writes them.
  const [first] = useState(value ?? defaultValue)
  const chosen = [first ?? []].flat() as string[]
  const has = (node: TreeNode) => node.value !== undefined && chosen.includes(node.value)
  /** A leaf says it is selected, and says it is not too in a tree of several; a branch that can be selected always says which. */
  const selected = (node: TreeNode) => checkable || (node.children && !node.selectable) ? undefined : multiple || node.children ? has(node) : has(node) || undefined
  /** A branch says what the rows under it say: all checked, none, or mixed. */
  const checked = (node: TreeNode): 'true' | 'false' | 'mixed' => {
    if (!node.children?.length) return has(node) ? 'true' : 'false'
    const states = node.children.map(checked)
    return states.every(state => state === 'true') ? 'true' : states.every(state => state === 'false') ? 'false' : 'mixed'
  }
  /** A branch with no rows that waits for none: a leaf by what it says, which keeps its list. */
  const bare = (node: TreeNode) => node.children?.length === 0 && node.empty
  const inside = (node: TreeNode) => (
    <>
      {node.children?.length === 0 && !node.empty && <span className="spinner" aria-hidden="true" />}
      {checkable && <span className="tree-check" aria-hidden="true" />}
      <span className="tree-label">{node.label}</span>
      {checkable && name && node.value !== undefined && !node.children?.length && <input type="hidden" name={name} value={node.value} disabled={!has(node)} />}
      {movable && <span className="tree-handle" aria-hidden="true"><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="12" r="1" fill="currentColor" stroke="none" /></svg></span>}
    </>
  )
  const fixed = (node: TreeNode) => (movable && node.locked ? 'false' : undefined)
  const chevron = <svg className="icon tree-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>
  // A row is the node it stands for, not its place: a branch the reader opened stays open when a row is written above it.
  const rows = (list: TreeNode[]): ReactNode => list.map((node, index) => (
    <li role="none" key={node.value ?? index}>
      {node.children
        ? (
            <>
              {node.href
                ? <a className="tree-item tree-toggle" role="treeitem" href={node.href} data-value={node.value} aria-current={node.current ? 'page' : undefined} aria-expanded={bare(node) ? undefined : node.open ?? false} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={fixed(node)}>{chevron}{inside(node)}</a>
                : <div className="tree-item tree-toggle" role="treeitem" data-value={node.value} aria-expanded={bare(node) ? undefined : node.open ?? false} aria-selected={selected(node)} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={fixed(node)}>{chevron}{inside(node)}</div>}
              <ul className="tree-sub" role="group">{rows(node.children)}</ul>
            </>
          )
        : node.href
          ? <a className="tree-item" role="treeitem" href={node.href} data-value={node.value} aria-current={node.current ? 'page' : undefined} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={fixed(node)}>{inside(node)}</a>
          : <div className="tree-item" role="treeitem" data-value={node.value} aria-selected={selected(node)} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={fixed(node)}>{inside(node)}</div>}
    </li>
  ))
  const list = <ul className={className ? `tree ${className}` : 'tree'} role="tree" aria-multiselectable={multiple || checkable || undefined} aria-describedby={movable ? `${id}hint` : undefined} ref={ref} {...root}>{rows(nodes)}</ul>
  if (!movable) return list
  // The keys of a move are said once, as the tree's description; each move is said in the status after it.
  return (
    <>
      {list}
      <span id={`${id}hint`} hidden>{moveHint}</span>
      <span className="tree-status" role="status" />
    </>
  )
}
