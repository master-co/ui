<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'
  import type { TreeMessages } from '@master/ui/behaviors/tree.js'

  export interface TreeNode {
    label: string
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

  export interface TreeProps extends Omit<HTMLAttributes<HTMLUListElement>, 'role' | 'children'> {
    nodes: TreeNode[]
    /** Any number of rows are selected; the value is then the list of them. */
    multiple?: boolean
    /** Every row has a check, and checking a branch checks the rows under it; the value is the list of checked leaves. */
    checkable?: boolean
    /**
     * The value of the selected row, null for none. With `multiple`, the selected rows; with `checkable`, the
     * checked leaves, branches left out; both in the order of the tree. Bind it, or leave it out.
     */
    value?: string | string[] | null
    onValueChange?: (value: string | string[] | null) => void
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
     * when its node has `children`. Svelte writes the rows, so nothing moves by itself: put the row where
     * `onMove` says in `nodes`, and the tree opens the way to it and gives it focus.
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
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { tree, type TreeMove } from '@master/ui/behaviors/tree.js'
  import { behavior } from './behavior.svelte.js'

  let { nodes, multiple, checkable, value = $bindable(), onValueChange, onExpand, onRename, renameLabel, movable, sorted, onMove, allow, moveHint = 'Press Alt+Enter to pick up a row, then the arrow keys to move it', messages, name, class: className, ...root }: TreeProps = $props()
  const id = $props.id()
  const valued = (row: HTMLElement | null) => row?.getAttribute('data-value') ?? null
  const moved = (move: TreeMove): TreeMoved => ({ value: move.value, parent: valued(move.parent), index: move.index, from: { parent: valued(move.from.parent), index: move.from.index } })
  /** A branch with no rows that waits for none: a leaf by what it says, which keeps its list. */
  const bare = (node: TreeNode) => node.children?.length === 0 && node.empty
  // The first value's rows are selected or checked in the first render; after that the behavior writes them. A
  // row written later, from new nodes, is drawn with the value as it is then, which is not read as state.
  const chosen = { values: [untrack(() => value) ?? []].flat() as string[] }
  const has = (node: TreeNode) => node.value !== undefined && chosen.values.includes(node.value)
  /** A leaf says it is selected, and says it is not too in a tree of several; a branch that can be selected always says which. */
  const selected = (node: TreeNode) => checkable || (node.children && !node.selectable) ? undefined : multiple || node.children ? has(node) : has(node) || undefined
  // A leaf's hidden field is the one thing Svelte writes again with the rows around it, so what posts is state.
  let posted = $state.raw(chosen.values)
  /** A branch says what the rows under it say: all checked, none, or mixed. */
  const checked = (node: TreeNode): 'true' | 'false' | 'mixed' => {
    if (!node.children?.length) return has(node) ? 'true' : 'false'
    const states = node.children.map(checked)
    return states.every(state => state === 'true') ? 'true' : states.every(state => state === 'false') ? 'false' : 'mixed'
  }
  const attach = behavior(tree, () => ({ rename: Boolean(onRename), renameLabel, movable, sorted, messages, allow: allow && ((move: TreeMove) => allow(moved(move))) }), {
    value: () => value,
    change: (next) => { posted = chosen.values = [next ?? []].flat(); value = next; onValueChange?.(next) },
    settled: (held) => { posted = chosen.values = [held ?? []].flat() },
    on: {
      // The rows are Svelte's to move: the behavior is told to leave them, and the owner hears where one goes.
      move: (event) => {
        event.preventDefault()
        onMove?.(moved((event as CustomEvent<TreeMove>).detail))
      },
      expand: (event) => onExpand?.((event as CustomEvent<{ value: string }>).detail.value),
      rename: (event) => {
        const { value, label } = (event as CustomEvent<{ value: string, label: string }>).detail
        onRename?.(value, label)
      },
    },
  })
</script>

{#snippet inside(node: TreeNode)}
  {#if node.children?.length === 0 && !node.empty}<span class="spinner" aria-hidden="true"></span>{/if}
  {#if checkable}<span class="tree-check" aria-hidden="true"></span>{/if}
  <span class="tree-label">{node.label}</span>
  {#if checkable && name && node.value !== undefined && !node.children?.length}<input type="hidden" {name} value={node.value} disabled={!posted.includes(node.value)} />{/if}
  {#if movable}<span class="tree-handle" aria-hidden="true"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="12" r="1" fill="currentColor" stroke="none" /></svg></span>{/if}
{/snippet}

{#snippet chevron()}<svg class="icon tree-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" /></svg>{/snippet}

{#snippet rows(list: TreeNode[])}
  <!-- svelte-ignore a11y_role_has_required_aria_props -->
  <!-- A row is the node it stands for, not its place: a branch the reader opened stays open when a row is written above it. -->
  {#each list as node, index (node.value ?? index)}
    <li role="none">
      {#if node.children}
        {#if node.href}
          <a class="tree-item tree-toggle" role="treeitem" href={node.href} data-value={node.value} aria-current={node.current ? 'page' : undefined} aria-expanded={bare(node) ? undefined : node.open ?? false} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={movable && node.locked ? 'false' : undefined}>{@render chevron()}{@render inside(node)}</a>
        {:else}
          <div class="tree-item tree-toggle" role="treeitem" data-value={node.value} aria-expanded={bare(node) ? undefined : node.open ?? false} aria-selected={selected(node)} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={movable && node.locked ? 'false' : undefined}>{@render chevron()}{@render inside(node)}</div>
        {/if}
        <ul class="tree-sub" role="group">{@render rows(node.children)}</ul>
      {:else if node.href}
        <a class="tree-item" role="treeitem" href={node.href} data-value={node.value} aria-current={node.current ? 'page' : undefined} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={movable && node.locked ? 'false' : undefined}>{@render inside(node)}</a>
      {:else}
        <div class="tree-item" role="treeitem" data-value={node.value} aria-selected={selected(node)} aria-checked={checkable ? checked(node) : undefined} aria-disabled={node.disabled || undefined} draggable={movable && node.locked ? 'false' : undefined}>{@render inside(node)}</div>
      {/if}
    </li>
  {/each}
{/snippet}

<!--
  @component
  A tree walked and folded with the arrow keys. Name it with `aria-label` or `aria-labelledby`.
-->
<ul class={['tree', className]} role="tree" aria-multiselectable={multiple || checkable || undefined} aria-describedby={movable ? `${id}hint` : undefined} {@attach attach} {...root}>{@render rows(nodes)}</ul>
<!-- The keys of a move are said once, as the tree's description; each move is said in the status after it. -->
{#if movable}<span id="{id}hint" hidden>{moveHint}</span><span class="tree-status" role="status"></span>{/if}
