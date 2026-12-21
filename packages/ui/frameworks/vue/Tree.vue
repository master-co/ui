<script lang="ts">
export interface TreeNode {
  label: string
  /**
   * What the row stands for: what selecting or checking a leaf gives the model, and what `expand` and
   * `rename` say. A row with neither `href` nor `children` can be selected, and a branch that says
   * `selectable`.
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
</script>

<script setup lang="ts">
import { h, useId, useTemplateRef, type FunctionalComponent, type VNode } from 'vue'
import { tree, type TreeMessages, type TreeMove } from '@master/ui/behaviors/tree.js'
import { useBehavior } from './use-behavior'

defineOptions({ inheritAttrs: false })

const { multiple, checkable, onRename, renameLabel, movable, sorted, allow, moveHint = 'Press Alt+Enter to pick up a row, then the arrow keys to move it', messages, name } = defineProps<{
  nodes: TreeNode[]
  /** Any number of rows are selected; the model is then the list of them. */
  multiple?: boolean
  /** Every row has a check, and checking a branch checks the rows under it; the model is the list of checked leaves. */
  checkable?: boolean
  /**
   * `@rename`: makes F2 rename the row in focus, and hears the row's value and its new label. Keep the label
   * in `nodes`. It is a prop, not an emit, so the tree offers renaming only when it is listened to.
   */
  onRename?: (value: string, label: string) => void
  /** The accessible name of the rename field. "Rename" and the label by default. */
  renameLabel?: (label: string) => string
  /**
   * Rows are moved among their siblings and into other branches, by a pointer and by the keys. A row takes rows
   * when its node has `children`. Vue writes the rows, so nothing moves by itself: put the row where `@move`
   * says in `nodes`, and the tree opens the way to it and gives it focus.
   */
  movable?: boolean
  /**
   * With `movable`: the rows stand in an order you keep, as folders stand by their names, so a move chooses only
   * the branch a row goes into. `@move` says the end of that branch; put the row where your order puts it there.
   */
  sorted?: boolean
  /** Refuses a place before it is marked. */
  allow?: (move: TreeMoved) => boolean
  /** What the tree's description says about the keys, in the page's language. */
  moveHint?: string
  /** What the status region says about a move, in the page's language. */
  messages?: TreeMessages
  /** With `checkable`: each leaf holds a hidden field of this name with its value, so a form posts the checked leaves. */
  name?: string
}>()
/**
 * The value of the selected row, null for none. With `multiple`, the selected rows; with `checkable`, the
 * checked leaves, branches left out; both in the order of the tree: `v-model`.
 */
const model = defineModel<string | string[] | null>()
const emit = defineEmits<{
  /** A branch opened. One with `children: []` is busy until its rows arrive: give it its children in `nodes`. */
  expand: [value: string]
  /** The reader moved a row: where it goes. Put it there in `nodes`. */
  move: [move: TreeMoved]
}>()

/* A tree walked and folded with the arrow keys. Name it with `aria-label` or `aria-labelledby`. */
const root = useTemplateRef<HTMLUListElement>('root')
const id = useId()
const valued = (row: HTMLElement | null) => row?.getAttribute('data-value') ?? null
const moved = (move: TreeMove): TreeMoved => ({ value: move.value, parent: valued(move.parent), index: move.index, from: { parent: valued(move.from.parent), index: move.from.index } })
useBehavior(root, tree, () => ({ rename: Boolean(onRename), renameLabel, movable, sorted, messages, allow: allow && ((move: TreeMove) => allow(moved(move))) }), model, {
  // The rows are Vue's to move: the behavior is told to leave them, and the owner hears where one goes.
  move: (event) => {
    event.preventDefault()
    emit('move', moved((event as CustomEvent<TreeMove>).detail))
  },
  expand: (event) => emit('expand', (event as CustomEvent<{ value: string }>).detail.value),
  rename: (event) => {
    const { value, label } = (event as CustomEvent<{ value: string, label: string }>).detail
    onRename?.(value, label)
  },
})
/** The first value's rows are selected or checked in the first render; after that the behavior writes them. */
const first = model.value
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

/** The chevron a branch's row holds in its column: Master Icons' chevron-right at 16, turned by the stylesheet when the branch is open. */
const chevron = () => h('svg', { 'class': 'icon tree-chevron', 'viewBox': '0 0 16 16', 'fill': 'none', 'stroke': 'currentColor', 'stroke-width': '1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, [h('path', { d: 'M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5' })])
/** The grip of a row that can be moved: Master Icons' grip-vertical at 16. */
const grip = () => h('svg', { 'class': 'icon', 'viewBox': '0 0 16 16', 'fill': 'none', 'stroke': 'currentColor', 'stroke-width': '1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, [[6, 4], [10, 4], [6, 8], [10, 8], [6, 12], [10, 12]].map(([cx, cy]) => h('circle', { cx, cy, r: 1, fill: 'currentColor', stroke: 'none' })))
/** What a row holds: a spinner while its rows are on their way, its check, and its label. */
const inside = (node: TreeNode): VNode[] => [
  ...(node.children?.length === 0 && !node.empty ? [h('span', { 'class': 'spinner', 'aria-hidden': 'true' })] : []),
  ...(checkable ? [h('span', { 'class': 'tree-check', 'aria-hidden': 'true' })] : []),
  h('span', { class: 'tree-label' }, node.label),
  ...(checkable && name && node.value !== undefined && !node.children?.length ? [h('input', { type: 'hidden', name, value: node.value, disabled: !has(node) })] : []),
  ...(movable ? [h('span', { 'class': 'tree-handle', 'aria-hidden': 'true' }, [grip()])] : []),
]
/** A branch with no rows that waits for none: a leaf by what it says, which keeps its list. */
const bare = (node: TreeNode) => node.children?.length === 0 && node.empty
/** The rows of one level, and under each branch the rows of the next. */
const Rows: FunctionalComponent<{ nodes: TreeNode[] }> = ({ nodes }) => nodes.map((node, index) => {
  const state = { 'aria-checked': checkable ? checked(node) : undefined, 'aria-disabled': node.disabled || undefined, 'draggable': movable && node.locked ? 'false' : undefined }
  // A row is the node it stands for, not its place: a branch the reader opened stays open when a row is written above it.
  return h('li', { role: 'none', key: node.value ?? index }, node.children
    ? [
        node.href
          ? h('a', { 'class': 'tree-item tree-toggle', 'role': 'treeitem', 'href': node.href, 'data-value': node.value, 'aria-current': node.current ? 'page' : undefined, 'aria-expanded': bare(node) ? undefined : node.open ?? false, ...state }, [chevron(), ...inside(node)])
          : h('div', { 'class': 'tree-item tree-toggle', 'role': 'treeitem', 'data-value': node.value, 'aria-expanded': bare(node) ? undefined : node.open ?? false, 'aria-selected': selected(node), ...state }, [chevron(), ...inside(node)]),
        h('ul', { class: 'tree-sub', role: 'group' }, h(Rows, { nodes: node.children })),
      ]
    : node.href
      ? h('a', { 'class': 'tree-item', 'role': 'treeitem', 'href': node.href, 'data-value': node.value, 'aria-current': node.current ? 'page' : undefined, ...state }, inside(node))
      : h('div', { 'class': 'tree-item', 'role': 'treeitem', 'data-value': node.value, 'aria-selected': selected(node), ...state }, inside(node)))
})
Rows.props = ['nodes']
</script>

<template>
  <ul class="tree" role="tree" :aria-multiselectable="multiple || checkable || undefined" :aria-describedby="movable ? `${id}-hint` : undefined" ref="root" v-bind="$attrs"><Rows :nodes="nodes" /></ul>
  <!-- The keys of a move are said once, as the tree's description; each move is said in the status after it. -->
  <template v-if="movable"><span :id="`${id}-hint`" hidden>{{ moveHint }}</span><span class="tree-status" role="status"></span></template>
</template>
