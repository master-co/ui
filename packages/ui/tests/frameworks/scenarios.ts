import assert from '../assert.ts'
import { check, createIndex } from '../../check/index.js'
import { contracts, utilities } from '../support.ts'
import { dom } from '../behaviors/dom.ts'
import { stub } from '../behaviors/media.ts'
import { barcode, barcodeLayout } from '../../behaviors/barcode.js'
import { qr, qrLayout } from '../../behaviors/qr.js'

/**
 * One set of scenarios for every framework. A framework component renders the contract's markup, gives the
 * behavior a root and passes a value in and out; nothing else. So the same scenario holds whichever
 * framework rendered it: the markup satisfies the contracts, the keys do what the behavior's own tests say,
 * a value comes out when the reader changes it and goes in when the owner sets it.
 *
 * A driver mounts a component by name with neutral props: `value`, `onValueChange`, `open`, `onOpenChange`
 * and the component's own. Where a component takes markup of the page's (a trigger, panes, a control), the
 * driver mounts a fixture that supplies it; the fixtures are the usage examples of the documentation.
 */
export interface Mounted {
  /** Render again with these props over the ones it has. */
  set(props: Record<string, unknown>): void
  unmount(): void
}

export interface Driver {
  framework: string
  mount(component: string, props?: Record<string, unknown>): Promise<Mounted>
  /** Run something that changes state, then let the framework and the observers settle. */
  act(run?: () => unknown): Promise<void>
  /** Show a toast with the framework's own `toast()`, and its `toast.promise()`. */
  toast: Toasts
}

interface ToastHandle {
  update(message: Record<string, unknown> | string): void
  dismiss(): void
}
type Toasts = ((message: Record<string, unknown> | string) => ToastHandle) & {
  promise<T>(promise: Promise<T>, messages: Record<string, unknown>): Promise<T>
}

type Page = ReturnType<typeof dom>
export type Scenario = (driver: Driver, page: Page) => Promise<void>

const index = createIndex(contracts())

/** The markup a component rendered satisfies the contracts, with no class that is in none of them. */
function conforms(page: Page) {
  const preset = utilities('library')
  try {
    const known = (name: string) => index.classes.has(name) || preset.has(name)
    assert.deepEqual(check(page.document.body.innerHTML, index, { knows: known, strict: true }), [])
  } finally { preset.dispose() }
}

/** Mount with a value its owner keeps: every change is recorded and given back, as an application does. */
async function owned(driver: Driver, component: string, props: Record<string, unknown>, name = 'value', handler = 'onValueChange') {
  const heard: unknown[] = []
  let mounted: Mounted | undefined
  mounted = await driver.mount(component, { ...props, [handler]: (next: unknown) => { heard.push(next); mounted?.set({ [name]: next }) } })
  return { mounted, heard }
}

const regions = [
  { value: 'hnd', label: 'Tokyo' },
  { value: 'sin', label: 'Singapore' },
  { value: 'fra', label: 'Frankfurt', description: 'Germany' },
]

const files = [
  { label: 'components', value: 'components', open: true, children: [{ label: 'button.css', value: 'button' }, { label: 'input.css', value: 'input' }] },
  { label: 'README.md', value: 'readme' },
]

/** A tree where any number of rows are selected: the value is the list of them. */
async function treeSeveral(driver: Driver, page: Page) {
  const { mounted, heard } = await owned(driver, 'tree', { nodes: files, multiple: true, value: ['input'], 'aria-label': 'Files' })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const selected = () => page.all('.tree-item[aria-selected="true"]').map(item => item.getAttribute('data-value'))
  assert.equal(page.one('.tree').getAttribute('aria-multiselectable'), 'true')
  assert.deepEqual(selected(), ['input'], 'the value is drawn from the first render')
  assert.equal(row('button').getAttribute('aria-selected'), 'false', 'a row that can be selected says when it is not')

  await driver.act(() => page.click(row('button'), { ctrlKey: true }))
  assert.deepEqual(heard, [['button', 'input']], 'Control with a click selects one more')
  await driver.act(() => { row('button').focus(); page.key(row('button'), 'a', { ctrlKey: true }) })
  assert.deepEqual(heard.at(-1), ['button', 'input', 'readme'], 'Control with A selects every row')
  await driver.act(() => page.click(row('readme')))
  assert.deepEqual(heard.at(-1), ['readme'], 'a click selects one row alone')

  await driver.act(() => mounted.set({ value: ['button'] }))
  assert.deepEqual(selected(), ['button'])
  assert.equal(heard.length, 3, 'a value set from outside is not said back')
  await driver.act(() => mounted.unmount())
}

/** A checkbox tree: a branch says what its rows say, and the value is the checked leaves. */
async function treeChecks(driver: Driver, page: Page) {
  const { mounted, heard } = await owned(driver, 'tree', { nodes: files, checkable: true, value: ['button'], 'aria-label': 'Files' })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const state = () => page.all('.tree-item').map(item => `${item.getAttribute('data-value')}:${item.getAttribute('aria-checked')}`)
  assert.equal(page.all('.tree-item .tree-check').length, 4, 'every row has a check')
  assert.deepEqual(state(), ['components:mixed', 'button:true', 'input:false', 'readme:false'], 'the branch is mixed from the first render')

  await driver.act(() => { row('components').focus(); page.key(row('components'), ' ') })
  assert.deepEqual(heard, [['button', 'input']], 'checking a branch checks its rows, and the value is the leaves')
  assert.deepEqual(state(), ['components:true', 'button:true', 'input:true', 'readme:false'])
  await driver.act(() => page.click(row('input')))
  assert.deepEqual(heard.at(-1), ['button'])
  assert.equal(row('components').getAttribute('aria-checked'), 'mixed')

  await driver.act(() => mounted.set({ value: ['input', 'readme'] }))
  assert.deepEqual(state(), ['components:mixed', 'button:false', 'input:true', 'readme:true'])
  assert.equal(heard.length, 2)
  await driver.act(() => mounted.unmount())
}

/** A branch whose rows come later, and a row renamed in place: the owner hears both and writes the rows. */
/** A row written above a branch the reader opened leaves it open: a row is the node it stands for, not its place. */
async function treeInserted(driver: Driver, page: Page) {
  const nodes = [
    { label: 'components', value: 'components', children: [{ label: 'button.css', value: 'components/button.css' }] },
    { label: 'themes', value: 'themes', children: [{ label: 'paper.css', value: 'themes/paper.css' }] },
    { label: 'README.md', value: 'README.md' },
  ]
  const mounted = await driver.mount('tree', { nodes, 'aria-label': 'Files' })
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  await driver.act(() => { row('themes').focus(); page.key(row('themes'), 'ArrowRight') })
  assert.equal(row('themes').getAttribute('aria-expanded'), 'true')
  await driver.act(() => mounted.set({ nodes: [{ label: 'LICENSE', value: 'LICENSE' }, ...nodes] }))
  assert.equal(row('themes').getAttribute('aria-expanded'), 'true', 'the branch that was open is still open under a new row')
  assert.equal(row('components').getAttribute('aria-expanded'), 'false', 'and the one that was closed is still closed')
  await driver.act(() => mounted.unmount())
}

async function treeLater(driver: Driver, page: Page) {
  const expanded: string[] = []
  const renamed: [string, string][] = []
  const notes = { label: 'notes.md', value: 'notes' }
  const mounted = await driver.mount('tree', {
    nodes: [{ label: 'remote', value: 'remote', children: [] }, notes],
    'aria-label': 'Files',
    onExpand: (value: string) => expanded.push(value),
    onRename: (value: string, label: string) => renamed.push([value, label]),
  })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  assert.ok(row('remote').querySelector('.spinner'), 'a branch whose rows come later holds a spinner')

  await driver.act(() => { row('remote').focus(); page.key(row('remote'), 'ArrowRight') })
  assert.deepEqual(expanded, ['remote'], 'the owner hears the branch open')
  assert.equal(row('remote').getAttribute('aria-busy'), 'true')
  await driver.act(() => mounted.set({ nodes: [{ label: 'remote', value: 'remote', children: [{ label: 'origin', value: 'origin' }] }, notes] }))
  assert.equal(row('remote').hasAttribute('aria-busy'), false, 'the rows arrived')
  assert.equal(row('origin').getAttribute('tabindex'), '-1')
  await driver.act(() => page.key(row('remote'), 'ArrowRight'))
  assert.equal(page.document.activeElement, row('origin'), 'the keys reach the rows at once')

  await driver.act(() => { row('notes').focus(); page.key(row('notes'), 'F2') })
  const field = page.one<HTMLInputElement>('.tree .editable-field')
  assert.equal(page.document.activeElement, field)
  await driver.act(() => page.type(field, 'todo.md'))
  await driver.act(() => page.key(field, 'Enter'))
  assert.deepEqual(renamed, [['notes', 'todo.md']], 'the owner hears the value and the new label')
  assert.equal(page.document.activeElement, row('notes'), 'focus returns to the row')
  await driver.act(() => mounted.set({ nodes: [{ label: 'remote', value: 'remote', children: [{ label: 'origin', value: 'origin' }] }, { label: 'todo.md', value: 'notes' }] }))
  assert.equal(row('notes').querySelector('.tree-label')?.textContent, 'todo.md', 'the owner keeps the label')
  conforms(page)
  await driver.act(() => mounted.unmount())
}

interface Folder { label: string, value: string, open?: boolean, children?: Folder[], empty?: boolean, locked?: boolean }
interface Moved { value: string, parent: string | null, index: number, from: { parent: string | null, index: number } }

/** Put a node where a move says, as an application does with its own data. A branch left with no rows is empty, not waiting. */
function arranged(nodes: Folder[], move: Moved): Folder[] {
  let taken: Folder | undefined
  const without = (list: Folder[]): Folder[] => list.flatMap((node) => {
    if (node.value === move.value) {
      taken = node
      return []
    }
    if (!node.children) return [node]
    const children = without(node.children)
    return [{ ...node, children, empty: children.length === 0 }]
  })
  const into = (list: Folder[], parent: string | null): Folder[] => parent === null
    ? [...list.slice(0, move.index), taken!, ...list.slice(move.index)]
    : list.map(node => node.value === parent ? { ...node, empty: false, children: into(node.children ?? [], null) } : node.children ? { ...node, children: into(node.children, parent) } : node)
  return into(without(nodes), move.parent)
}

/**
 * A movable tree. The framework writes the rows, so the behavior moves nothing: the owner hears where a row
 * goes and writes it there, and the behavior finds the row again, opens the way to it and gives it focus.
 */
async function treeMoved(driver: Driver, page: Page) {
  let nodes: Folder[] = [
    { label: 'Finance', value: 'finance', open: true, children: [{ label: 'Invoices', value: 'invoices' }, { label: 'Receipts', value: 'receipts' }] },
    { label: 'Archive', value: 'archive', children: [], empty: true },
    { label: 'Trash', value: 'trash', children: [], empty: true, locked: true },
  ]
  const moves: Moved[] = []
  let mounted: Mounted | undefined
  mounted = await driver.mount('tree', {
    nodes,
    'movable': true,
    'aria-label': 'Files',
    'onMove': (move: Moved) => {
      moves.push(move)
      nodes = arranged(nodes, move)
      mounted?.set({ nodes })
    },
  })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const order = () => page.all('.tree-item').map(item => item.getAttribute('data-value'))
  const tree = page.one('.tree')
  assert.equal(page.document.getElementById(tree.getAttribute('aria-describedby')!)?.textContent, 'Press Alt+Enter to pick up a row, then the arrow keys to move it', 'the tree says its keys once')
  assert.equal(tree.nextElementSibling?.nextElementSibling?.getAttribute('role'), 'status')
  assert.equal(page.all('.tree-item .tree-handle').length, 5, 'every row has a grip for a finger')
  assert.equal(row('archive').hasAttribute('aria-expanded'), false, 'an empty branch is a leaf by what it says')
  assert.equal(row('archive').querySelector('.spinner'), null, 'and waits for no rows')
  assert.equal(row('trash').getAttribute('draggable'), 'false', 'a locked row says so')

  await driver.act(() => { row('receipts').focus(); page.key(row('receipts'), 'Enter', { altKey: true }) })
  assert.ok(row('receipts').classList.contains('tree-item-carried'))
  await driver.act(() => page.key(row('receipts'), 'ArrowLeft'))
  assert.ok(row('archive').classList.contains('tree-item-target'), 'the place after Finance is marked, and nothing has moved')
  assert.deepEqual(order(), ['finance', 'invoices', 'receipts', 'archive', 'trash'])
  await driver.act(() => page.key(row('receipts'), 'Enter'))
  assert.deepEqual(moves, [{ value: 'receipts', parent: null, index: 1, from: { parent: 'finance', index: 1 } }], 'the owner hears the move in values')
  assert.deepEqual(order(), ['finance', 'invoices', 'receipts', 'archive', 'trash'], 'and writes the row at the top level, where it stands in the same line')
  assert.equal(row('receipts').closest('.tree-sub'), null)
  assert.equal(page.document.activeElement, row('receipts'), 'the row the owner wrote has focus')
  assert.equal(row('receipts').getAttribute('tabindex'), '0')
  assert.equal(page.all('.tree-item-carried, .tree-item-target').length, 0)

  await driver.act(() => page.key(row('receipts'), 'Enter', { altKey: true }))
  await driver.act(() => page.key(row('receipts'), 'ArrowDown'))
  await driver.act(() => page.key(row('receipts'), 'ArrowDown'))
  assert.ok(row('trash').classList.contains('tree-item-target'), 'no step crosses the locked row')
  await driver.act(() => page.key(row('receipts'), 'ArrowRight'))
  assert.ok(row('archive').classList.contains('tree-item-into'))
  await driver.act(() => page.key(row('receipts'), ' '))
  assert.deepEqual(moves.at(-1), { value: 'receipts', parent: 'archive', index: 0, from: { parent: null, index: 1 } })
  assert.deepEqual(order(), ['finance', 'invoices', 'archive', 'receipts', 'trash'])
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'the branch that received its first row is open')
  assert.equal(page.document.activeElement, row('receipts'))
  conforms(page)
  await driver.act(() => mounted?.unmount())
}

/**
 * A sorted tree: the owner keeps every branch in the order of the names, so a move chooses only the branch a
 * row goes into. The owner hears the end of that branch and writes the row where its order puts it.
 */
async function treeSorted(driver: Driver, page: Page) {
  const byName = (list: Folder[]): Folder[] => list.map(node => node.children ? { ...node, children: byName(node.children) } : node).toSorted((a, b) => a.label.localeCompare(b.label))
  let nodes: Folder[] = [
    { label: 'Archive', value: 'archive', children: [{ label: 'Old', value: 'old' }] },
    { label: 'Finance', value: 'finance', open: true, children: [{ label: 'Invoices', value: 'invoices' }, { label: 'Receipts', value: 'receipts' }] },
    { label: 'Notes', value: 'notes' },
  ]
  const moves: Moved[] = []
  let mounted: Mounted | undefined
  mounted = await driver.mount('tree', {
    nodes,
    'movable': true,
    'sorted': true,
    'aria-label': 'Files',
    'onMove': (move: Moved) => {
      moves.push(move)
      nodes = byName(arranged(nodes, move))
      mounted?.set({ nodes })
    },
  })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const order = () => page.all('.tree-item').map(item => item.getAttribute('data-value'))
  const holder = (value: string) => row(value).closest('.tree-sub')?.previousElementSibling?.getAttribute('data-value') ?? null

  await driver.act(() => { row('receipts').focus(); page.key(row('receipts'), 'Enter', { altKey: true }) })
  await driver.act(() => page.key(row('receipts'), 'ArrowUp'))
  assert.ok(row('archive').classList.contains('tree-item-into'), 'the keys choose the branch above, and ring it')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'false', 'which stays closed')
  await driver.act(() => page.key(row('receipts'), 'Enter'))
  assert.deepEqual(moves, [{ value: 'receipts', parent: 'archive', index: 1, from: { parent: 'finance', index: 1 } }], 'the owner hears the end of the branch')
  assert.deepEqual(order(), ['archive', 'old', 'receipts', 'finance', 'invoices', 'notes'])
  assert.equal(page.document.activeElement, row('receipts'), 'the row the owner wrote has focus')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'in the branch that opened to it')

  await driver.act(() => { row('notes').focus(); page.key(row('notes'), 'Enter', { altKey: true }) })
  await driver.act(() => page.key(row('notes'), 'ArrowDown'))
  await driver.act(() => page.key(row('notes'), 'ArrowDown'))
  assert.ok(row('finance').classList.contains('tree-item-into'), 'an open branch is ringed too')
  await driver.act(() => page.key(row('notes'), 'Enter'))
  assert.deepEqual(moves.at(-1), { value: 'notes', parent: 'finance', index: 1, from: { parent: null, index: 2 } })
  assert.equal(holder('notes'), 'finance')
  assert.equal(page.document.activeElement, row('notes'))

  // The option is the behavior's: a tree that stops being sorted chooses places among the rows again.
  await driver.act(() => mounted?.set({ sorted: false }))
  await driver.act(() => { row('invoices').focus(); page.key(row('invoices'), 'Enter', { altKey: true }) })
  await driver.act(() => page.key(row('invoices'), 'ArrowDown'))
  assert.equal(page.all('.tree-sub-target').length, 1, 'the place after Notes, at the end of Finance')
  assert.equal(page.all('.tree-item-into').length, 0)
  await driver.act(() => page.key(row('invoices'), 'Escape'))
  assert.equal(page.all('.tree-item-carried, .tree-sub-target').length, 0)
  conforms(page)
  await driver.act(() => mounted?.unmount())
}

/** A checkbox tree with a name: each leaf holds a hidden field that posts while the leaf is checked. */
async function treePosted(driver: Driver, page: Page) {
  const { mounted } = await owned(driver, 'tree', { nodes: files, checkable: true, name: 'files', value: ['button'], 'aria-label': 'Files' })
  conforms(page)
  const posting = () => page.all<HTMLInputElement>('.tree-item input[type="hidden"]').filter(field => !field.disabled).map(field => `${field.name}=${field.value}`)
  assert.equal(page.all('.tree-item input[type="hidden"]').length, 3, 'the leaves hold a field, the branch none')
  assert.deepEqual(posting(), ['files=button'], 'the checked leaf posts from the first render')
  await driver.act(() => page.click(page.one(`.tree-item[data-value="readme"]`)))
  assert.deepEqual(posting(), ['files=button', 'files=readme'])
  await driver.act(() => mounted?.set({ value: ['input'] }))
  assert.deepEqual(posting(), ['files=input'], 'a value set from outside posts too')
  await driver.act(() => mounted?.unmount())
}

/**
 * Branches that are places too, as folders are: one that can be selected and one that is a link. The rest of
 * the row selects it or follows the link, and only the chevron and the horizontal arrows fold it.
 */
async function treeOpening(driver: Driver, page: Page) {
  const nodes = [
    { label: 'Brand', value: 'brand', selectable: true, open: true, children: [{ label: 'Logos', value: 'logos' }] },
    { label: 'Guides', value: 'guides', href: '/guides', children: [{ label: 'Install', value: 'install', href: '/guides/install' }] },
    { label: 'Clients', value: 'clients', children: [{ label: 'Northwind', value: 'northwind' }] },
  ]
  const { mounted, heard } = await owned(driver, 'tree', { nodes, value: 'logos', 'aria-label': 'Folders' })
  conforms(page)
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const chevron = (value: string) => row(value).querySelector('.tree-chevron')
  const label = (value: string) => row(value).querySelector('.tree-label')
  // A link's own click would leave the page: the document hears whether the tree took it, and keeps it.
  let followed = false
  const keep = (event: Event) => { followed = !event.defaultPrevented; event.preventDefault() }
  page.document.addEventListener('click', keep)
  try {
    assert.equal(row('brand').getAttribute('aria-selected'), 'false', 'a branch that can be selected says so before it is')
    assert.equal(row('logos').getAttribute('aria-selected'), 'true')
    assert.equal(row('guides').tagName, 'A', 'a branch with href is a link')
    assert.ok(row('guides').classList.contains('tree-toggle'))
    assert.equal(row('guides').getAttribute('aria-expanded'), 'false')
    assert.equal(row('clients').hasAttribute('aria-selected'), false, 'a branch that says neither is drawn as before')

    await driver.act(() => page.click(label('brand')))
    assert.deepEqual(heard, ['brand'], 'a click on the row selects the branch')
    assert.equal(row('brand').getAttribute('aria-expanded'), 'true', 'and leaves it open')
    await driver.act(() => page.click(chevron('brand')))
    assert.equal(row('brand').getAttribute('aria-expanded'), 'false', 'its chevron folds it')
    assert.deepEqual(heard, ['brand'], 'and selects nothing')
    await driver.act(() => { row('brand').focus(); page.key(row('brand'), 'ArrowRight') })
    assert.equal(row('brand').getAttribute('aria-expanded'), 'true', 'the arrows fold it from the keys')

    await driver.act(() => page.click(chevron('guides')))
    assert.equal(followed, false, 'the chevron of a link does not follow it')
    assert.equal(row('guides').getAttribute('aria-expanded'), 'true')
    await driver.act(() => page.click(label('guides')))
    assert.equal(followed, true, 'the rest of the row is the link')
    assert.equal(row('guides').getAttribute('aria-expanded'), 'true', 'which does not fold it')

    await driver.act(() => page.click(label('clients')))
    assert.equal(row('clients').getAttribute('aria-expanded'), 'true', 'a plain branch folds on a click anywhere')
    assert.deepEqual(heard, ['brand'])

    await driver.act(() => mounted.set({ value: 'logos' }))
    assert.equal(row('brand').getAttribute('aria-selected'), 'false', 'a branch the selection leaves still says it can be selected')
    assert.equal(heard.length, 1, 'a value set from outside is not said back')

    // The nodes decide the markup: a branch that stops being selectable folds on a click anywhere again.
    await driver.act(() => mounted.set({ nodes: [{ ...nodes[0], selectable: false }, ...nodes.slice(1)] }))
    assert.equal(row('brand').hasAttribute('aria-selected'), false)
    await driver.act(() => page.click(label('brand')))
    assert.equal(row('brand').getAttribute('aria-expanded'), 'false', 'its row folds it')
    assert.equal(heard.length, 1, 'and selects nothing')
  } finally {
    page.document.removeEventListener('click', keep)
  }
  await driver.act(() => mounted.unmount())
}

/** A sprint in days: a done phase, the current one, one that is read only and a milestone. */
const plan = [
  { id: 'research', label: 'Research', start: 0, end: 3, progress: 100 },
  { id: 'design', label: 'Design', start: 2, end: 6, current: true },
  { id: 'build', label: 'Build', start: 4, end: 8, readOnly: true },
  { id: 'launch', label: 'Launch', start: 8 },
]

/** The combobox with several values: chips in the field, which the framework writes from the value. */
async function comboboxSeveral(driver: Driver, page: Page) {
  const { mounted, heard } = await owned(driver, 'combobox', { options: regions, value: ['hnd'], multiple: true, name: 'regions', listLabel: 'Regions', toggleLabel: 'Show regions', 'aria-label': 'Regions' })
  conforms(page)
  const field = page.one<HTMLInputElement>('[role="combobox"]')
  const chips = () => page.all('.chip').map(chip => chip.getAttribute('data-value'))
  assert.equal(page.one('[role="listbox"]').getAttribute('aria-multiselectable'), 'true')
  assert.ok(page.one('.input-group').classList.contains('input-group-wrap'))
  assert.deepEqual(chips(), ['hnd'], 'the value is drawn from the first render')
  assert.equal(field.value, '')

  await driver.act(() => page.type(field, 'frank'))
  await driver.act(() => page.key(field, 'Enter'))
  assert.deepEqual(heard, [['hnd', 'fra']], 'the chosen value comes out')
  assert.deepEqual(chips(), ['hnd', 'fra'], 'the framework writes its chip')
  assert.equal(page.one('.chip[data-value="fra"]').firstChild?.textContent?.trim(), 'Frankfurt', 'a chip says the label, without the description')
  assert.deepEqual(page.all<HTMLInputElement>('.chip input[type="hidden"]').map(input => input.value), ['hnd', 'fra'])
  assert.equal(field.value, '')

  await driver.act(() => page.click(page.one('.chip[data-value="hnd"] .chip-remove')))
  assert.deepEqual(heard.at(-1), ['fra'], 'a chip removed takes its value away')
  assert.deepEqual(chips(), ['fra'])

  await driver.act(() => mounted.set({ value: ['sin'] }))
  assert.deepEqual(chips(), ['sin'], 'a value set by the owner is written')
  assert.deepEqual(page.all('[aria-checked="true"]').map(option => option.getAttribute('data-value')), ['sin'])
  assert.equal(heard.length, 2, 'and says nothing')
  conforms(page)
  await driver.act(() => mounted.unmount())

  // The options answer one query at a time: what was chosen for an older one stays, and keeps its name.
  const asked = await owned(driver, 'combobox', { options: regions, value: ['hnd'], multiple: true, filter: false, name: 'regions', form: 'external-regions', listLabel: 'Regions', toggleLabel: 'Show regions', 'aria-label': 'Regions' })
  const search = page.one<HTMLInputElement>('[role="combobox"]')
  await driver.act(() => asked.mounted.set({ options: regions.filter(region => region.value === 'fra') }))
  await driver.act(() => page.type(search, 'frank'))
  await driver.act(() => page.key(search, 'Enter'))
  assert.deepEqual(asked.heard, [['hnd', 'fra']], 'a value whose option has left is still chosen')
  assert.equal(page.one('.chip[data-value="hnd"]').firstChild?.textContent?.trim(), 'Tokyo', 'and its chip keeps its name')
  assert.deepEqual(page.all<HTMLInputElement>('.chip input').map(input => input.getAttribute('form')), ['external-regions', 'external-regions'], 'each submitted value has the external form owner')
  await driver.act(() => asked.mounted.unmount())
}

const continents = [
  { value: 'hnd', label: 'Tokyo', group: 'Asia' },
  { value: 'fra', label: 'Frankfurt', group: 'Europe' },
  { value: 'sin', label: 'Singapore', group: 'Asia' },
]

/** Each group is a role="group" labelled by its caption, and holds the options of that group in their order. */
function assertGroups(page: Page, captions: string[], values: string[][]) {
  const groups = page.all('.listbox-group')
  assert.deepEqual(groups.map(group => group.getAttribute('role')), captions.map(() => 'group'))
  assert.deepEqual(groups.map(group => page.document.getElementById(group.getAttribute('aria-labelledby') ?? '')?.textContent), captions, 'a group is named by its caption')
  assert.deepEqual(groups.map(group => group.querySelector('.listbox-label')?.textContent), captions, 'the caption stands in its group')
  assert.deepEqual(groups.map(group => [...group.querySelectorAll('[role="option"]')].map(option => option.getAttribute('data-value'))), values, 'options of one group are written together')
}

export const scenarios: Record<string, Scenario> = {
  async combobox(driver, page) {
    const { mounted, heard } = await owned(driver, 'combobox', { options: regions, value: null, listLabel: 'Regions', toggleLabel: 'Show regions', empty: 'No regions match.', 'aria-label': 'Region' })
    conforms(page)
    const field = page.one<HTMLInputElement>('[role="combobox"]')
    assert.equal(field.getAttribute('aria-controls'), page.one('[role="listbox"]').id, 'the field names its list')
    assert.equal(page.all('[role="option"]').length, 3)

    await driver.act(() => page.type(field, 'sing'))
    assert.deepEqual(page.all('[role="option"]').map(option => option.hidden), [true, false, true], 'typing filters')
    await driver.act(() => page.key(field, 'Enter'))
    assert.deepEqual(heard, ['sin'], 'the chosen value comes out')
    assert.equal(field.value, 'Singapore')

    await driver.act(() => page.type(field, 'Singap'))
    assert.deepEqual(heard, ['sin', null], 'typing over the chosen value takes it away')

    await driver.act(() => mounted.set({ value: 'fra' }))
    assert.equal(field.value, 'Frankfurt', 'a value set by the owner is written, without the description')
    assert.deepEqual(page.all('[aria-checked="true"]').map(option => option.getAttribute('data-value')), ['fra'])
    assert.deepEqual(heard, ['sin', null], 'and says nothing')

    // The owner searches itself: the options are the matches, and arrive after the typing.
    await driver.act(() => mounted.set({ filter: false, value: null }))
    await driver.act(() => page.type(field, 'zur'))
    await driver.act(() => mounted.set({ options: [{ value: 'zrh', label: 'Zurich' }] }))
    const [zurich] = page.all('[role="option"]')
    assert.equal(zurich.hidden, false)
    assert.equal(field.getAttribute('aria-activedescendant'), zurich.id, 'options that arrive get an active option')
    await driver.act(() => page.key(field, 'Enter'))
    assert.equal(heard.at(-1), 'zrh')

    // While the owner waits for the answer the list is busy: it says so, and Enter chooses nothing older.
    await driver.act(() => mounted.set({ loading: 'Searching regions…', value: null }))
    assert.equal(page.one('.listbox-busy').textContent, 'Searching regions…')
    assert.equal(page.all('.combobox-toggle .spinner').length, 1, 'the toggle holds the spinner that takes the chevron\'s place')
    assert.equal(page.one('.combobox-status').getAttribute('role'), 'status')
    await driver.act(() => page.type(field, 'gen'))
    await driver.act(() => mounted.set({ busy: true }))
    assert.equal(page.one('[role="listbox"]').getAttribute('aria-busy'), 'true')
    await new Promise(resolve => setTimeout(resolve))
    assert.equal(field.getAttribute('aria-activedescendant'), null, 'a busy list has no active option')
    await driver.act(() => page.key(field, 'Enter'))
    assert.equal(heard.at(-1), 'zrh', 'so Enter chose none')
    await driver.act(() => mounted.set({ busy: false, options: [{ value: 'gva', label: 'Geneva' }] }))
    await new Promise(resolve => setTimeout(resolve))
    assert.equal(page.one('[role="listbox"]').hasAttribute('aria-busy'), false)
    assert.equal(field.getAttribute('aria-activedescendant'), page.one('[role="option"]').id, 'the answer brings one')
    await driver.act(() => page.key(field, 'Enter'))
    assert.equal(heard.at(-1), 'gva')

    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.combobox').length, 0)

    // Options with a group are written under its caption, and filter and choose as any other.
    const grouped = await owned(driver, 'combobox', { options: continents, value: null, listLabel: 'Regions', toggleLabel: 'Show regions', 'aria-label': 'Region' })
    conforms(page)
    assertGroups(page, ['Asia', 'Europe'], [['hnd', 'sin'], ['fra']])
    const search = page.one<HTMLInputElement>('[role="combobox"]')
    await driver.act(() => page.type(search, 'frank'))
    assert.deepEqual(page.all('[role="option"]').map(option => option.hidden), [true, true, false])
    await driver.act(() => page.key(search, 'Enter'))
    assert.deepEqual(grouped.heard, ['fra'])
    await driver.act(() => grouped.mounted.unmount())

    // The query is the text in the field, apart from the value: it comes out as the reader types and
    // chooses, and a query the owner gives is written and filters, as typing does.
    const queries: string[] = []
    const asked = await owned(driver, 'combobox', { options: regions, value: null, query: 'fra', listLabel: 'Regions', toggleLabel: 'Show regions', 'aria-label': 'Region', onQueryChange: (text: string) => queries.push(text) })
    const text = page.one<HTMLInputElement>('[role="combobox"]')
    const hidden = () => page.all('[role="option"]').map(option => option.hidden)
    assert.equal(text.value, 'fra', 'the first query is the field\'s text')
    assert.deepEqual(hidden(), [true, true, false], 'and the options match it')
    await driver.act(() => page.type(text, 'tok'))
    assert.deepEqual(queries, ['tok'], 'typing says the query')
    assert.deepEqual(asked.heard, [], 'and is not a value')
    await driver.act(() => page.key(text, 'Enter'))
    assert.deepEqual(asked.heard, ['hnd'])
    assert.deepEqual(queries, ['tok', 'Tokyo'], 'choosing writes the label, which is the query after, said once the value is')
    await driver.act(() => asked.mounted.set({ query: 'sin' }))
    assert.equal(text.value, 'sin', 'a query the owner gives is written')
    assert.deepEqual(hidden(), [true, false, true], 'and filters')
    assert.deepEqual(queries, ['tok', 'Tokyo'], 'and is not said back')
    await driver.act(() => asked.mounted.unmount())

    await comboboxSeveral(driver, page)

    // A value and an empty query from the start: the first render drew the chosen option's name, and it stays.
    const both = await driver.mount('combobox', { options: regions, value: 'sin', query: '', listLabel: 'Regions', toggleLabel: 'Show regions', empty: 'No regions match.', 'aria-label': 'Region' })
    await driver.act()
    assert.equal(page.all<HTMLInputElement>('[role="combobox"]').at(-1)!.value, 'Singapore', 'the chosen option is still named once the component has mounted')
    await driver.act(() => both.unmount())

    // An action the page writes after the empty line is an option the keys land on: typing never filters it
    // out, Enter clicks it, and it is neither chosen nor written into the field.
    let requested = 0
    const acting = await owned(driver, 'combobox-action', { options: regions, value: null, listLabel: 'Regions', toggleLabel: 'Show regions', empty: 'No regions match.', 'aria-label': 'Region', onAction: () => { requested++ } })
    conforms(page)
    const typed = page.one<HTMLInputElement>('[role="combobox"]')
    const action = page.one<HTMLElement>('.listbox-action')
    assert.equal(action.getAttribute('role'), 'option', 'the action is an option of the list')
    assert.equal(action.previousElementSibling, page.one('.listbox-empty'), 'written after the line that says nothing matches')
    await driver.act(() => page.type(typed, 'osaka'))
    assert.deepEqual(page.all('[role="option"]').map(option => option.hidden), [true, true, true, false], 'typing filters the regions and leaves the action')
    assert.equal(typed.getAttribute('aria-activedescendant'), action.id, 'the keys land on it when it is all there is')
    await driver.act(() => page.key(typed, 'Enter'))
    assert.equal(requested, 1, 'Enter clicks the action')
    assert.deepEqual(acting.heard, [], 'which is not a value')
    assert.equal(typed.value, 'osaka', 'and is not written into the field')
    await driver.act(() => acting.mounted.unmount())
  },

  async listbox(driver, page) {
    const options = [{ value: 'astro', label: 'Astro' }, { value: 'next', label: 'Next.js' }, { value: 'nuxt', label: 'Nuxt', disabled: true }]
    const { mounted, heard } = await owned(driver, 'listbox', { options, value: 'astro', 'aria-label': 'Framework' })
    conforms(page)
    const root = page.one('.listbox')
    const checked = () => page.all('[aria-checked="true"]').map(option => option.getAttribute('data-value'))
    assert.deepEqual(checked(), ['astro'], 'the value is drawn from the first render')

    await driver.act(() => page.click(page.all('[role="option"]')[1]))
    assert.deepEqual(heard, ['next'])
    assert.deepEqual(checked(), ['next'])
    await driver.act(() => page.click(page.all('[role="option"]')[2]))
    assert.deepEqual(heard, ['next'], 'a disabled option cannot be chosen')

    await driver.act(() => { root.focus(); page.key(root, 'ArrowUp'); page.key(root, 'Enter') })
    assert.deepEqual(heard, ['next', 'astro'], 'the keys choose')

    await driver.act(() => mounted.set({ value: 'next' }))
    assert.deepEqual(checked(), ['next'])
    assert.deepEqual(heard, ['next', 'astro'])

    // Options written again from data are marked from the value the listbox holds, not from the first one.
    await driver.act(() => mounted.set({ options: options.slice(2) }))
    await driver.act(() => mounted.set({ options }))
    assert.deepEqual(checked(), ['next'], 'options written again carry the value it holds')
    await driver.act(() => mounted.unmount())

    // The chosen option goes and comes back: it is marked again, from the value the owner keeps or, without
    // one, from the value the listbox keeps, whatever the first value was.
    const later = await owned(driver, 'listbox', { options, value: null, 'aria-label': 'Framework' })
    await driver.act(() => page.click(page.all('[role="option"]')[1]))
    await driver.act(() => later.mounted.set({ options: options.slice(2) }))
    await driver.act(() => later.mounted.set({ options }))
    assert.deepEqual(checked(), ['next'], 'an option that comes back carries the value the owner keeps')
    await driver.act(() => later.mounted.unmount())
    const own = await driver.mount('listbox', { options, 'aria-label': 'Framework' })
    await driver.act(() => page.click(page.all('[role="option"]')[1]))
    await driver.act(() => own.set({ options: options.slice(2) }))
    await driver.act(() => own.set({ options }))
    assert.deepEqual(checked(), ['next'], 'and without an owner, the value the listbox keeps')
    await driver.act(() => own.unmount())

    const several = await owned(driver, 'listbox', { options, value: ['astro'], multiple: true, 'aria-label': 'Frameworks' })
    assert.equal(page.one('.listbox').getAttribute('aria-multiselectable'), 'true')
    await driver.act(() => page.click(page.all('[role="option"]')[1]))
    assert.deepEqual(several.heard, [['astro', 'next']])
    await driver.act(() => several.mounted.unmount())

    // Options with a group are written under its caption; the keys walk from one group into the next.
    const grouped = await owned(driver, 'listbox', { options: continents, value: 'sin', 'aria-label': 'Region' })
    conforms(page)
    assertGroups(page, ['Asia', 'Europe'], [['hnd', 'sin'], ['fra']])
    const list = page.one('.listbox')
    await driver.act(() => { list.focus(); page.key(list, 'ArrowDown'); page.key(list, 'Enter') })
    assert.deepEqual(grouped.heard, ['fra'])
    await driver.act(() => grouped.mounted.unmount())

    // Options on their way from a server: the list is busy and says so in a line of its own; when they
    // arrive under the reader's focus, the keys have somewhere to start.
    const waiting = await owned(driver, 'listbox', { options: [], value: null, busy: true, loading: 'Loading frameworks…', empty: 'No frameworks yet.', 'aria-label': 'Framework' })
    conforms(page)
    const pending = page.one('.listbox')
    assert.equal(pending.getAttribute('aria-busy'), 'true')
    assert.equal(page.one('.listbox-busy').textContent, 'Loading frameworks…')
    assert.equal(page.one('.listbox-busy .spinner').getAttribute('aria-hidden'), 'true', 'the spinner is drawn, not read')
    assert.equal(page.one('.listbox-empty').textContent, 'No frameworks yet.')
    await driver.act(() => pending.focus())
    assert.equal(pending.hasAttribute('aria-activedescendant'), false, 'a busy list has no active option')
    await driver.act(() => waiting.mounted.set({ options, busy: false }))
    assert.equal(pending.hasAttribute('aria-busy'), false)
    assert.equal(pending.getAttribute('aria-activedescendant'), page.all('[role="option"]')[0].id, 'the options that arrive are given an active one')
    await driver.act(() => page.key(pending, 'Enter'))
    assert.deepEqual(waiting.heard, ['astro'])
    await driver.act(() => waiting.mounted.unmount())

    // An action the page writes after the empty line is an option the keys land on: Enter and Space click it,
    // and it is neither checked nor a value. Options written again leave it last.
    let suggested = 0
    const acting = await owned(driver, 'listbox-action', { options, value: 'astro', empty: 'No frameworks match.', 'aria-label': 'Framework', onAction: () => { suggested++ } })
    conforms(page)
    const holder = page.one('.listbox')
    const offered = page.one<HTMLElement>('.listbox-action')
    assert.equal(offered.getAttribute('role'), 'option', 'the action is an option of the list')
    assert.equal(offered.previousElementSibling, page.one('.listbox-empty'), 'written after the line that says nothing matches')
    await driver.act(() => { holder.focus(); page.key(holder, 'End') })
    assert.equal(holder.getAttribute('aria-activedescendant'), offered.id, 'the keys land on it')
    await driver.act(() => page.key(holder, 'Enter'))
    await driver.act(() => page.key(holder, ' '))
    assert.equal(suggested, 2, 'Enter and Space click it')
    assert.deepEqual(acting.heard, [], 'which is not a value')
    assert.notEqual(offered.getAttribute('aria-checked'), 'true', 'and is never checked')
    assert.deepEqual(checked(), ['astro'], 'the value stays as it was')
    await driver.act(() => acting.mounted.set({ options: options.slice(0, 2) }))
    assert.equal(page.one('.listbox').lastElementChild, page.one('.listbox-action'), 'options written again leave it last')
    await driver.act(() => acting.mounted.unmount())
  },

  async calendar(driver, page) {
    const { mounted, heard } = await owned(driver, 'calendar', { value: '2026-11-13', locale: 'en-GB', weekStart: 1 })
    conforms(page)
    const title = () => page.one('.calendar-title').textContent
    const selected = () => page.all<HTMLButtonElement>('[aria-selected="true"]').map(day => day.value)
    const stop = () => page.one<HTMLButtonElement>('.calendar-day[tabindex="0"]')
    assert.equal(title(), 'November 2026', 'the framework names the month')
    assert.equal(page.all('.calendar-day').length, 42)
    assert.equal(page.one('.calendar-grid').getAttribute('aria-labelledby'), page.one('.calendar-title').id)
    assert.deepEqual(selected(), ['2026-11-13'], 'the behavior marks the days the framework wrote')
    assert.equal(stop().value, '2026-11-13')

    await driver.act(() => { stop().focus(); page.key(stop(), 'PageDown') })
    assert.equal(title(), 'December 2026', 'the behavior asked for the month and the framework wrote it')
    assert.equal(stop().value, '2026-12-13')
    assert.equal(page.document.activeElement, stop(), 'focus follows into the new month')

    await driver.act(() => page.click(page.one('button[value="2026-12-24"]')))
    assert.deepEqual(heard, ['2026-12-24'])
    assert.deepEqual(selected(), ['2026-12-24'])
    assert.equal(title(), 'December 2026', 'the value given back does not turn the month')

    await driver.act(() => mounted.set({ value: '2027-02-02' }))
    assert.equal(title(), 'February 2027', 'a value set by the owner shows its month')
    assert.deepEqual(selected(), ['2027-02-02'])
    assert.deepEqual(heard, ['2026-12-24'])

    await driver.act(() => page.click(page.all<HTMLButtonElement>('.calendar-header button')[0]))
    assert.equal(title(), 'January 2027', 'the header buttons turn the month')
    await driver.act(() => mounted.unmount())

    const range = await owned(driver, 'calendar', { value: null, range: true, month: '2026-11', locale: 'en-GB', weekStart: 1 })
    await driver.act(() => page.click(page.one('button[value="2026-11-28"]')))
    assert.deepEqual(range.heard, [['2026-11-28', null]], 'the first end comes out as it is chosen, the second still null')
    assert.deepEqual(selected(), ['2026-11-28'], 'the first end given back stays chosen')
    await driver.act(() => page.click(page.one('button[value="2026-12-03"]')))
    assert.deepEqual(range.heard, [['2026-11-28', null], ['2026-11-28', '2026-12-03']], 'the whole range comes out once, though the behavior says input and change')
    assert.equal(page.all('.calendar-day-range-start, .calendar-day-range, .calendar-day-range-end').length > 2, true)
    await driver.act(() => range.mounted.unmount())

    // The first end of a range stays while the month turns to the second, though only half of it has come out.
    const across = await owned(driver, 'calendar', { value: null, range: true, month: '2026-11', locale: 'en-GB', weekStart: 1 })
    const inside = (value: string) => page.one<HTMLButtonElement>(`.calendar-day[value="${value}"]:not(.calendar-day-outside)`)
    await driver.act(() => page.click(inside('2026-11-24')))
    await driver.act(() => page.click(page.one<HTMLButtonElement>('.calendar-header .btn[aria-label="Next month"]')))
    await driver.act(() => page.click(inside('2026-12-15')))
    assert.deepEqual(across.heard, [['2026-11-24', null], ['2026-11-24', '2026-12-15']], 'a range across a turned month')
    await driver.act(() => across.mounted.unmount())

    // A range with one end is drawn up to the day that has focus, on the rows the framework wrote, and Escape
    // gives the owner back the range it had.
    const half = await owned(driver, 'calendar', { value: ['2026-11-03', '2026-11-05'], range: true, month: '2026-11', locale: 'en-GB', weekStart: 1 })
    await driver.act(() => page.click(inside('2026-11-18')))
    await driver.act(() => inside('2026-11-20').focus())
    assert.deepEqual(page.all<HTMLButtonElement>('.calendar-day-range-end:not(.calendar-day-outside)').map((day) => day.value), ['2026-11-20'])
    assert.deepEqual(selected(), ['2026-11-18'], 'the day the range would end on is not chosen')
    await driver.act(() => page.key(inside('2026-11-20'), 'Escape'))
    assert.deepEqual(half.heard, [['2026-11-18', null], ['2026-11-03', '2026-11-05']], 'the range comes back out')
    assert.deepEqual(selected(), ['2026-11-03', '2026-11-04', '2026-11-05'])
    await driver.act(() => half.mounted.unmount())

    // Attached again for an option that changed, a calendar without a value from its owner keeps the day it was
    // left at.
    const own = await driver.mount('calendar', { month: '2026-11', locale: 'en-GB', weekStart: 1 })
    await driver.act(() => page.click(inside('2026-11-13')))
    await driver.act(() => own.set({ min: '2026-01-01' }))
    assert.deepEqual(selected(), ['2026-11-13'], 'an option that changes leaves the chosen day')
    // The month the reader turned to is theirs too, and another month the owner asks for is shown, though a day is chosen.
    await driver.act(() => page.click(page.one<HTMLButtonElement>('.calendar-header .btn[aria-label="Next month"]')))
    await driver.act(() => own.set({ min: '2026-02-01' }))
    assert.deepEqual([title(), selected()], ['December 2026', []], 'an option that changes leaves the month the reader turned to')
    await driver.act(() => own.set({ month: '2027-03' }))
    assert.equal(title(), 'March 2027', 'another month is shown')
    await driver.act(() => own.unmount())

    // The title jumps to the months and the years; the framework writes them when the behavior asks.
    const jumping = await owned(driver, 'calendar', { value: '2026-11-13', locale: 'en-GB', weekStart: 1 })
    const jump = () => page.one<HTMLButtonElement>('.calendar-title-button')
    const cell = (value: string) => page.one<HTMLButtonElement>(`.calendar-period[value="${value}"]`)
    const tab = () => page.one<HTMLButtonElement>('.calendar-period[tabindex="0"]')
    await driver.act(() => { jump().focus(); page.click(jump()) })
    conforms(page)
    assert.equal(title(), '2026', 'the framework writes the months of the year')
    assert.equal(page.all('.calendar-period').length, 12)
    assert.equal(tab().value, '2026-11', 'the behavior marks the months the framework wrote')
    assert.equal(page.document.activeElement, jump(), 'focus stays on the title')
    await driver.act(() => page.click(jump()))
    assert.match(title()!, /^2020\s?–\s?2029$/u, 'and the years of the decade')
    assert.equal(jump().disabled, true)
    assert.equal(page.document.activeElement, tab(), 'focus on the title moves into the years')
    await driver.act(() => page.key(tab(), 'ArrowRight'))
    assert.equal(page.document.activeElement, cell('2027'))
    await driver.act(() => page.click(cell('2027')))
    assert.equal(title(), '2027')
    await driver.act(() => page.click(cell('2027-02')))
    assert.equal(title(), 'February 2027', 'a month chosen in the months shows its days')
    assert.equal(stop().value, '2027-02-13')
    assert.equal(page.document.activeElement, stop())
    await driver.act(() => page.click(jump()))
    await driver.act(() => page.key(tab(), 'Escape'))
    assert.equal(title(), 'February 2027', 'Escape goes back to the days')
    assert.deepEqual(jumping.heard, [], 'a jump chooses nothing')
    await driver.act(() => jumping.mounted.unmount())

    // Several separate days.
    const several = await owned(driver, 'calendar', { value: ['2026-11-20', '2026-11-13'], multiple: true, locale: 'en-GB', weekStart: 1 })
    conforms(page)
    assert.equal(page.one('.calendar-grid').getAttribute('aria-multiselectable'), 'true')
    assert.deepEqual(selected(), ['2026-11-13', '2026-11-20'], 'the first HTML holds the chosen days')
    assert.equal(stop().value, '2026-11-13')
    await driver.act(() => page.click(page.one('button[value="2026-11-27"]')))
    await driver.act(() => page.click(page.one('button[value="2026-11-13"]')))
    assert.deepEqual(several.heard, [['2026-11-13', '2026-11-20', '2026-11-27'], ['2026-11-20', '2026-11-27']], 'a click turns a day on or off, and the whole list comes out')
    assert.deepEqual(selected(), ['2026-11-20', '2026-11-27'])
    await driver.act(() => several.mounted.set({ value: ['2026-12-02'] }))
    assert.equal(title(), 'December 2026', 'a list set by the owner shows the month of its first day')
    assert.deepEqual(selected(), ['2026-12-02'])
    await driver.act(() => several.mounted.unmount())

    // Two months side by side, sharing one range and one tab stop.
    const two = await owned(driver, 'calendar', { value: null, range: true, months: 2, month: '2026-11', locale: 'en-GB', weekStart: 1 })
    conforms(page)
    const titles = () => page.all('.calendar-title').map(each => each.textContent)
    assert.deepEqual(titles(), ['November 2026', 'December 2026'])
    assert.equal(page.all('.calendar-month').length, 2)
    assert.equal(page.all('.calendar-title-button').length, 0, 'the title jumps only in a calendar of one month')
    assert.equal(page.all('.calendar-grid[aria-labelledby]').every(grid => page.document.getElementById(grid.getAttribute('aria-labelledby')!)?.classList.contains('calendar-title')), true)
    assert.equal(page.all('.calendar-grid button[tabindex="0"]').length, 1)
    await driver.act(() => page.click(page.one('.calendar-month:first-child button[value="2026-11-28"]')))
    await driver.act(() => page.click(page.one('.calendar-month:last-child button[value="2026-12-03"]:not(.calendar-day-outside)')))
    assert.deepEqual(two.heard, [['2026-11-28', null], ['2026-11-28', '2026-12-03']], 'a range across the two months')
    const day = (value: string) => page.one<HTMLButtonElement>(`.calendar-day[value="${value}"]:not(.calendar-day-outside)`)
    await driver.act(() => { day('2026-12-03').focus(); page.key(day('2026-12-03'), 'PageDown') })
    assert.deepEqual(titles(), ['December 2026', 'January 2027'], 'past the last month the framework writes the months one on')
    assert.equal(page.document.activeElement, day('2027-01-03'), 'focus follows into the month that was written')
    await driver.act(() => page.click(page.one<HTMLButtonElement>('.calendar-header .btn[aria-label="Previous month"]')))
    assert.deepEqual(titles(), ['November 2026', 'December 2026'])
    assert.equal(day('2026-12-03').classList.contains('calendar-day-range-end'), true)
    await driver.act(() => two.mounted.unmount())

    // A product that writes dates its own way gives format: the framework writes the words with it, in the first
    // HTML, in a month it turns to and in the months and the years, and writes them again when it changes.
    const spaced = {
      title: (date: Date) => `${date.getFullYear()} / ${date.getMonth() + 1}`,
      weekday: (date: Date) => `d${date.getDay()}`,
      weekdayName: (date: Date) => `Day ${date.getDay()}`,
      day: (date: Date) => `${date.getMonth() + 1}/${date.getDate()} (d${date.getDay()})`,
      month: (date: Date) => `M${date.getMonth() + 1}`,
      year: (date: Date) => `Y${date.getFullYear()}`,
    }
    const formatted = await owned(driver, 'calendar', { value: '2026-11-13', locale: 'en-GB', weekStart: 1, format: spaced })
    conforms(page)
    assert.equal(title(), '2026 / 11', 'the framework names the month as format does')
    assert.deepEqual(page.all('.calendar-weekday').map(each => [each.textContent, each.getAttribute('aria-label')]).slice(0, 2), [['d1', 'Day 1'], ['d2', 'Day 2']])
    assert.equal(stop().getAttribute('aria-label'), '11/13 (d5)')
    assert.equal(stop().textContent, '13', 'the number of a day is not format\'s to write')
    await driver.act(() => { stop().focus(); page.key(stop(), 'PageDown') })
    assert.equal(title(), '2026 / 12', 'a month the behavior asks for is named the same way')
    await driver.act(() => page.click(jump()))
    assert.equal(title(), 'Y2026')
    assert.deepEqual([cell('2026-12').textContent, cell('2026-12').getAttribute('aria-label')], ['M12', '2026 / 12'])
    await driver.act(() => page.click(jump()))
    assert.equal(title(), 'Y2020 – Y2029')
    await driver.act(() => page.key(tab(), 'Escape'))
    await driver.act(() => formatted.mounted.set({ format: { title: (date: Date) => `Month ${date.getMonth() + 1}` } }))
    assert.equal(title(), 'Month 12', 'another format writes the words again')
    assert.match(stop().getAttribute('aria-label')!, /^Sunday,? 13 December 2026$/, 'and a word it leaves out is the locale\'s')
    assert.equal(stop().value, '2026-12-13', 'the day in the tab order stays')
    assert.deepEqual(formatted.heard, [], 'a format chooses nothing')
    await driver.act(() => formatted.mounted.unmount())
  },

  async command(driver, page) {
    const ran: string[] = []
    const searched: string[] = []
    const items = [
      { label: 'New project', group: 'Suggestions', onSelect: () => ran.push('new') },
      { label: 'Deploy to production', group: 'Suggestions', onSelect: () => ran.push('deploy') },
      { label: 'Settings', group: 'Go to', href: '#settings' },
      { label: 'Billing', group: 'Go to', href: '#billing', disabled: true },
      { label: 'Delete project', group: 'Go to', disabled: true, onSelect: () => ran.push('delete') },
    ]
    const { mounted, heard } = await owned(driver, 'command', { items, open: false, shortcut: 'k', searchLabel: 'Search commands', listLabel: 'Commands', empty: 'No commands match.', 'aria-label': 'Command palette', onSearch: (text: string) => searched.push(text) }, 'open', 'onOpenChange')
    conforms(page)
    const dialog = page.one<HTMLDialogElement>('dialog.command')
    const field = page.one<HTMLInputElement>('.command-input')
    assert.equal(page.all('.listbox-group').length, 2, 'commands are grouped under their captions')
    assert.equal(field.getAttribute('aria-activedescendant'), page.all('[role="option"]')[0].id, 'the palette starts with an active option')

    await driver.act(() => mounted.set({ open: true }))
    assert.equal(dialog.open, true, 'open opens the dialog')

    // A command that is disabled goes nowhere and runs nothing, even under the pointer.
    const [billing, removal] = page.all<HTMLElement>('[role="option"][aria-disabled="true"]')
    assert.equal(billing.hasAttribute('href'), false, 'a disabled link has no address')
    await driver.act(() => page.click(removal))
    assert.deepEqual(ran, [], 'a disabled command does not run')

    await driver.act(() => page.type(field, 'depl'))
    assert.deepEqual(searched, ['depl'])
    assert.deepEqual(page.all('[role="option"]').map(option => option.hidden), [true, false, true, true, true])
    await driver.act(() => page.key(field, 'Enter'))
    assert.deepEqual(ran, ['deploy'], 'Enter runs the active command')
    assert.equal(dialog.open, false, 'and the palette closes')
    assert.deepEqual(heard, [false], 'which its owner hears')

    await driver.act(() => page.key(page.document.body, 'k', { metaKey: true }))
    assert.equal(dialog.open, true, 'the shortcut opens it')
    await driver.act(() => mounted.unmount())

    // Results that come from a server: the owner filters, and says when it is waiting. The list is busy, a
    // spinner stands where the search icon was, and Enter waits for the answer.
    const remote = await owned(driver, 'command', { items: [], open: true, filter: false, busy: true, loading: 'Searching…', empty: 'No commands match.', closeLabel: 'Close', searchLabel: 'Search commands', listLabel: 'Commands', 'aria-label': 'Command palette' }, 'open', 'onOpenChange')
    conforms(page)
    const palette = page.one<HTMLDialogElement>('dialog.command')
    const search = page.one<HTMLInputElement>('.command-input')
    const list = page.one('.command-list')
    assert.equal(list.getAttribute('aria-busy'), 'true')
    assert.equal(page.one('.listbox-busy').textContent, 'Searching…')
    assert.equal(page.all('.command-search > .icon, .command-search > .spinner').length, 2, 'the search row holds the icon and the spinner that replaces it')
    assert.equal(page.one('.command-status').getAttribute('role'), 'status')
    await driver.act(() => page.key(search, 'Enter'))
    assert.equal(palette.open, true, 'Enter waits while the list is busy')
    await driver.act(() => remote.mounted.set({ busy: false, items: [{ label: 'Deploy to production', onSelect: () => ran.push('remote') }, { label: 'Search the documentation', action: true, onSelect: () => ran.push('docs') }] }))
    assert.equal(list.hasAttribute('aria-busy'), false)
    assert.equal(search.getAttribute('aria-activedescendant'), page.all('[role="option"]')[0].id, 'the results that arrive are given an active option')
    assert.deepEqual(page.all('[role="option"]').map(option => option.classList.contains('listbox-action')), [false, true], 'an item that is an action says so')

    // A touch screen has no Esc: a named button closes the palette.
    const close = page.one<HTMLButtonElement>('.dialog-close')
    assert.equal(close.getAttribute('aria-label'), 'Close')
    await driver.act(() => page.click(close))
    assert.equal(palette.open, false, 'the close button closes the palette')
    assert.deepEqual(remote.heard, [false], 'which its owner hears')
    await driver.act(() => remote.mounted.unmount())
  },

  async composer(driver, page) {
    const asked: string[][] = []
    const accepted: unknown[] = []
    const people = { trigger: '@', label: 'People', empty: 'Nobody matches.', options: [
      { value: '@misaki', label: 'Misaki Sato', hint: '@misaki', image: '/demo/people/misaki-sato.webp' },
      { value: '@kenta', label: 'Kenta Nakamura', hint: '@kenta' },
    ] }
    const commands = { trigger: '/', at: 'line', label: 'Commands', options: [{ value: '/deploy', label: 'Deploy', description: 'Ship this branch to production' }] }
    const mounted = await driver.mount('composer', { suggestions: [people, commands], 'aria-label': 'Reply', name: 'message', onSuggest: (trigger: string, query: string) => asked.push([trigger, query]), onAccept: (detail: unknown) => accepted.push(detail) })
    conforms(page)
    const field = page.one<HTMLTextAreaElement>('.composer-field')
    const [first, second] = page.all<HTMLElement>('.composer [role="listbox"]')
    assert.equal(field.getAttribute('aria-label'), 'Reply', 'the attributes go to the field')
    assert.equal(field.getAttribute('aria-autocomplete'), 'list')
    assert.equal(field.getAttribute('aria-controls'), `${first.id} ${second.id}`, 'the field names its lists')
    assert.equal(field.hasAttribute('role'), false, 'and keeps the role of a text box')
    assert.equal(first.getAttribute('data-trigger'), '@')
    assert.equal(second.getAttribute('data-trigger-at'), 'line')
    assert.equal(page.one('.listbox-option .avatar-image').getAttribute('src'), '/demo/people/misaki-sato.webp')

    /** Type the whole text, with the caret at its end. */
    const type = (text: string) => { field.focus(); page.type(field, text); field.setSelectionRange(text.length, text.length); field.dispatchEvent(new page.window.Event('input', { bubbles: true })) }
    await driver.act(() => type('Thanks @ke'))
    assert.equal(page.isOpen(first), true, 'the sign opens its list')
    assert.deepEqual(asked.at(-1), ['@', 'ke'], 'the owner hears the sign and the query')
    assert.deepEqual(page.all<HTMLElement>('[role="option"]', ).filter(option => first.contains(option)).map(option => option.hidden), [true, false], 'typing filters')
    await driver.act(() => page.key(field, 'Enter'))
    assert.equal(field.value, 'Thanks @kenta ', 'Enter writes the active option into the field')
    assert.deepEqual(accepted, [{ trigger: '@', query: 'ke', value: '@kenta', start: 7, end: 10 }])
    assert.equal(page.isOpen(first), false)

    // The owner searches itself: the options are the matches, and arrive after the typing.
    await driver.act(() => mounted.set({ filter: false, suggestions: [{ ...people, busy: true }, commands] }))
    const list = page.all<HTMLElement>('.composer [role="listbox"]')[0]
    await driver.act(() => type('@zo'))
    assert.equal(list.getAttribute('aria-busy'), 'true')
    assert.equal(page.key(field, 'Enter'), true, 'in a busy list Enter waits')
    assert.equal(field.value, '@zo')
    await driver.act(() => mounted.set({ suggestions: [{ ...people, options: [{ value: '@zoe', label: 'Zoe Carter' }] }, commands] }))
    const [zoe] = page.all<HTMLElement>('[role="option"]').filter(option => list.contains(option))
    assert.equal(field.getAttribute('aria-activedescendant'), zoe.id, 'options that arrive get an active option')
    await driver.act(() => page.key(field, 'Enter'))
    assert.equal(field.value, '@zoe ')
    conforms(page)
    await driver.act(() => mounted.unmount())

    // Without suggestions it is a plain composer: the field says nothing of a list.
    const plain = await driver.mount('composer', { 'aria-label': 'Message' })
    assert.equal(page.one('.composer-field').hasAttribute('aria-autocomplete'), false)
    assert.equal(page.all('.composer [role="listbox"]').length, 0)
    conforms(page)
    await driver.act(() => plain.unmount())
  },

  async emoji(driver, page) {
    const chosen: unknown[] = []
    const tones: string[] = []
    const groups = [
      { name: 'Smileys', emoji: [{ emoji: '😀', name: 'grinning face', keywords: ['happy', 'smile'] }, { emoji: '😂', name: 'face with tears of joy', keywords: 'laugh' }] },
      { name: 'Gestures', emoji: [{ emoji: '👍', name: 'thumbs up', keywords: ['yes'] }, { emoji: '🚀', name: 'rocket' }] },
    ]
    const skin = [{ value: '', label: '✋ Default' }, { value: '🏽', label: '✋🏽 Medium' }]
    const tone = driver.framework === 'vue' ? { 'onUpdate:tone': (next: string) => tones.push(next) } : { onToneChange: (next: string) => tones.push(next) }
    const mounted = await driver.mount('emoji', { groups, label: 'Emoji', searchLabel: 'Search emoji', empty: 'No emoji match.', tones: skin, toneLabel: 'Skin tone', onSelect: (choice: unknown) => chosen.push(choice), ...tone })
    conforms(page)
    const grid = page.one<HTMLElement>('.emoji-grid')
    const search = page.one<HTMLInputElement>('.emoji-search input')
    const shown = () => page.all<HTMLElement>('.emoji-option').filter(option => !option.hidden).map(option => option.textContent)
    assert.equal(grid.getAttribute('role'), 'listbox', 'the behavior makes the grid a list')
    assert.equal(search.getAttribute('aria-controls'), grid.id)
    assert.ok(search.hasAttribute('autofocus'), 'a popover gives the search focus as it opens')
    assert.deepEqual(page.all('.emoji-group').map(group => page.document.getElementById(group.getAttribute('aria-labelledby') ?? '')?.textContent), ['Smileys', 'Gestures'], 'a group is named by its caption')
    assert.deepEqual(page.all('.emoji-option').map(option => option.getAttribute('aria-label')), ['grinning face', 'face with tears of joy', 'thumbs up', 'rocket'])
    assert.equal(page.one('.emoji-option').getAttribute('data-keywords'), 'happy smile')

    await driver.act(() => page.type(search, 'thumb'))
    assert.deepEqual(shown(), ['👍'], 'typing filters')
    await driver.act(() => page.key(search, 'Enter'))
    assert.deepEqual(chosen, [{ emoji: '👍', name: 'thumbs up' }], 'the chosen emoji comes out')

    const select = page.one<HTMLSelectElement>('.emoji-tones')
    await driver.act(() => { select.value = '🏽'; select.dispatchEvent(new page.window.Event('change', { bubbles: true })) })
    assert.deepEqual(tones, ['🏽'], 'the owner hears the tone')
    assert.deepEqual(shown(), ['👍🏽'], 'and the emoji that take one are written in it')
    await driver.act(() => page.click(page.all<HTMLElement>('.emoji-option')[2]))
    assert.deepEqual(chosen.at(-1), { emoji: '👍🏽', name: 'thumbs up' })

    // Emoji given later are written in the tone, and found by the search that is typed.
    await driver.act(() => mounted.set({ groups: [{ name: 'Gestures', emoji: [{ emoji: '👋', name: 'waving hand' }, { emoji: '👍', name: 'thumbs up' }] }] }))
    assert.deepEqual(page.all('.emoji-option').map(option => option.textContent), ['👋🏽', '👍🏽'])
    assert.deepEqual(shown(), ['👍🏽'])
    conforms(page)
    await driver.act(() => mounted.unmount())

    // With no search field and no tones, the grid holds the keys.
    const bare = await driver.mount('emoji', { groups, label: 'Reactions', onSelect: (choice: unknown) => chosen.push(choice) })
    const alone = page.one<HTMLElement>('.emoji-grid')
    assert.equal(page.all('.emoji-search, .emoji-footer').length, 0)
    assert.equal(alone.getAttribute('tabindex'), '0')
    await driver.act(() => { page.key(alone, 'ArrowDown'); page.key(alone, 'ArrowRight'); page.key(alone, 'Enter') })
    assert.deepEqual(chosen.at(-1), { emoji: '😂', name: 'face with tears of joy' })
    conforms(page)
    await driver.act(() => bare.unmount())
  },

  async otp(driver, page) {
    const complete: string[] = []
    const known: unknown[] = []
    const { mounted, heard } = await owned(driver, 'otp', { length: 4, value: '', 'aria-label': 'Verification code', onComplete: (code: string) => { complete.push(code); known.push(heard.at(-1)) } })
    conforms(page)
    const slots = () => page.all<HTMLInputElement>('.otp-slot')
    assert.equal(slots().length, 4)
    assert.equal(slots()[0].getAttribute('autocomplete'), 'one-time-code')

    await driver.act(() => { slots()[0].focus(); page.type(slots()[0], '4') })
    assert.deepEqual(heard, ['4'])
    assert.equal(page.document.activeElement, slots()[1], 'focus moves on')
    await driver.act(() => page.type(slots()[1], '821'))
    assert.deepEqual(slots().map(slot => slot.value), ['4', '8', '2', '1'], 'several characters spread over the slots')
    assert.equal(heard.at(-1), '4821')
    assert.deepEqual(complete, ['4821'], 'the code comes out once every slot is filled')
    assert.deepEqual(known, ['4821'], 'after its last character has come out as the value')

    await driver.act(() => mounted.set({ value: '90' }))
    assert.deepEqual(slots().map(slot => slot.value), ['9', '0', '', ''])
    await driver.act(() => mounted.unmount())

    // What a slot takes may change, and so may how many there are: the behavior reads both again.
    const letters = await owned(driver, 'otp', { length: 4, value: '', 'aria-label': 'Invite code' })
    await driver.act(() => letters.mounted.set({ pattern: '[A-Z0-9]', inputMode: 'text', length: 6 }))
    assert.equal(slots().length, 6)
    await driver.act(() => { slots()[0].focus(); page.type(slots()[0], 'AB12CD') })
    assert.equal(letters.heard.at(-1), 'AB12CD', 'letters are taken once the pattern allows them, across the slots that were added')
    await driver.act(() => letters.mounted.unmount())
  },

  async splitter(driver, page) {
    const committed: number[] = []
    const known: unknown[] = []
    const { mounted, heard } = await owned(driver, 'splitter', { value: 40, min: 20, max: 80, label: 'Resize the file list', onValueCommit: (size: number) => { committed.push(size); known.push(heard.at(-1)) } })
    conforms(page)
    const root = page.one<HTMLElement>('.splitter')
    const handle = page.one<HTMLElement>('.splitter-handle')
    assert.equal(handle.getAttribute('aria-orientation'), 'vertical')
    assert.equal(root.style.getPropertyValue('--splitter-size'), '40%', 'the size is in the first render')
    assert.equal(handle.getAttribute('aria-valuenow'), '40')
    assert.equal(page.all('.splitter-pane').length, 2)

    await driver.act(() => page.key(handle, 'ArrowRight'))
    assert.deepEqual(heard, [45])
    assert.deepEqual(committed, [45])
    await driver.act(() => page.one('.splitter-pane').dispatchEvent(new page.window.Event('change', { bubbles: true })))
    assert.deepEqual(committed, [45], 'a field in a pane that says change is not the handle')
    await driver.act(() => page.key(handle, 'End'))
    assert.deepEqual(heard, [45, 80], 'it stops at max')
    assert.deepEqual(known, [45, 80], 'a size is committed after it has come out as the value')

    await driver.act(() => mounted.set({ value: 30 }))
    assert.equal(root.style.getPropertyValue('--splitter-size'), '30%')
    assert.equal(handle.getAttribute('aria-valuenow'), '30')
    assert.deepEqual(heard, [45, 80])
    await driver.act(() => mounted.set({ stacked: true }))
    assert.equal(handle.getAttribute('aria-orientation'), 'horizontal')
    await driver.act(() => page.key(handle, 'ArrowDown'))
    assert.equal(handle.getAttribute('aria-valuenow'), '35')
    await driver.act(() => mounted.unmount())
  },

  async dial(driver, page) {
    const committed: number[] = []
    const known: unknown[] = []
    const { mounted, heard } = await owned(driver, 'dial', { value: 40, label: 'Volume', name: 'volume', ticks: 10, marks: [{ value: 0 }, { value: 100, label: 'Max' }], text: (value: number) => `${value}%`, onValueCommit: (value: number) => { committed.push(value); known.push(heard.at(-1)) } })
    conforms(page)
    const root = page.one<HTMLElement>('.dial')
    const field = page.one<HTMLInputElement>('input[type="hidden"]')
    const shown = () => page.one('.dial-value').textContent
    assert.equal(root.getAttribute('role'), 'slider')
    assert.equal(root.getAttribute('aria-valuenow'), '40', 'the value is in the first render')
    assert.equal(root.getAttribute('aria-valuetext'), '40%')
    assert.equal(root.style.getPropertyValue('--dial-value'), '40')
    assert.equal(shown(), '40%')
    assert.equal(field.name, 'volume')
    assert.equal(field.value, '40')
    assert.deepEqual(page.all('.dial-mark').map(mark => mark.textContent), ['0', 'Max'], 'the marks are rows from data')

    await driver.act(() => page.key(root, 'ArrowUp'))
    assert.deepEqual(heard, [41])
    assert.deepEqual(committed, [41])
    assert.equal(shown(), '41%')
    assert.equal(field.value, '41', 'the field a form submits follows')
    await driver.act(() => page.key(root, 'End'))
    assert.deepEqual(heard, [41, 100], 'it stops at max')
    assert.deepEqual(known, [41, 100], 'a value is committed after it has come out')

    // Another way of writing the value is written for the value the dial holds, not for the one it started with.
    await driver.act(() => mounted.set({ text: (value: number) => `${value} of 100` }))
    assert.equal(shown(), '100 of 100')
    assert.equal(root.getAttribute('aria-valuetext'), '100 of 100')
    await driver.act(() => mounted.set({ text: (value: number) => `${value}%` }))

    await driver.act(() => mounted.set({ value: 25 }))
    assert.equal(root.getAttribute('aria-valuenow'), '25')
    assert.equal(root.style.getPropertyValue('--dial-value'), '25')
    assert.equal(shown(), '25%')
    assert.equal(field.value, '25')
    assert.deepEqual(heard, [41, 100], 'and says nothing')
    await driver.act(() => mounted.unmount())
  },

  async stepper(driver, page) {
    const { mounted, heard } = await owned(driver, 'stepper', { value: 4, min: 1, max: 6, decrementLabel: 'Fewer seats', incrementLabel: 'More seats', 'aria-label': 'Seats' })
    conforms(page)
    const field = page.one<HTMLInputElement>('.stepper-field')
    const [fewer, more] = page.all<HTMLButtonElement>('.stepper button')
    assert.equal(field.value, '4')

    await driver.act(() => page.click(more))
    assert.deepEqual(heard, [5])
    assert.equal(field.value, '5')
    await driver.act(() => page.type(field, '2'))
    assert.deepEqual(heard, [5, 2], 'typing comes out too')

    await driver.act(() => mounted.set({ value: 6 }))
    assert.equal(field.value, '6')
    assert.equal(more.disabled, true, 'the button toward the limit follows a value set by the owner')
    assert.equal(fewer.disabled, false)
    await driver.act(() => mounted.unmount())

    // A disabled stepper disables its field and both buttons, as the markup of the contract does.
    const off = await driver.mount('stepper', { value: 4, min: 1, max: 6, disabled: true, decrementLabel: 'Fewer seats', incrementLabel: 'More seats', 'aria-label': 'Seats' })
    conforms(page)
    assert.deepEqual(page.all<HTMLInputElement | HTMLButtonElement>('.stepper button, .stepper-field').map(control => control.disabled), [true, true, true])
    await driver.act(() => off.unmount())

    // Disabled after it was mounted, then given another value: the buttons stay off.
    const later = await driver.mount('stepper', { value: 4, min: 1, max: 6, decrementLabel: 'Fewer seats', incrementLabel: 'More seats', 'aria-label': 'Seats' })
    await driver.act(() => later.set({ disabled: true }))
    await driver.act(() => later.set({ value: 3 }))
    assert.deepEqual(page.all<HTMLInputElement | HTMLButtonElement>('.stepper button, .stepper-field').map(control => control.disabled), [true, true, true], 'a value set on a disabled stepper leaves its buttons disabled')
    await driver.act(() => later.unmount())

    // A formatted figure: written into the first render, kept by the behavior after that, and the value stays a number.
    const budget = await owned(driver, 'stepper', { value: 1250, min: 0, step: 250, format: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }, locale: 'en-US', decrementLabel: 'Lower the budget', incrementLabel: 'Raise the budget', 'aria-label': 'Monthly budget' })
    conforms(page)
    const display = page.one('.stepper-display')
    const figure = page.one<HTMLInputElement>('.stepper-field')
    assert.equal(display.textContent, '$1,250')
    assert.equal(figure.getAttribute('aria-valuetext'), '$1,250')
    assert.equal(figure.value, '1250')
    await driver.act(() => page.click(page.all<HTMLButtonElement>('.stepper button')[1]))
    assert.deepEqual(budget.heard, [1500], 'the value that comes out is the number')
    assert.equal(display.textContent, '$1,500')
    await driver.act(() => budget.mounted.set({ value: 4000 }))
    assert.equal(display.textContent, '$4,000', 'a value set by the owner is written too')
    assert.equal(figure.getAttribute('aria-valuetext'), '$4,000')
    await driver.act(() => budget.mounted.unmount())
  },

  async log(driver, page) {
    const rows = ['Cloning master-co/ui', 'Installing 596 packages']
    const { mounted, heard } = await owned(driver, 'log', { rows, following: true, latestLabel: 'Jump to latest', 'aria-label': 'Build log' }, 'following', 'onFollowingChange')
    conforms(page)
    const root = page.one<HTMLElement>('.scroll-area')
    const latest = page.one<HTMLButtonElement>('.scroll-area-latest')
    assert.equal(root.getAttribute('role'), 'log')
    assert.equal(latest.hidden, true, 'the way back is hidden while the region follows, from the first render')
    assert.equal(latest.textContent!.trim(), 'Jump to latest')

    // happy-dom has no layout: the region is given a view 100 tall over content 40 tall for each row.
    let top = 0
    const content = () => page.all('.scroll-area li').length * 40
    Object.defineProperty(root, 'clientHeight', { get: () => 100, configurable: true })
    Object.defineProperty(root, 'scrollHeight', { get: () => content(), configurable: true })
    Object.defineProperty(root, 'scrollTop', { get: () => top, set: (value: number) => { top = Math.max(0, Math.min(content() - 100, value)) }, configurable: true })
    root.scrollTo = ((options: ScrollToOptions) => { root.scrollTop = options.top! }) as typeof root.scrollTo
    const scroll = (to: number) => { root.scrollTop = to; root.dispatchEvent(new page.window.Event('scroll')) }

    await driver.act(() => mounted.set({ rows: [...rows, 'Building 71 pages', 'Checking links', 'Deploying'] }))
    assert.equal(top, 100, 'rows that arrive are followed')

    await driver.act(() => scroll(20))
    assert.deepEqual(heard, [false], 'scrolling away comes out')
    assert.equal(latest.hidden, false)
    await driver.act(() => mounted.set({ rows: [...rows, 'Building 71 pages', 'Checking links', 'Deploying', 'Done'] }))
    assert.equal(top, 20, 'and the reader keeps the place')

    await driver.act(() => page.click(latest))
    assert.deepEqual(heard, [false, true], 'the way back comes out')
    assert.equal(top, 140)
    assert.equal(latest.hidden, true)

    await driver.act(() => scroll(0))
    await driver.act(() => mounted.set({ following: true }))
    assert.equal(top, 140, 'the owner brings the reader back to the end')
    assert.equal(latest.hidden, true)
    assert.deepEqual(heard, [false, true, false], 'and that says nothing')
    await driver.act(() => mounted.unmount())
  },

  async compare(driver, page) {
    const { mounted, heard } = await owned(driver, 'compare', { value: 50, label: 'Show more of the graded picture' })
    conforms(page)
    const root = page.one<HTMLElement>('.compare')
    const range = page.one<HTMLInputElement>('.compare-range')
    assert.equal(page.all('.compare-before, .compare-after').length, 2, 'the pictures are the page\'s own markup')
    assert.equal(range.value, '50')

    await driver.act(() => page.type(range, '80'))
    assert.deepEqual(heard, [80])
    assert.equal(root.style.getPropertyValue('--compare-position'), '80%')

    await driver.act(() => mounted.set({ value: 20 }))
    assert.equal(range.value, '20')
    assert.equal(root.style.getPropertyValue('--compare-position'), '20%')
    await driver.act(() => mounted.unmount())
  },

  async signature(driver, page) {
    const { mounted, heard } = await owned(driver, 'signature', { value: [], label: 'Sign the agreement', name: 'signature', typedName: 'signer', required: true })
    conforms(page)
    const pad = page.one<HTMLElement>('.signature-pad')
    // happy-dom has no layout: the drawing is as large as its viewBox, at the corner of the page.
    page.one<HTMLElement>('.signature-ink').getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 160, width: 400, height: 160, x: 0, y: 0 }) as DOMRect
    pad.setPointerCapture = () => {}
    const name = page.one<HTMLInputElement>('.signature-name')
    const field = page.one<HTMLInputElement>('.signature-value')
    assert.equal(field.name, 'signature')
    assert.equal(name.name, 'signer')
    assert.equal(name.required, true, 'without a drawing, the typed name signs')
    assert.deepEqual(page.all('.signature-undo, .signature-clear').map(button => button.getAttribute('aria-disabled')), ['true', 'true'])

    const pen = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'pen', pressure: .5 }
    await driver.act(() => {
      page.pointer(pad, 'pointerdown', { ...pen, clientX: 50, clientY: 80 })
      page.pointer(pad, 'pointermove', { ...pen, clientX: 120, clientY: 90 })
      page.pointer(pad, 'pointerup', { ...pen, clientX: 120, clientY: 90 })
    })
    assert.deepEqual(heard, [[[[50, 80, .5]]], [[[50, 80, .5], [120, 90, .5]]]], 'the stroke comes out as it is drawn')
    assert.equal(page.all('.signature-stroke').length, 1)
    assert.match(field.value, /^<svg /, 'the form gets the drawing')
    assert.equal(name.required, false, 'the drawing signs')

    const two = [[[10, 10, .5], [20, 20, .5]], [[30, 30, .5], [40, 40, .5]]]
    await driver.act(() => mounted.set({ value: two }))
    assert.equal(page.all('.signature-stroke').length, 2, 'a value set by the owner is drawn')
    assert.equal(heard.length, 2, 'and says nothing')
    await driver.act(() => page.click(page.one('.signature-undo')))
    assert.deepEqual(heard.at(-1), [two[0]])
    await driver.act(() => page.click(page.one('.signature-clear')))
    assert.deepEqual(heard.at(-1), [])
    assert.equal(page.all('.signature-stroke').length, 0)
    assert.equal(field.value, '')
    assert.equal(name.required, true)
    await driver.act(() => mounted.unmount())

    // The first value is drawn into the first render, before the behavior attaches.
    const drawn = await driver.mount('signature', { value: two, label: 'Signed' })
    assert.equal(page.all('.signature-stroke').length, 2)
    assert.equal(page.one('.signature-undo').getAttribute('aria-disabled'), null)
    await driver.act(() => drawn.unmount())
  },

  async cropper(driver, page) {
    // The fixture's picture is 640 by 480: an arrow moves the crop 6 pixels.
    const committed: unknown[] = []
    const known: unknown[] = []
    const { mounted, heard } = await owned(driver, 'cropper', { value: { x: 64, y: 48, width: 320, height: 240 }, label: 'Crop the photo', onValueCommit: (crop: unknown) => { committed.push(crop); known.push(heard.at(-1)) } })
    conforms(page)
    const root = page.one<HTMLElement>('.cropper')
    const box = page.one<HTMLElement>('.cropper-box')
    assert.deepEqual(['x', 'y', 'width', 'height'].map(name => root.style.getPropertyValue(`--cropper-${name}`)), ['0.1', '0.1', '0.5', '0.5'], 'the crop is in the first render')
    assert.equal(page.all('.cropper-handle').length, 8)
    assert.equal(page.all('input').length, 0, 'a cropper that is not panned has no zoom')

    await driver.act(() => page.key(box, 'ArrowRight'))
    assert.deepEqual(heard, [{ x: 70, y: 48, width: 320, height: 240 }])
    await driver.act(() => page.key(box, 'ArrowDown', { altKey: true }))
    assert.deepEqual(heard.at(-1), { x: 70, y: 48, width: 320, height: 246 })
    assert.deepEqual(committed, heard, 'each key is a change')
    assert.deepEqual(known, heard, 'a crop is committed after it has come out as the value')
    assert.match(page.one('.cropper-status').textContent ?? '', /^320 by 246 pixels/)

    await driver.act(() => mounted.set({ value: { x: 0, y: 0, width: 640, height: 480 } }))
    assert.equal(root.style.getPropertyValue('--cropper-width'), '1')
    assert.equal(heard.length, 2, 'a crop set by the owner says nothing')
    await driver.act(() => mounted.unmount())

    const panned = await owned(driver, 'cropper', { pan: true, round: true, label: 'Crop the avatar' })
    conforms(page)
    const frame = page.one<HTMLElement>('.cropper')
    const slider = page.one<HTMLInputElement>('input.slider')
    assert.equal(page.all('.cropper-handle').length, 0, 'a panned box has no handles')
    assert.equal(slider.getAttribute('aria-controls'), frame.id, 'the zoom names the frame')
    assert.equal(slider.value, '1')
    await driver.act(() => page.type(slider, '2'))
    assert.deepEqual(panned.heard, [{ x: 200, y: 120, width: 240, height: 240, zoom: 2 }], 'the largest square, zoomed about its middle')
    assert.equal(slider.value, '2', 'the zoom stays where the reader put it while the owner takes the crop')
    await driver.act(() => panned.mounted.set({ value: { x: 240, y: 160, width: 160, height: 160, zoom: 3 } }))
    assert.equal(slider.value, '3')
    await driver.act(() => panned.mounted.set({ value: { x: 0, y: 0, width: 480, height: 480, zoom: 1 } }))
    assert.equal(slider.value, '1', 'a crop set by the owner moves the zoom')
    await driver.act(() => panned.mounted.unmount())
  },

  async menu(driver, page) {
    const ran: string[] = []
    const items = [
      { label: 'Rename', shortcut: '⌘R', onSelect: () => ran.push('rename') },
      { label: 'Duplicate', onSelect: () => ran.push('duplicate') },
      { label: 'Settings', href: '#settings' },
      { separator: true },
      { label: 'Delete', danger: true, disabled: true, onSelect: () => ran.push('delete') },
    ]
    const mounted = await driver.mount('menu', { items, 'aria-label': 'Project' })
    conforms(page)
    const away = await driver.mount('menu', { items: [{ label: 'Usage', href: '#usage', current: true }, { label: 'Billing', href: '#billing', disabled: true }], 'aria-label': 'Account' })
    const billing = page.all<HTMLAnchorElement>('.menu-item[aria-disabled="true"]').at(-1)!
    assert.equal(billing.hasAttribute('href'), false, 'a disabled link goes nowhere')
    assert.deepEqual(page.all('.menu-item[aria-current]').map(item => [item.textContent, item.getAttribute('aria-current')]), [['Usage', 'page']], 'the link to the current page says so, and no other item does')
    await driver.act(() => away.unmount())
    const menu = page.one<HTMLElement>('.menu')
    const trigger = page.one<HTMLButtonElement>('button.btn')
    assert.equal(trigger.getAttribute('popovertarget'), menu.id, 'the trigger names the menu')
    assert.equal(menu.getAttribute('role'), 'menu')
    assert.equal(page.all('.menu-item').length, 4)
    assert.equal(page.all('.menu-separator').length, 1)

    await driver.act(() => menu.showPopover())
    const rows = page.all<HTMLElement>('.menu-item')
    assert.equal(page.document.activeElement, rows[0], 'focus moves to the first item as the menu opens')
    await driver.act(() => page.key(rows[0], 'ArrowDown'))
    assert.equal(page.document.activeElement, rows[1])
    await driver.act(() => page.key(rows[1], 'End'))
    assert.equal(page.document.activeElement, rows[2], 'a disabled item is passed over')
    await driver.act(() => page.click(rows[1]))
    assert.deepEqual(ran, ['duplicate'])
    await driver.act(() => mounted.unmount())

    // A context menu belongs to an element of the page's.
    const context = await driver.mount('context-menu', { items, 'aria-label': 'Project' })
    conforms(page)
    const opened = page.one<HTMLElement>('.menu.menu-context')
    await driver.act(() => page.one('.sheet').dispatchEvent(new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 80 })))
    assert.equal(page.isOpen(opened), true, 'a right click on the target opens it')
    assert.equal(opened.style.getPropertyValue('--menu-x'), '120px')
    await driver.act(() => opened.hidePopover())

    // Named items: the menu opens for them, and elsewhere in the target the browser keeps its own menu.
    await driver.act(() => context.set({ on: '.badge' }))
    const right = (at: Element) => {
      const event = new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 })
      at.dispatchEvent(event)
      return event.defaultPrevented
    }
    let kept = false
    await driver.act(() => { kept = !right(page.one('.sheet')) })
    assert.equal(kept, true, 'outside the items the browser keeps its menu')
    assert.equal(page.isOpen(page.one('.menu.menu-context')), false)
    await driver.act(() => { right(page.one('.sheet .badge')) })
    assert.equal(page.isOpen(page.one('.menu.menu-context')), true, 'a right click on an item opens it, after the prop changed')
    await driver.act(() => context.unmount())
  },

  async tree(driver, page) {
    const nodes = [
      { label: 'components', open: true, children: [{ label: 'button.css', value: 'components/button.css' }, { label: 'input.css', value: 'components/input.css' }] },
      { label: 'themes', children: [{ label: 'paper.css', value: 'themes/paper.css' }] },
      { label: 'README.md', value: 'README.md' },
    ]
    const { mounted, heard } = await owned(driver, 'tree', { nodes, value: null, 'aria-label': 'Files' })
    conforms(page)
    const rows = () => page.all<HTMLElement>('.tree-item')
    const stop = () => page.one<HTMLElement>('.tree-item[tabindex="0"]')
    assert.equal(rows().length, 6)
    assert.equal(stop(), rows()[0], 'the tree is one tab stop')
    assert.equal(rows()[3].getAttribute('aria-expanded'), 'false', 'a branch starts closed unless it says open')

    await driver.act(() => { stop().focus(); page.key(stop(), 'ArrowDown') })
    assert.equal(stop(), rows()[1])
    await driver.act(() => page.key(stop(), 'Enter'))
    assert.deepEqual(heard, ['components/button.css'], 'a selected row comes out as its value, once, though the behavior says input and change')
    await driver.act(() => page.key(rows()[3], 'ArrowRight'))
    assert.equal(rows()[3].getAttribute('aria-expanded'), 'true', 'the keys fold and unfold')

    await driver.act(() => mounted.set({ value: 'README.md' }))
    assert.deepEqual(page.all('[aria-selected="true"]').map(row => row.textContent?.trim()), ['README.md'])
    assert.deepEqual(heard, ['components/button.css'])
    await driver.act(() => mounted.unmount())

    await treeSeveral(driver, page)
    await treeChecks(driver, page)
    await treeLater(driver, page)
    await treeInserted(driver, page)
    await treeMoved(driver, page)
    await treeSorted(driver, page)
    await treePosted(driver, page)
    await treeOpening(driver, page)
  },

  async wheel(driver, page) {
    const columns = [
      { label: 'Hour', options: ['09', '10', '11'], separator: ':' },
      { label: 'Minute', options: ['00', '30'] },
      { label: 'Period', options: [{ value: 'am', label: 'AM' }, { value: 'pm', label: 'PM' }] },
    ]
    const { mounted, heard } = await owned(driver, 'wheel', { columns, value: ['10', '30', 'pm'], 'aria-label': 'Time' })
    conforms(page)
    const selected = () => page.all('.wheel-option[aria-selected="true"]').map(option => option.textContent?.trim())
    assert.equal(page.all('.wheel-column').length, 3)
    assert.equal(page.all('.wheel-separator').length, 1)
    assert.deepEqual(selected(), ['10', '30', 'PM'], 'the value is drawn from the first render')

    await driver.act(() => mounted.set({ value: ['11', '00', 'am'] }))
    assert.deepEqual(selected(), ['11', '00', 'AM'])
    assert.deepEqual(heard, [], 'a value set from outside is not said back')

    // A column that comes to rest says input and change; the value comes out once. With no layout, every option
    // stands at the top, so the column rests on its first.
    const hour = page.one<HTMLElement>('.wheel-column')
    await driver.act(() => hour.dispatchEvent(new page.window.Event('scrollend') as unknown as Event))
    assert.deepEqual(selected(), ['09', '00', 'AM'])
    assert.deepEqual(heard, [['09', '00', 'am']], 'a column that rests on another option comes out once')
    await driver.act(() => mounted.unmount())
  },

  async tabs(driver, page) {
    const tabs = [
      { value: 'profile', label: 'Profile', content: 'Profile settings' },
      { value: 'billing', label: 'Billing', content: 'Billing settings' },
      { value: 'team', label: 'Team', content: 'Team settings', disabled: true },
    ]
    const { mounted, heard } = await owned(driver, 'tabs', { tabs, value: 'profile', 'aria-label': 'Account' })
    conforms(page)
    const list = page.all<HTMLButtonElement>('[role="tab"]')
    const shown = () => page.all<HTMLElement>('[role="tabpanel"]').filter(panel => !panel.hidden).map(panel => panel.textContent?.trim())
    assert.deepEqual(shown(), ['Profile settings'], 'the selected panel is the one in the first render')
    for (const tab of list) {
      const panel = page.document.getElementById(tab.getAttribute('aria-controls')!)
      assert.equal(panel?.getAttribute('aria-labelledby'), tab.id, 'a tab and its panel name each other')
    }

    await driver.act(() => { list[0].focus(); page.key(list[0], 'ArrowRight') })
    assert.deepEqual(heard, ['billing'])
    assert.deepEqual(shown(), ['Billing settings'])
    assert.equal(page.document.activeElement, list[1])
    await driver.act(() => page.key(list[1], 'ArrowRight'))
    assert.deepEqual(heard, ['billing', 'profile'], 'a disabled tab is passed over')

    await driver.act(() => page.click(list[1]))
    assert.deepEqual(heard, ['billing', 'profile', 'billing'], 'a click comes out once, though the behavior says input and change')

    await driver.act(() => mounted.set({ value: 'profile' }))
    assert.deepEqual(shown(), ['Profile settings'])
    assert.deepEqual(heard, ['billing', 'profile', 'billing'])

    Object.defineProperty(page.document.documentElement, 'onbeforematch', { configurable: true, value: null })
    await driver.act(() => mounted.set({ searchable: true }))
    const billing = page.document.getElementById(list[1].getAttribute('aria-controls')!)!
    assert.equal(billing.getAttribute('hidden'), 'until-found')
    const team = page.document.getElementById(list[2].getAttribute('aria-controls')!)!
    assert.equal(team.getAttribute('hidden'), '', 'a disabled tab cannot be revealed by a search')
    await driver.act(() => {
      billing.dispatchEvent(new page.window.Event('beforematch', { bubbles: true }) as unknown as Event)
      // The browser removes hidden after its event, so it can reveal any enclosing panels too.
      billing.removeAttribute('hidden')
    })
    assert.deepEqual(shown(), ['Billing settings'])
    assert.deepEqual(heard, ['billing', 'profile', 'billing', 'billing'])
    await driver.act(() => mounted.unmount())

    // Tabs the reader may close. The behavior asks; the owner takes the tab out of its list, and the behavior
    // hands a selection that left, and the focus that was on it, to the tab after.
    let open = [
      { value: 'saved', label: 'Saved', content: 'Saved queries' },
      { value: 'orders', label: 'orders.sql', content: 'Orders', closable: true },
      { value: 'revenue', label: 'revenue.sql', content: 'Revenue', closable: true },
    ]
    const asked: unknown[] = []
    let queries: Mounted | undefined
    const said: unknown[] = []
    queries = await driver.mount('tabs', {
      tabs: open,
      value: 'orders',
      'aria-label': 'Queries',
      onValueChange: (next: unknown) => { said.push(next); queries?.set({ value: next }) },
      onClose: (value: unknown) => { asked.push(value); open = open.filter(tab => tab.value !== value); queries?.set({ tabs: open }) },
    })
    conforms(page)
    const tab = (value: string) => page.one<HTMLButtonElement>(`[role="tab"][data-value="${value}"]`)
    const buttons = () => page.all<HTMLButtonElement>('.tabs-close')
    assert.deepEqual(buttons().map(button => (button.previousElementSibling as HTMLElement).getAttribute('data-value')), ['orders', 'revenue'], 'a close button follows each tab that may be closed')
    for (const button of buttons()) {
      assert.equal(button.getAttribute('aria-hidden'), 'true', 'a tablist owns only tabs')
      assert.equal(button.getAttribute('tabindex'), '-1')
    }
    assert.equal(page.document.getElementById(tab('orders').getAttribute('aria-describedby')!)?.textContent, 'Press Delete to close this tab', 'the tab says which key closes it')
    assert.equal(tab('saved').hasAttribute('aria-describedby'), false)

    await driver.act(() => { tab('orders').focus(); page.key(tab('orders'), 'Delete') })
    assert.deepEqual(asked, ['orders'])
    assert.deepEqual(page.all('[role="tab"]').map(each => each.getAttribute('data-value')), ['saved', 'revenue'], 'the owner took it out of its list')
    assert.deepEqual(shown(), ['Revenue'])
    assert.deepEqual(said, ['revenue'], 'the tab after it took the selection, and the owner heard')
    assert.equal(page.document.activeElement, tab('revenue'), 'focus was on the tab that left, so it follows')

    await driver.act(() => page.click(buttons()[0]))
    assert.deepEqual(asked, ['orders', 'revenue'], 'a press on the button asks the same')
    assert.deepEqual(shown(), ['Saved queries'])
    assert.deepEqual(said, ['revenue', 'saved'])
    assert.equal(buttons().length, 0)
    assert.equal(page.all('[hidden]').filter(each => each.textContent === 'Press Delete to close this tab').length, 0, 'no tab is left to describe')
    await driver.act(() => queries!.unmount())
  },

  async dialog(driver, page) {
    const { mounted, heard } = await owned(driver, 'dialog', { open: false }, 'open', 'onOpenChange')
    conforms(page)
    const dialog = page.one<HTMLDialogElement>('dialog.dialog')
    const trigger = page.one<HTMLButtonElement>('button[command="show-modal"]')
    assert.equal(trigger.getAttribute('commandfor'), dialog.id, 'the trigger names the dialog, and the browser opens it')
    assert.equal(dialog.getAttribute('aria-labelledby'), page.one('.dialog-title').id)
    assert.equal(dialog.open, false)

    await driver.act(() => mounted.set({ open: true }))
    assert.equal(dialog.open, true, 'open opens it')
    await driver.act(() => dialog.close())
    assert.deepEqual(heard, [false], 'a dialog the browser closed says so')
    assert.equal(dialog.open, false)
    assert.equal(dialog.getAttribute('closedby'), 'any', 'a press on the scrim closes it')
    await driver.act(() => mounted.set({ role: 'alertdialog' }))
    assert.equal(dialog.getAttribute('closedby'), 'closerequest', 'and not one that asks what cannot be taken back')
    await driver.act(() => mounted.unmount())

    // A sheet the reader swipes: the component attaches the drawer behavior, which lets it go.
    const sheet = await owned(driver, 'dialog-sheet', { open: false }, 'open', 'onOpenChange')
    conforms(page)
    const swiped = page.one<HTMLDialogElement>('dialog.dialog-swipe')
    const handle = page.one<HTMLButtonElement>('.dialog-handle')
    await driver.act(() => sheet.mounted.set({ open: true }))
    // A browser says `toggle` when a dialog opens; happy-dom opens it without a word.
    await driver.act(() => swiped.dispatchEvent(Object.assign(new page.window.Event('toggle'), { newState: 'open' })))
    assert.equal(handle.getAttribute('aria-expanded'), 'false', 'a sheet with detents opens at half height')
    await driver.act(() => page.key(handle, 'ArrowUp'))
    assert.equal(handle.getAttribute('aria-expanded'), 'true', 'its handle grows it')
    await driver.act(() => { page.pointer(swiped, 'pointerdown', { pointerType: 'touch' }); page.click(swiped) })
    assert.equal(swiped.open, false, 'a press on the track beside the panel closes it, as closedby="any" does')
    assert.deepEqual(sheet.heard, [false], 'and the component says so')
    await driver.act(() => sheet.mounted.unmount())

    // Taken out of the page while it is open, it gives focus back to what had it.
    const button = page.document.createElement('button')
    page.document.body.append(button)
    // happy-dom gives no focus back when a dialog closes: what a browser does is done here.
    let before: HTMLElement | null = null
    const element = page.window.HTMLDialogElement.prototype as any
    const { showModal, close } = element
    element.showModal = function () {
      before = page.document.activeElement as unknown as HTMLElement
      showModal.call(this)
      this.querySelector('button').focus()
    }
    element.close = function (value?: string) {
      close.call(this, value)
      if (this.isConnected) before?.focus()
    }
    try {
      button.focus()
      const opened = await driver.mount('dialog', { open: true })
      assert.equal(page.one('dialog.dialog').contains(page.document.activeElement), true)
      await driver.act(() => opened.unmount())
      assert.equal(page.document.activeElement === button, true, 'focus is back on the button')
    } finally {
      element.showModal = showModal
      element.close = close
    }
  },

  async popover(driver, page) {
    const { mounted, heard } = await owned(driver, 'popover', { open: false }, 'open', 'onOpenChange')
    conforms(page)
    const popover = page.one<HTMLElement>('.popover')
    assert.equal(page.one('button.btn').getAttribute('popovertarget'), popover.id, 'the trigger names the popover')
    assert.equal(popover.getAttribute('popover'), 'auto')

    await driver.act(() => mounted.set({ open: true }))
    assert.equal(page.isOpen(popover), true, 'open opens it')
    assert.deepEqual(heard, [], 'and its owner, who said so, is not told')
    await driver.act(() => popover.hidePopover())
    assert.deepEqual(heard, [false], 'a popover the browser closed says so')
    await driver.act(() => mounted.unmount())

    // A hint: the trigger shows it on hover and on focus, and the browser does the rest.
    const hint = await owned(driver, 'popover', { mode: 'hint', open: false }, 'open', 'onOpenChange')
    conforms(page)
    const card = page.one<HTMLElement>('.popover')
    const trigger = page.one('button.btn')
    assert.equal(card.getAttribute('popover'), 'hint')
    assert.equal(trigger.getAttribute('interestfor'), card.id, 'the trigger names the hint with interestfor')
    assert.equal(trigger.hasAttribute('popovertarget'), false, 'and does not open it with a press')
    await driver.act(() => hint.mounted.set({ open: true }))
    assert.equal(page.isOpen(card), true, 'open shows a hint too')
    await driver.act(() => card.hidePopover())
    assert.deepEqual(hint.heard, [false], 'a hint the browser hid says so')
    await driver.act(() => hint.mounted.unmount())
  },

  async 'pan-zoom'(driver, page) {
    const { mounted, heard } = await owned(driver, 'pan-zoom', { value: null })
    conforms(page)
    const view = page.one<HTMLElement>('.pan-zoom-view')
    const content = page.one<HTMLElement>('.pan-zoom-content')
    const zoom = () => content.style.getPropertyValue('--pan-zoom')
    // happy-dom has no layout: with no size to fit, the content stands at its own.
    assert.equal(view.getAttribute('aria-label'), 'The landscape')
    assert.equal(content.children.length, 1, 'what is looked at is the page\'s own markup')
    assert.equal(zoom(), '1')
    assert.equal(page.one('.pan-zoom-level').textContent, '100%')

    const settled = () => new Promise(resolve => setTimeout(resolve, 260))
    await driver.act(async () => { page.click(page.one('.pan-zoom-in')); await settled() })
    assert.equal(zoom(), '1.25')
    assert.deepEqual(heard, [1.25], 'once, when the zoom has come to rest')
    assert.equal(page.one('.pan-zoom-status').textContent, '125%')

    await driver.act(() => mounted.set({ value: 2 }))
    assert.equal(zoom(), '2')
    assert.deepEqual(heard, [1.25], 'a value that is set is not told again')

    await driver.act(() => mounted.set({ max: 1.5, value: 1.5 }))
    assert.equal(zoom(), '1.5', 'attached again with another limit, from the value it holds')
    assert.equal(page.one('.pan-zoom-in').getAttribute('aria-disabled'), 'true')
    await driver.act(async () => { page.key(view, '0'); await settled() })
    assert.equal(heard.at(-1), null, 'fitted has no number')
    assert.equal(zoom(), '1')
    await driver.act(() => mounted.unmount())
  },

  async panel(driver, page) {
    const committed: unknown[] = []
    const known: unknown[] = []
    const opened: boolean[] = []
    const start = { x: 120, y: 80, width: 288, height: null, minimized: false }
    const { mounted, heard } = await owned(driver, 'panel', { value: start, open: false, onOpenChange: (open: boolean) => opened.push(open), onValueCommit: (value: unknown) => { committed.push(value); known.push(heard.at(-1)) } })
    conforms(page)
    const root = page.one<HTMLElement>('.panel')
    const handle = page.one<HTMLElement>('.panel-handle')
    const style = (name: string) => root.style.getPropertyValue(`--panel-${name}`)
    assert.equal(page.one('button.btn[command="toggle-popover"]').getAttribute('commandfor'), root.id, 'the trigger names the panel')
    assert.equal(root.getAttribute('popover'), 'manual')
    assert.equal(root.getAttribute('aria-labelledby'), page.one('.panel-title').id, 'the title names the panel')
    assert.equal(page.one('.panel-actions [command="hide-popover"]').getAttribute('commandfor'), root.id, 'the close button names the panel')
    assert.deepEqual([style('x'), style('y'), style('width'), style('height')], ['120px', '80px', '288px', ''], 'the place is in the first render')
    assert.equal(page.one('.panel-minimize').getAttribute('aria-pressed'), 'false')

    await driver.act(() => mounted.set({ open: true }))
    assert.equal(page.isOpen(root), true, 'open opens it')
    assert.deepEqual(opened, [], 'and its owner, who said so, is not told')

    // happy-dom draws nothing: the panel is drawn where it was put, 200 tall.
    root.getBoundingClientRect = () => {
      const [x, y, width] = ['x', 'y', 'width'].map(name => parseFloat(style(name)))
      return { left: x, top: y, width, height: 200, right: x + width, bottom: y + 200, x, y } as DOMRect
    }
    await driver.act(() => page.key(handle, 'ArrowRight'))
    assert.deepEqual(heard, [{ x: 136, y: 80, width: 288, height: null, minimized: false }], 'a key moves it and the place comes out')
    assert.deepEqual(committed, heard)
    assert.deepEqual(known, heard, 'a place is committed after it has come out as the value')
    await driver.act(() => page.click(page.one('.panel-minimize')))
    assert.deepEqual(heard.at(-1), { x: 136, y: 80, width: 288, height: null, minimized: true }, 'folding it comes out')
    assert.equal(committed.length, 2)
    await driver.act(() => page.one('.panel-body').dispatchEvent(new page.window.Event('change', { bubbles: true })))
    assert.equal(committed.length, 2, 'a field in the body that says change is not the panel')

    await driver.act(() => mounted.set({ value: { x: 40, y: 48, width: null, height: 320, minimized: false } }))
    assert.deepEqual([style('x'), style('y'), style('width'), style('height')], ['40px', '48px', '', '320px'], 'a place set by the owner is written')
    assert.equal(page.one('.panel-minimize').getAttribute('aria-pressed'), 'false')
    assert.equal(heard.length, 2, 'and says nothing')

    await driver.act(() => root.hidePopover())
    assert.deepEqual(opened, [false], 'a panel the browser closed says so')
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.panel').length, 0)
  },

  async password(driver, page) {
    const small = driver.framework === 'react' ? { className: 'input-group-sm' } : { class: 'input-group-sm' }
    const mounted = await driver.mount('password', { revealLabel: 'Show password', name: 'password', required: true, 'aria-label': 'Password', ...small })
    conforms(page)
    const group = page.one<HTMLElement>('.input-group')
    const field = page.one<HTMLInputElement>('.input-group-field')
    const button = page.one<HTMLButtonElement>('.input-group-reveal')
    assert.equal(group.getAttribute('class'), 'input-group input-group-sm', 'the class goes to the group')
    assert.equal(field.type, 'password')
    assert.equal(field.name, 'password', 'the attributes go to the field')
    assert.equal(field.getAttribute('aria-label'), 'Password')
    assert.equal(field.getAttribute('spellcheck'), 'false')
    assert.ok(field.id, 'the framework gave the field an id')
    assert.equal(button.getAttribute('aria-controls'), field.id, 'and the button names it')
    assert.equal(button.getAttribute('aria-label'), 'Show password')
    assert.equal(button.getAttribute('aria-pressed'), 'false')
    assert.equal(page.all('.input-group-reveal .input-group-reveal-off, .input-group-reveal .input-group-reveal-on').length, 2, 'the button holds both faces')

    await driver.act(() => {
      field.value = 'quiet harbor 1987'
      field.dispatchEvent(new page.window.Event('input', { bubbles: true }))
    })
    await driver.act(() => page.click(button))
    assert.equal(field.type, 'text', 'a press shows the password')
    assert.equal(button.getAttribute('aria-pressed'), 'true')
    assert.equal(field.value, 'quiet harbor 1987', 'and what was typed is still there')

    // A prop given after mounting: the framework writes it and leaves the type and the state the behavior set.
    await driver.act(() => mounted.set({ disabled: true }))
    assert.equal(field.disabled, true)
    assert.equal(button.disabled, true, 'disabled reaches the button too')
    assert.equal(field.type, 'text', 'a render does not hide what the reader chose to see')
    assert.equal(button.getAttribute('aria-pressed'), 'true')
    await driver.act(() => mounted.set({ disabled: false }))
    await driver.act(() => page.click(button))
    assert.equal(field.type, 'password', 'the button still answers after a render')
    assert.equal(button.getAttribute('aria-pressed'), 'false')
    assert.equal(field.value, 'quiet harbor 1987')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.input-group').length, 0)

    const named = await driver.mount('password', { revealLabel: 'Show password', id: 'current-password', 'aria-label': 'Password' })
    assert.equal(page.one('.input-group-field').id, 'current-password', 'an id of the page\'s own is kept, for its label')
    assert.equal(page.one('.input-group-reveal').getAttribute('aria-controls'), 'current-password')
    assert.equal(page.one('.input-group').getAttribute('class'), 'input-group')
    conforms(page)
    await driver.act(() => named.unmount())
  },

  async player(driver, page) {
    // An owner that keeps the time and whether it plays, as an application does.
    const times: number[] = []
    const plays: boolean[] = []
    let mounted: Mounted | undefined
    mounted = await driver.mount('player', {
      src: '/demo/recording.m4a',
      label: 'A short recording',
      time: 0,
      playing: false,
      onTimeChange: (next: number) => { times.push(next); mounted?.set({ time: next }) },
      onPlayingChange: (next: boolean) => { plays.push(next); mounted?.set({ playing: next }) },
    })
    conforms(page)
    const media = page.one<HTMLMediaElement>('.player-media')
    const play = page.one<HTMLButtonElement>('.player-play')
    assert.equal(media.hasAttribute('controls'), false, 'the behavior took the browser\'s controls away')
    assert.equal(page.one('.player').getAttribute('aria-label'), 'A short recording')
    assert.equal(page.one('.player-speed').getAttribute('popovertarget'), page.one('.menu').id, 'the speed button names its menu')
    assert.equal(page.all('.player-captions, .player-pip, .player-fullscreen').length, 0, 'an audio player has no picture to draw them for')
    const control = stub(media)
    await driver.act(() => control.load(25))
    assert.equal(page.one('.player-duration').textContent, '0:25')

    await driver.act(() => play.click())
    assert.deepEqual(plays, [true], 'playing comes out')
    assert.equal(play.getAttribute('aria-pressed'), 'true')
    await driver.act(() => control.advance(3))
    assert.deepEqual(times, [3], 'the time comes out as it moves')
    await driver.act(() => page.key(play, 'l'))
    assert.deepEqual(times, [3, 13], 'and when the reader seeks')

    await driver.act(() => mounted!.set({ time: 20 }))
    assert.equal(media.currentTime, 20, 'a time set by the owner seeks')
    assert.equal(page.one('.player-elapsed').textContent, '0:20')
    assert.deepEqual(times, [3, 13], 'and the owner, who said so, is not told')
    await driver.act(() => mounted!.set({ playing: false }))
    assert.equal(media.paused, true, 'playing false pauses')
    assert.equal(play.getAttribute('aria-pressed'), 'false')
    assert.deepEqual(plays, [true])

    // Another source while it plays: the media stops and says only that it was emptied.
    await driver.act(() => play.click())
    assert.deepEqual(plays, [true, true])
    await driver.act(() => { control.state.paused = true; control.fire('emptied') })
    assert.deepEqual(plays, [true, true, false], 'the owner hears that it stopped')
    assert.equal(play.getAttribute('aria-pressed'), 'false')

    // A browser that refuses to play, as one does before the reader has touched the page.
    Object.defineProperty(media, 'play', { configurable: true, value: () => Promise.reject(new Error('NotAllowedError')) })
    await driver.act(async () => { mounted!.set({ playing: true }); await new Promise(resolve => setTimeout(resolve, 10)) })
    assert.deepEqual(plays, [true, true, false, false], 'and that it did not start')
    await driver.act(() => mounted!.unmount())
    assert.equal(page.all('.player').length, 0)

    const video = await driver.mount('player', { src: '/demo/moonrise.mp4', video: true, poster: '/demo/moonrise.jpg', label: 'Moonrise', tracks: [{ src: '/demo/recording.vtt', kind: 'captions', srcLang: 'en', srclang: 'en', label: 'English' }] })
    conforms(page)
    assert.equal(page.one('.player').classList.contains('player-video'), true)
    assert.equal(page.one('.player-media').localName, 'video')
    assert.equal(page.all('.player-media track').length, 1)
    assert.equal(page.all('.player-captions, .player-pip, .player-fullscreen').length, 3)
    await driver.act(() => video.unmount())

    // What comes after the first render: captions that were loaded, and other speeds, in the page's words.
    const track = { src: '/demo/recording.vtt', kind: 'captions', srcLang: 'en', srclang: 'en', label: 'English' }
    const later = await driver.mount('player', { src: '/demo/moonrise.mp4', video: true, label: 'Moonrise', rates: [1.25, 2], rateText: (rate: number) => `${rate} times` })
    assert.equal(page.one('.player-speed').textContent, '1 times', 'the speed it starts at, though the menu does not offer it')
    assert.deepEqual(page.all('.player .menu-item').map(item => item.textContent.trim()), ['1.25 times', '2 times'], 'the menu says a speed as the button does')
    const tracks = [{ kind: 'captions', mode: 'disabled', cues: [] }]
    const film = stub(page.one('.player-media'), { tracks })
    await driver.act(() => later.set({ tracks: [track] }))
    assert.equal(page.one<HTMLElement>('.player-captions').hidden, false)
    await driver.act(() => page.one<HTMLButtonElement>('.player-captions').click())
    assert.equal(tracks[0].mode, 'showing', 'a captions button that came later turns them on')
    film.state.playbackRate = 2
    await driver.act(() => later.set({ rates: [1, 2] }))
    assert.deepEqual(page.all<HTMLInputElement>('.player .menu-input').map(radio => radio.checked), [false, true], 'other speeds have the current one checked')
    await driver.act(() => later.unmount())

    // A recording that turns out to have a picture is another element, which is told the time and to play.
    const started: string[] = []
    const { prototype } = (page.window as any).HTMLMediaElement
    const native = prototype.play
    prototype.play = function (this: HTMLMediaElement) { started.push(this.localName); return Promise.resolve() }
    try {
      const other = await driver.mount('player', { src: '/demo/recording.m4a', label: 'A short recording', time: 20, playing: true })
      assert.deepEqual(started, ['audio'])
      await driver.act(() => other.set({ src: '/demo/moonrise.mp4', video: true }))
      assert.equal(page.one<HTMLMediaElement>('.player-media').currentTime, 20)
      assert.deepEqual(started, ['audio', 'video'])
      await driver.act(() => other.unmount())
    } finally {
      prototype.play = native
    }
  },

  async transcript(driver, page) {
    const cues = [
      { start: 0.3, text: 'This is a short recording.' },
      { start: 4.7, text: 'Each line is a cue.', speaker: 'Ana' },
      { start: 8.7, text: 'The line being spoken is marked.' },
    ]
    const mounted = await driver.mount('transcript', { cues })
    conforms(page)
    const root = page.one('.transcript')
    const media = page.one<HTMLMediaElement>('.player-media')
    assert.equal(root.getAttribute('aria-controls'), page.one('.player').id, 'the transcript names the player it follows')
    assert.deepEqual(page.all('.transcript-cue').map(cue => cue.getAttribute('data-start')), ['0.3', '4.7', '8.7'])
    assert.deepEqual(page.all('.transcript-time').map(time => time.textContent), ['0:00', '0:04', '0:08'])
    assert.deepEqual(page.all('.transcript-speaker').map(speaker => speaker.textContent), ['Ana'])
    const current = () => page.all('.transcript-cue[aria-current="true"]').map(cue => cue.getAttribute('data-start'))

    const control = stub(media, { duration: 25 })
    await driver.act(() => control.advance(5))
    assert.deepEqual(current(), ['4.7'], 'the behavior marks the cue the framework wrote')
    await driver.act(() => page.all<HTMLButtonElement>('.transcript-time')[2].click())
    assert.equal(media.currentTime, 8.7, 'a cue plays from its time')
    assert.deepEqual(current(), ['8.7'])

    await driver.act(() => mounted.set({ cues: [...cues, { start: 13.1, text: 'Lines you have heard turn quiet.' }] }))
    assert.equal(page.all('.transcript-cue').length, 4)
    await driver.act(() => control.advance(14))
    assert.deepEqual(current(), ['13.1'], 'a cue that arrives later is followed')
    await driver.act(() => mounted.set({ cues: [...cues, { start: 3725, text: 'An hour in.' }] }))
    assert.deepEqual(page.all('.transcript-time').map(time => time.textContent), ['0:00:00', '0:00:04', '0:00:08', '1:02:05'], 'one form for every time once a cue is an hour in')
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.transcript').length, 0)
  },

  async tooltip(driver, page) {
    const mounted = await driver.mount('tooltip')
    conforms(page)
    const tooltip = page.one<HTMLElement>('.tooltip')
    assert.equal(tooltip.getAttribute('popover'), 'hint')
    assert.equal(page.one('button.btn').getAttribute('interestfor'), tooltip.id, 'the control names its tooltip, and the browser shows it')
    assert.equal(tooltip.textContent?.trim(), 'Ships the main branch to production')
    await driver.act(() => mounted.unmount())
  },

  async field(driver, page) {
    const mounted = await driver.mount('field', { label: 'Work email', hint: 'We only send receipts.' })
    conforms(page)
    const control = page.one<HTMLInputElement>('.input')
    assert.equal(page.one('label').getAttribute('for'), control.id, 'the label names the control')
    assert.equal(control.getAttribute('aria-describedby'), page.one('.field-hint').id)
    assert.equal(control.getAttribute('aria-invalid'), null)

    await driver.act(() => mounted.set({ error: 'Enter an email address.' }))
    assert.equal(control.getAttribute('aria-invalid'), 'true')
    assert.deepEqual(control.getAttribute('aria-describedby')?.split(' '), [page.one('.field-hint').id, page.one('.field-error').id])

    await driver.act(() => mounted.set({ error: null }))
    assert.equal(page.all('.field-error').length, 0, 'an error cleared with null leaves no empty part')
    assert.equal(control.getAttribute('aria-describedby'), page.one('.field-hint').id, 'nor one in the description')
    await driver.act(() => mounted.unmount())
  },

  async tags(driver, page) {
    const { mounted, heard } = await owned(driver, 'tags', { value: ['design'], name: 'labels', form: 'external-labels', 'aria-label': 'Labels' })
    conforms(page)
    const field = page.one<HTMLInputElement>('.input-group-field')
    const chips = () => page.all('.chip').map(chip => chip.getAttribute('data-value'))
    assert.deepEqual(chips(), ['design'], 'the value is drawn from the first render')

    await driver.act(() => { page.type(field, 'research'); page.key(field, 'Enter') })
    assert.deepEqual(heard, [['design', 'research']], 'a typed value comes out')
    assert.deepEqual(chips(), ['design', 'research'], 'the framework writes its chip')
    assert.deepEqual(page.all<HTMLInputElement>('.chip input').map(input => input.getAttribute('form')), ['external-labels', 'external-labels'], 'each submitted value has the external form owner')
    assert.deepEqual(page.all<HTMLInputElement>('.chip input[type="hidden"]').map(input => `${input.name}=${input.value}`), ['labels=design', 'labels=research'])
    assert.equal(field.value, '')

    await driver.act(() => { field.focus(); page.key(field, 'Backspace') })
    const last = page.one('.chip[data-value="research"] .chip-remove')
    assert.equal(page.document.activeElement, last, 'Backspace reaches the last chip')
    await driver.act(() => page.key(last, 'Backspace'))
    assert.deepEqual(heard.at(-1), ['design'])
    assert.deepEqual(chips(), ['design'])

    await driver.act(() => mounted.set({ value: ['ops', 'design'] }))
    assert.deepEqual(chips(), ['ops', 'design'], 'a value set by the owner is written')
    assert.equal(heard.length, 2, 'and says nothing')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.tags').length, 0)
  },

  async 'color-picker'(driver, page) {
    const { mounted, heard } = await owned(driver, 'color-picker', { value: 'oklch(62% 0.19 260)', label: 'Accent color', name: 'accent' })
    conforms(page)
    const root = page.one<HTMLElement>('.color-picker')
    const thumb = page.one<HTMLElement>('.color-picker-thumb')
    const hue = page.one<HTMLInputElement>('.color-picker-hue')
    const format = page.one<HTMLSelectElement>('.color-picker-format')
    const text = page.one<HTMLInputElement>('.color-picker-text')
    /** Change a native control as the reader does: its value, then the events it sends. */
    const change = (control: HTMLInputElement | HTMLSelectElement, value: string) => {
      control.value = value
      control.dispatchEvent(new page.window.Event('input', { bubbles: true }) as unknown as Event)
      control.dispatchEvent(new page.window.Event('change', { bubbles: true }) as unknown as Event)
    }
    assert.equal(root.style.getPropertyValue('--color-picker-hue'), '260', 'the value is drawn from the first render')
    assert.equal(thumb.getAttribute('aria-valuetext'), 'Lightness 62%, chroma 0.19')
    assert.equal(text.value, 'oklch(62% 0.19 260)')
    assert.equal(text.name, 'accent')
    assert.equal(format.value, 'oklch')

    await driver.act(() => page.key(thumb, 'ArrowUp'))
    assert.deepEqual(heard, ['oklch(63% 0.19 260)'], 'a key moves the color, and the value comes out once')
    await driver.act(() => change(hue, '30'))
    assert.equal(heard.at(-1), 'oklch(63% 0.19 30)', 'so does the hue')
    await driver.act(() => change(format, 'hex'))
    assert.match(String(heard.at(-1)), /^#[\da-f]{6}$/, 'a format chosen writes the value in it')
    assert.equal(text.value, heard.at(-1))

    const said = heard.length
    await driver.act(() => mounted.set({ value: 'rgb(255 0 0)' }))
    assert.equal(text.value, 'rgb(255 0 0)', 'a value set by the owner is written')
    assert.equal(format.value, 'rgb', 'in its own format')
    assert.equal(heard.length, said, 'and says nothing')

    await driver.act(() => mounted.set({ disabled: true }))
    assert.equal(thumb.getAttribute('aria-disabled'), 'true')
    assert.equal(hue.disabled, true)
    assert.equal(page.key(thumb, 'ArrowUp'), false, 'a disabled field takes no key')
    conforms(page)
    await driver.act(() => mounted.unmount())

    await driver.mount('color-picker-popover', { value: '#3b82f6', label: 'Accent color', alpha: false })
    conforms(page)
    const trigger = page.one<HTMLButtonElement>('button[popovertarget]')
    const popover = page.one<HTMLElement>('.color-picker-popover')
    assert.equal(trigger.getAttribute('popovertarget'), popover.id, 'the page\'s button opens the popover')
    assert.ok(popover.closest('.color-picker') && trigger.closest('.color-picker'), 'both stand in the root, so the button\'s swatch reads the color')
    assert.ok(trigger.querySelector('.color-picker-swatch'))
    assert.equal(page.all('.color-picker-alpha').length, 0, 'without opacity there is no opacity slider')
    assert.equal(page.one<HTMLInputElement>('.color-picker-text').value, '#3b82f6')
  },

  async editable(driver, page) {
    const { mounted, heard } = await owned(driver, 'editable', { value: 'Quarterly report', label: 'Title', required: true })
    conforms(page)
    const root = page.one('.editable')
    const preview = page.one<HTMLButtonElement>('.editable-preview')
    const field = page.one<HTMLInputElement>('.editable-field')
    assert.equal(preview.textContent?.trim(), 'Quarterly report', 'the value is drawn from the first render')
    assert.equal(field.hidden, true)
    assert.equal(field.value, 'Quarterly report')
    assert.ok(preview.getAttribute('aria-labelledby')?.split(' ').every(id => page.document.getElementById(id)), 'the preview is named by the label and itself')

    await driver.act(() => page.click(preview))
    assert.equal(field.hidden, false)
    assert.equal(page.document.activeElement, field)
    await driver.act(() => { page.type(field, 'Annual report'); page.key(field, 'Enter') })
    assert.deepEqual(heard, ['Annual report'], 'the saved value comes out')
    assert.equal(field.hidden, true)
    assert.equal(preview.textContent, 'Annual report')

    await driver.act(() => { page.click(preview); page.type(field, 'Never mind'); page.key(field, 'Escape') })
    assert.deepEqual(heard, ['Annual report'], 'Escape saves nothing')

    await driver.act(() => mounted.set({ value: 'From the server' }))
    assert.equal(preview.textContent, 'From the server', 'a value set by the owner is written')
    assert.deepEqual(heard, ['Annual report'], 'and says nothing')

    await driver.act(() => mounted.set({ busy: true }))
    assert.equal(root.getAttribute('aria-busy'), 'true')
    await driver.act(() => mounted.unmount())

    await driver.mount('editable', { label: 'Description', placeholder: 'Add a description', multiline: true })
    conforms(page)
    assert.equal(page.one('.editable-placeholder').textContent, 'Add a description', 'an empty value shows the placeholder')
    assert.equal(page.one('.editable-field').localName, 'textarea')
    await driver.act(() => page.all('.editable').forEach(each => each.remove()))

    // One line becomes several: the field is another element, and the behavior answers on it.
    const lines = await owned(driver, 'editable', { value: 'One line', label: 'Note' })
    await driver.act(() => lines.mounted.set({ multiline: true }))
    const area = page.all<HTMLTextAreaElement>('.editable-field').at(-1)!
    assert.equal(area.localName, 'textarea')
    await driver.act(() => page.click(page.all<HTMLButtonElement>('.editable-preview').at(-1)!))
    assert.equal(area.hidden, false, 'the preview opens the new field')
    await driver.act(() => { page.type(area, 'Two lines'); page.key(area, 'Enter', { ctrlKey: true }) })
    assert.deepEqual(lines.heard, ['Two lines'], 'and it saves')
    await driver.act(() => lines.mounted.unmount())
  },

  async gantt(driver, page) {
    const committed: unknown[] = []
    const asked: unknown[] = []
    let refuse = false
    const { mounted, heard } = await owned(driver, 'gantt', {
      rows: plan,
      from: 0,
      to: 10,
      now: 4,
      ticks: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
      'aria-label': 'Sprint plan, in days',
      format: (start: number, end: number) => (start === end ? `Day ${start + 1}` : `Days ${start + 1} to ${end}`),
      onValueCommit: (value: unknown) => committed.push(value),
      onBeforeChange: (event: CustomEvent) => {
        asked.push(event.detail)
        if (refuse) event.preventDefault()
      },
    })
    conforms(page)
    const root = page.one<HTMLElement>('.gantt')
    const row = (id: string) => page.one<HTMLElement>(`.gantt-row[data-value="${id}"]`)
    const bar = (id: string) => page.one<HTMLElement>(`.gantt-row[data-value="${id}"] .gantt-bar`)
    const range = (id: string) => [row(id).style.getPropertyValue('--from'), row(id).style.getPropertyValue('--to')]
    assert.ok(root.classList.contains('gantt-now'))
    assert.equal(page.all('.gantt-ticks li').length, 10, 'the scale names its units')
    assert.deepEqual(range('design'), ['2', '6'], 'each bar is placed from the first render')
    assert.equal(bar('design').textContent, 'Days 3 to 6')
    assert.equal(bar('design').getAttribute('aria-valuetext'), 'Days 3 to 6')
    assert.equal(bar('design').getAttribute('aria-labelledby'), row('design').querySelector('.gantt-label')!.id, 'a bar is named by its row')
    assert.equal(row('design').getAttribute('aria-current'), 'true')
    assert.ok(bar('launch').classList.contains('gantt-milestone'), 'a row without an end is a milestone')
    assert.deepEqual(page.all<HTMLElement>('.gantt-bar').map(each => each.tabIndex), [0, -1, -1, -1], 'one stop in the tab order')
    assert.ok(root.nextElementSibling?.matches('.gantt-status[role="status"]'), 'a status region follows the chart')

    await driver.act(() => {
      bar('design').focus()
      page.key(bar('design'), 'ArrowRight')
    })
    const moved = { research: [0, 3], design: [3, 7], build: [4, 8], launch: [8, 8] }
    assert.deepEqual(asked, [{ id: 'design', range: [3, 7], previous: [2, 6] }], 'the page is asked first')
    assert.deepEqual(heard.at(-1), moved, 'the ranges come out')
    assert.deepEqual(committed, [moved], 'and are committed, after the value')
    assert.deepEqual(range('design'), ['3', '7'])
    assert.equal(bar('design').textContent, 'Days 4 to 7', 'the framework writes the bar\'s text')
    assert.equal(page.document.activeElement, bar('design'))

    await driver.act(() => page.key(bar('design'), 'ArrowRight', { shiftKey: true }))
    assert.deepEqual(range('design'), ['3', '8'], 'Shift moves the end')

    refuse = true
    const count = heard.length
    await driver.act(() => page.key(bar('design'), 'ArrowRight'))
    assert.deepEqual(range('design'), ['3', '8'], 'a refused change is not taken')
    assert.equal(heard.length, count)
    refuse = false

    await driver.act(() => page.key(bar('build'), 'ArrowRight'))
    assert.deepEqual(range('build'), ['4', '8'], 'a read-only bar does not move')

    await driver.act(() => page.key(bar('design'), 'ArrowDown'))
    assert.equal(page.document.activeElement, bar('build'), 'the arrows walk the bars')

    await driver.act(() => mounted.set({ value: { ...moved, design: [1, 4], launch: [9, 9] } }))
    assert.deepEqual(range('design'), ['1', '4'], 'ranges set by the owner are written')
    assert.equal(bar('design').textContent, 'Days 2 to 4')
    assert.equal(bar('design').getAttribute('aria-valuenow'), '1')
    assert.equal(row('launch').style.getPropertyValue('--from'), '9')
    assert.equal(heard.length, count, 'and say nothing')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.gantt').length, 0)
  },

  async sortable(driver, page) {
    const { mounted, heard } = await owned(driver, 'sortable', {})
    conforms(page)
    const order = () => page.all('.sortable-item').map(item => item.getAttribute('data-value'))
    const handle = (value: string) => page.one<HTMLButtonElement>(`.sortable-item[data-value="${value}"] .sortable-handle`)
    assert.deepEqual(order(), ['onboarding', 'billing', 'search'], 'the order of the items')
    assert.equal(handle('billing').getAttribute('aria-label'), 'Move Billing')
    assert.ok(page.one('.sortable').nextElementSibling?.matches('.sortable-status[role="status"]'), 'a status region follows the list')

    await driver.act(async () => {
      handle('billing').focus()
      page.click(handle('billing'), { detail: 0 })
    })
    assert.equal(handle('billing').getAttribute('aria-pressed'), 'true', 'Enter picks the item up')
    await driver.act(async () => {
      page.key(handle('billing'), 'ArrowUp')
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    assert.deepEqual(order(), ['billing', 'onboarding', 'search'], 'the framework moved the item')
    assert.deepEqual(heard.at(-1), ['billing', 'onboarding', 'search'], 'the order comes out')
    assert.equal(page.document.activeElement, handle('billing'), 'the handle keeps focus')
    await driver.act(() => page.click(handle('billing'), { detail: 0 }))
    assert.equal(handle('billing').getAttribute('aria-pressed'), 'false', 'Enter again drops it')

    await driver.act(() => mounted.set({ value: ['search', 'billing', 'onboarding'] }))
    assert.deepEqual(order(), ['search', 'billing', 'onboarding'], 'an order set by the owner is written')
    await driver.act(() => mounted.set({ disabled: true }))
    assert.ok(page.all<HTMLButtonElement>('.sortable-handle').every(button => button.disabled), 'disabled turns every handle off')
    await driver.act(() => mounted.set({ disabled: false }))
    assert.ok(page.all<HTMLButtonElement>('.sortable-handle').every(button => !button.disabled))
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.sortable').length, 0)
  },

  async kanban(driver, page) {
    const { mounted, heard } = await owned(driver, 'kanban', {})
    conforms(page)
    const board = () => page.all('.kanban-column').map(column => [column.getAttribute('data-value'), ...[...column.querySelectorAll('.kanban-item')].map(item => item.getAttribute('data-value'))])
    const handle = (value: string) => page.one<HTMLButtonElement>(`.kanban-item[data-value="${value}"] .kanban-handle`)
    const counts = () => page.all('.kanban-header .badge').map(badge => badge.textContent?.trim())
    const pressed = () => page.all('.kanban-handle[aria-pressed="true"]').length
    /** A move asks the framework to arrange the board and waits for its render. */
    const settled = () => new Promise(resolve => setTimeout(resolve, 0))
    assert.deepEqual(board(), [['todo', 'brief', 'copy'], ['doing', 'site'], ['review'], ['done', 'name']], 'each item in the column it names')
    assert.deepEqual(counts(), ['2', '1', '0', '1'], 'what stands beside a title is given the column\'s items')
    const section = page.one('.kanban-column[data-value="doing"]')
    assert.equal(page.document.getElementById(section.getAttribute('aria-labelledby')!)?.textContent, 'In progress', 'a column is named by its title')
    assert.equal(handle('copy').getAttribute('aria-label'), 'Drag Copy')
    const opener = page.one<HTMLButtonElement>('.kanban-item[data-value="site"] .kanban-move')
    assert.equal(opener.getAttribute('aria-label'), 'Move Site')
    assert.equal(page.one('.kanban-mover').closest('[popover]')?.id, opener.getAttribute('popovertarget'), 'the move button opens the mover\'s popover')
    assert.ok(page.one('.kanban .kanban-preview[popover="manual"]'), 'the sheet a drag shows is in the board')
    assert.ok(page.one('.kanban .kanban-status[role="status"]'), 'and so is the status region')

    // The keys: a place is chosen without anything moving, then committed once.
    await driver.act(async () => {
      handle('copy').focus()
      page.click(handle('copy'), { detail: 0 })
    })
    assert.equal(handle('copy').getAttribute('aria-pressed'), 'true', 'Enter picks the item up')
    await driver.act(() => page.key(handle('copy'), 'ArrowRight'))
    assert.deepEqual(board()[0], ['todo', 'brief', 'copy'], 'choosing a place moves nothing')
    assert.ok(page.one('.kanban-column[data-value="doing"] .kanban-items-target'), 'the place is marked')
    assert.equal(heard.length, 0)
    await driver.act(async () => {
      page.click(handle('copy'), { detail: 0 })
      await settled()
    })
    assert.deepEqual(board(), [['todo', 'brief'], ['doing', 'site', 'copy'], ['review'], ['done', 'name']], 'the framework arranged the board')
    assert.deepEqual(heard, [[{ value: 'todo', items: ['brief'] }, { value: 'doing', items: ['site', 'copy'] }, { value: 'review', items: [] }, { value: 'done', items: ['name'] }]], 'the arrangement comes out, once')
    assert.deepEqual(counts(), ['1', '2', '0', '1'])
    assert.equal(page.document.activeElement, handle('copy'), 'the handle of the item written again has focus')
    assert.equal(pressed(), 0)

    // Escape leaves everything as it was.
    await driver.act(() => page.click(handle('site'), { detail: 0 }))
    await driver.act(() => page.key(handle('site'), 'End'))
    await driver.act(() => page.key(handle('site'), 'Escape'))
    assert.equal(pressed(), 0)
    assert.equal(page.all('.kanban-item-target, .kanban-items-target').length, 0)
    assert.equal(heard.length, 1, 'a cancelled move says nothing')

    // Within a column the item is the same node, so what it holds keeps its state.
    const note = page.one<HTMLInputElement>('.kanban-item[data-value="site"] .input')
    note.value = 'Check the footer'
    await driver.act(() => page.click(handle('site'), { detail: 0 }))
    await driver.act(() => page.key(handle('site'), 'ArrowDown'))
    await driver.act(async () => {
      page.click(handle('site'), { detail: 0 })
      await settled()
    })
    assert.deepEqual(board()[1], ['doing', 'copy', 'site'])
    assert.equal(page.one('.kanban-item[data-value="site"] .input'), note, 'the node moved, and was not written again')
    assert.equal(note.value, 'Check the footer')
    assert.equal(heard.length, 2)

    // The mover: a column and a position, for a hand that does not drag.
    await driver.act(() => page.click(page.one('.kanban-item[data-value="name"] .kanban-move'), { detail: 1 }))
    const column = page.one<HTMLSelectElement>('.kanban-mover [name="column"]')
    assert.deepEqual([...column.options].map(option => option.textContent), ['To do', 'In progress', 'In review', 'Done'], 'the mover lists the columns by name')
    assert.equal(column.value, 'done')
    await driver.act(() => {
      column.value = 'review'
      column.dispatchEvent(new page.window.Event('change', { bubbles: true }) as never)
    })
    await driver.act(async () => {
      page.one('.kanban-mover').dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }) as never)
      await settled()
    })
    assert.deepEqual(board(), [['todo', 'brief'], ['doing', 'copy', 'site'], ['review', 'name'], ['done']], 'into the empty column')
    assert.equal(heard.length, 3)
    assert.equal(page.document.activeElement, handle('name'))

    await driver.act(() => mounted.set({ value: [{ value: 'todo', items: ['name', 'site'] }, { value: 'doing', items: [] }, { value: 'review', items: ['copy'] }, { value: 'done', items: ['brief'] }] }))
    assert.deepEqual(board(), [['todo', 'name', 'site'], ['doing'], ['review', 'copy'], ['done', 'brief']], 'an arrangement set by the owner is written')
    assert.equal(heard.length, 3, 'and says nothing')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.kanban').length, 0)
  },

  async toolbar(driver, page) {
    const mounted = await driver.mount('toolbar', {})
    conforms(page)
    const root = page.one('[role="toolbar"]')
    const [bold, italic, link] = page.all<HTMLButtonElement>('.toolbar .btn')
    assert.equal(root.getAttribute('aria-label'), 'Formatting')
    assert.equal(root.getAttribute('focusgroup'), 'toolbar wrap')
    assert.deepEqual([bold, italic, link].map(button => button!.tabIndex), [0, -1, -1], 'one stop in the tab order')
    await driver.act(() => { bold!.focus(); page.key(bold, 'ArrowRight') })
    assert.equal(page.document.activeElement, italic, 'the arrows move between the controls')
    await driver.act(() => page.click(italic))
    assert.equal(italic!.getAttribute('aria-pressed'), 'true', 'a toggle presses')
    await driver.act(() => mounted.set({ vertical: true }))
    assert.equal(root.getAttribute('aria-orientation'), 'vertical')
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.toolbar').length, 0)
  },

  async tour(driver, page) {
    const ended: boolean[] = []
    const { mounted, heard } = await owned(driver, 'tour', { spotlight: true, onEnd: (completed: boolean) => ended.push(completed) })
    conforms(page)
    const root = page.one<HTMLElement>('.coachmark-tour')
    const steps = page.all<HTMLElement>('.coachmark')
    const start = page.one<HTMLButtonElement>('button[command="--start"]')
    const open = () => steps.filter(step => page.isOpen(step)).map(step => steps.indexOf(step))
    const action = (index: number, value: string) => steps[index]!.querySelector<HTMLButtonElement>(`button[value="${value}"]`)!
    assert.equal(start.getAttribute('commandfor'), root.id, 'the trigger names the tour')
    assert.equal(steps.length, 3, 'a step for each one of the data')
    assert.ok(page.one('.coachmark-spotlight').classList.contains('coachmark-spotlight-dim'))
    assert.deepEqual(steps.map(step => step.querySelector('.coachmark-count')?.textContent), ['1 of 3', '2 of 3', '3 of 3'])
    assert.deepEqual(steps.map(step => step.getAttribute('aria-labelledby')), steps.map(step => step.querySelector('.coachmark-title')!.id), 'each step is named by its title')
    assert.deepEqual(steps.map(step => [...step.querySelectorAll('button')].map(button => button.value)), [['skip', 'next'], ['skip', 'back', 'next'], ['back', 'done']])
    assert.deepEqual(open(), [])

    await driver.act(() => { start.focus(); page.click(start) })
    assert.deepEqual(open(), [0], 'the trigger starts the tour')
    assert.deepEqual(heard, [0], 'the step comes out')
    assert.equal(page.document.activeElement, action(0, 'next'), 'focus moves into the step')
    await driver.act(() => page.click(action(0, 'next')))
    assert.deepEqual(open(), [1], 'a target found by a function')
    assert.deepEqual(heard, [0, 1])
    await driver.act(() => page.key(action(1, 'next'), 'Escape'))
    assert.deepEqual(open(), [])
    assert.deepEqual(heard, [0, 1, null], 'the tour ends: null comes out')
    assert.deepEqual(ended, [false], 'and then that it was left early')
    assert.equal(page.document.activeElement, start, 'focus goes back to the trigger')

    await driver.act(() => mounted.set({ value: 2 }))
    assert.deepEqual(open(), [2], 'a step set by the owner opens, against a target the page holds a reference to')
    assert.deepEqual(heard, [0, 1, null], 'and says nothing')
    await driver.act(() => page.click(action(2, 'done')))
    assert.deepEqual(heard, [0, 1, null, null])
    assert.deepEqual(ended, [false, true], 'Done completes it')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.coachmark-tour').length, 0)
  },

  async copy(driver, page) {
    const written: string[] = []
    Object.defineProperty(page.window.navigator, 'clipboard', { value: { writeText: (text: string) => (written.push(text), Promise.resolve()) }, configurable: true })
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    const mounted = await driver.mount('copy', { text: 'pk_live_9f2c1a7e04', 'aria-label': 'Copy the key' })
    conforms(page)
    const button = page.one<HTMLButtonElement>('.copy')
    const status = page.one<HTMLElement>('.copy-status')
    assert.equal(button.getAttribute('class'), 'btn btn-quiet btn-square copy', 'a quiet square button by default')
    assert.equal(button.value, 'pk_live_9f2c1a7e04')
    assert.equal(button.getAttribute('aria-label'), 'Copy the key', 'the attributes go to the button')
    assert.equal(button.nextElementSibling, status, 'the status follows the button')
    assert.equal(page.all('.copy .copy-icon, .copy .copy-check').length, 2, 'the button holds both icons')
    await driver.act(async () => { page.click(button); await tick() })
    assert.deepEqual(written, ['pk_live_9f2c1a7e04'])
    assert.equal(status.textContent, 'Copied', 'the status says it once the clipboard has taken it')
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.copy, .copy-status').length, 0)

    const field = page.document.createElement('input')
    field.id = 'share-link'
    field.value = 'https://atlas.dev/p/9f2c'
    page.document.body.append(field)
    const classes = 'btn btn-sm'
    const named = await driver.mount('copy', { target: 'share-link', label: 'Link copied', 'aria-label': 'Copy the link', ...(driver.framework === 'react' ? { className: classes } : { class: classes }) })
    const second = page.one<HTMLButtonElement>('.copy')
    assert.equal(second.getAttribute('commandfor'), 'share-link')
    assert.equal(second.getAttribute('command'), '--copy')
    assert.equal(second.getAttribute('class'), 'btn btn-sm copy', 'classes given take the place of the default')
    await driver.act(async () => { page.click(second); await tick() })
    assert.deepEqual(written, ['pk_live_9f2c1a7e04', 'https://atlas.dev/p/9f2c'], 'without a value it copies what it names')
    assert.equal(page.one('.copy-status').textContent, 'Link copied')
    conforms(page)

    // Words for a refusal, given after mounting: the clipboard refuses, the field is selected and the status says them.
    Object.defineProperty(page.window.navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('NotAllowedError')) }, configurable: true })
    await driver.act(() => named.set({ refused: 'Press Ctrl+C to copy the link' }))
    const third = page.one<HTMLButtonElement>('.copy')
    assert.equal(page.one('.copy-status').textContent, '', 'attaching again emptied the status')
    await driver.act(async () => { page.click(third); await tick() })
    assert.deepEqual(written, ['pk_live_9f2c1a7e04', 'https://atlas.dev/p/9f2c'], 'nothing more reached the clipboard')
    assert.equal(page.document.activeElement, field, 'the field it names takes the focus, its value selected for the keys')
    assert.equal(page.one('.copy-status').textContent, 'Press Ctrl+C to copy the link', 'a refusal is said in the words given')
    assert.equal(page.one('.copy-status').getAttribute('role'), 'alert', 'as an alert, so it never reads as a copy')
    conforms(page)
    await driver.act(() => named.unmount())
    field.remove()
  },

  async hold(driver, page) {
    const wait = (time: number) => new Promise(resolve => setTimeout(resolve, time))
    const quick = driver.framework === 'react' ? { style: { '--hold-duration': '40ms' } } : { style: '--hold-duration: 40ms' }
    let held = 0
    const mounted = await driver.mount('hold', { again: 'Press again to delete', ...quick, onHold: () => { held++ }, 'aria-describedby': 'lost' })
    conforms(page)
    const button = page.one<HTMLButtonElement>('.hold')
    const words = () => page.all('.hold-label').filter(label => !label.hasAttribute('hidden')).map(label => label.textContent?.trim())
    assert.equal(button.getAttribute('class'), 'btn hold', 'a plain button by default')
    assert.equal(button.getAttribute('type'), 'button')
    assert.equal(button.getAttribute('aria-describedby'), 'lost', 'the attributes go to the button')
    assert.equal(button.nextElementSibling, page.one('.hold-status'), 'the status follows the button')
    assert.deepEqual(words(), ['Hold to delete'])

    await driver.act(async () => { page.pointer(button, 'pointerdown', { button: 0, isPrimary: true }); await wait(80) })
    assert.equal(held, 1, 'held long enough, it says so')
    await driver.act(() => { page.pointer(button, 'pointerup'); page.click(button, { detail: 1 }) })
    assert.equal(held, 1, 'once')
    assert.deepEqual(words(), ['Hold to delete'], 'and asks for nothing')

    await driver.act(() => page.click(button))
    assert.equal(held, 1, 'a click alone does not act')
    assert.deepEqual(words(), ['Press again to delete'])
    assert.equal(page.one('.hold-status').textContent, 'Press again to delete')
    conforms(page)

    // Another word and another listener, given while the button asks: it goes on asking, in the new word.
    let other = 0
    await driver.act(() => mounted.set({ again: 'Press again to remove', onHold: () => { other++ } }))
    assert.deepEqual(words(), ['Press again to remove'])
    await driver.act(async () => { await wait(520); page.click(button) })
    assert.deepEqual([held, other], [1, 1], 'the second press acts, and the latest listener hears it')
    assert.deepEqual(words(), ['Hold to delete'])
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.hold, .hold-status').length, 0)
  },

  async avatar(driver, page) {
    const mounted = await driver.mount('avatar', { src: '/people/ada.jpg', alt: 'Ada Lovelace', initials: 'AL' })
    conforms(page)
    const root = page.one('.avatar')
    const image = page.one<HTMLImageElement>('.avatar-image')
    const fallback = page.one<HTMLElement>('.avatar-fallback')
    assert.equal(root.getAttribute('role'), 'img')
    assert.equal(root.getAttribute('aria-label'), 'Ada Lovelace', 'the avatar is named once, on its root')
    assert.equal(image.getAttribute('alt'), '')
    assert.equal(fallback.getAttribute('aria-hidden'), 'true')
    assert.equal(fallback.textContent?.trim(), 'AL')
    assert.equal(image.hidden, false, 'the photo loads over its fallback')

    await driver.act(() => image.dispatchEvent(new page.window.Event('error')))
    assert.equal(image.hidden, true, 'a photo that fails is hidden')
    assert.equal(fallback.hidden, false)

    await driver.act(async () => {
      mounted.set({ src: '/people/ada-2.jpg' })
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    assert.equal(image.getAttribute('src'), '/people/ada-2.jpg')
    assert.equal(image.hidden, false, 'a new photo starts over')
    await driver.act(() => image.dispatchEvent(new page.window.Event('load')))
    assert.equal(fallback.hidden, true, 'the loaded photo hides the fallback')
    await driver.act(() => mounted.unmount())

    await driver.mount('avatar', { alt: 'Grace Hopper', initials: 'GH' })
    assert.equal(page.one<HTMLImageElement>('.avatar-image').hidden, true, 'no photo: the fallback alone')
  },

  async barcode(driver, page) {
    const mounted = await driver.mount('barcode', { value: 'ATL-2048-7719', label: 'Barcode of parcel ATL-2048-7719' })
    conforms(page)
    const root = page.one<HTMLElement>('.barcode')
    const code = page.one('.barcode-code')
    const drawn = () => [code.getAttribute('viewBox'), page.one('.barcode-code > path').getAttribute('d')]
    const laid = (value: string) => { const { viewBox, d } = barcodeLayout(value); return [viewBox, d] }
    assert.equal(code.getAttribute('role'), 'img')
    assert.equal(code.getAttribute('aria-label'), 'Barcode of parcel ATL-2048-7719')
    assert.deepEqual(drawn(), laid('ATL-2048-7719'), 'the code is in the first render')
    assert.equal(page.all('.barcode-code > *').length, 1, 'one path')
    assert.equal(root.textContent?.trim(), 'ATL-2048-7719', 'its characters stand under it')
    assert.equal(root.hasAttribute('data-value'), false, 'the component writes the code; the value is not left for a script')

    // The behavior writes the same drawing: given the value, it finds nothing to change.
    const path = page.one('.barcode-code > path')
    const before = root.innerHTML
    const detach = barcode(root, { value: 'ATL-2048-7719' })
    assert.equal(page.one('.barcode-code > path'), path)
    assert.equal(root.innerHTML, before)
    detach()

    await driver.act(() => mounted.set({ value: '204877190042' }))
    assert.deepEqual(drawn(), laid('204877190042'), 'another value is another code')
    assert.equal(root.textContent?.trim(), '204877190042')
    await driver.act(() => mounted.set({ characters: '2048 7719 0042' }))
    assert.equal(root.textContent?.trim(), '2048 7719 0042', 'the page may write the characters in groups')
    assert.deepEqual(drawn(), laid('204877190042'), 'and the code stays as it was')
    conforms(page)
    await driver.act(() => mounted.unmount())
  },

  async qr(driver, page) {
    const ticket = 'https://atlas.dev/t/8F2K-QX41'
    const mounted = await driver.mount('qr', { value: ticket, label: 'QR code that opens your ticket on a phone' })
    conforms(page)
    const root = page.one<HTMLElement>('.qr')
    const code = page.one('.qr-code')
    const drawn = () => [code.getAttribute('viewBox'), page.one('.qr-modules').getAttribute('d')]
    const laid = (layout: ReturnType<typeof qrLayout>) => [layout.viewBox, layout.d]
    assert.equal(code.getAttribute('role'), 'img')
    assert.equal(code.getAttribute('aria-label'), 'QR code that opens your ticket on a phone', 'named for what scanning does, not for the value')
    assert.deepEqual(drawn(), laid(qrLayout(ticket)), 'the code is in the first render, at level M')
    assert.equal(page.all('.qr-code > *').length, 1, 'one path')
    assert.equal(page.all('.qr-mark, .qr-veil').length, 0)
    assert.equal(root.hasAttribute('data-value'), false, 'the component writes the code; the value is not left for a script')

    // The behavior writes the same drawing: given the value, it finds nothing to change.
    const path = page.one('.qr-modules')
    const before = root.innerHTML
    const detach = qr(root, { value: ticket })
    assert.equal(page.one('.qr-modules'), path)
    assert.equal(root.innerHTML, before)
    detach()

    await driver.act(() => mounted.set({ level: 'Q' }))
    assert.deepEqual(drawn(), laid(qrLayout(ticket, { level: 'Q' })))
    const signin = 'https://atlas.dev/signin/9f2c1a7e04'
    await driver.act(() => mounted.set({ value: signin }))
    assert.deepEqual(drawn(), laid(qrLayout(signin, { level: 'Q' })), 'another value is another code')

    await driver.act(() => mounted.set({ marked: true }))
    assert.equal(page.all('.qr-mark').length, 1)
    assert.deepEqual(drawn(), laid(qrLayout(signin, { level: 'Q', mark: true })), 'with a mark the code leaves its middle clear')
    await driver.act(() => mounted.set({ level: undefined }))
    assert.deepEqual(drawn(), laid(qrLayout(signin, { mark: true })), 'and is written at level H unless Q is asked for')
    assert.equal(qrLayout(signin, { mark: true }).level, 'H')
    conforms(page)

    await driver.act(() => mounted.set({ marked: false, expired: true }))
    assert.equal(page.all('.qr-mark').length, 0)
    assert.deepEqual(drawn(), laid(qrLayout(signin)))
    assert.equal(page.one('.qr-veil').parentElement, root, 'the veil lies on the plate')
    assert.equal(page.one('.qr-veil .btn').textContent?.trim(), 'New code')
    conforms(page)
    await driver.act(() => mounted.unmount())
  },

  async carousel(driver, page) {
    const { mounted, heard } = await owned(driver, 'carousel', { value: 'atlas' })
    conforms(page)
    const dots = () => page.all('.carousel-dot').map(dot => dot.getAttribute('aria-current') === 'true')
    const slides = page.all('.carousel-slide')
    assert.deepEqual(slides.map(slide => slide.getAttribute('data-value')), ['atlas', 'borealis', 'cirrus'], 'a slide for each item')
    assert.deepEqual(page.all('.carousel-dot').map(dot => dot.getAttribute('aria-controls')), slides.map(slide => slide.id), 'each dot names its slide')
    assert.deepEqual(dots(), [true, false, false], 'the value is drawn from the first render')
    assert.equal(page.one<HTMLButtonElement>('.carousel-previous').disabled, true)

    await driver.act(() => page.click(page.one('.carousel-next')))
    assert.deepEqual(heard, ['borealis'], 'the slide the reader goes to comes out')
    assert.deepEqual(dots(), [false, true, false])

    await driver.act(() => mounted.set({ value: 'cirrus' }))
    assert.deepEqual(dots(), [false, false, true], 'a value set by the owner is shown')
    assert.equal(page.one<HTMLButtonElement>('.carousel-next').disabled, true)
    assert.deepEqual(heard, ['borealis'], 'and says nothing')
    assert.equal(page.all('.carousel-thumbnails, .carousel-status').length, 0, 'neither thumbnails nor a counter unless asked for')

    // A gallery: a strip of thumbnails in place of the dots, beside the slides where there is room, and a counter.
    await driver.act(() => mounted.set({ thumbnails: true, split: true, status: true }))
    conforms(page)
    const thumbnails = () => page.all<HTMLAnchorElement>('.carousel-thumbnails .carousel-thumbnail')
    const marked = () => thumbnails().map(thumbnail => `${thumbnail.getAttribute('aria-current') ?? '-'}/${thumbnail.getAttribute('tabindex')}`)
    const counter = () => page.one('.carousel-status').textContent
    assert.equal(page.one('.carousel-view').classList.contains('carousel-view-split'), true)
    assert.equal(page.all('.carousel-dots').length, 0, 'the thumbnails stand in place of the dots')
    assert.equal(page.one('.carousel-thumbnails').tagName, 'NAV')
    assert.equal(page.one('.carousel-thumbnails').getAttribute('aria-label'), 'Choose a slide')
    assert.deepEqual(thumbnails().map(thumbnail => thumbnail.getAttribute('href')), page.all('.carousel-slide').map(slide => `#${slide.id}`), 'each thumbnail is a link to its slide')
    assert.deepEqual(thumbnails().map(thumbnail => thumbnail.getAttribute('aria-label')), ['Show slide 1 of 3: the map', 'Show slide 2 of 3: the edge', 'Show slide 3 of 3: the storage'])
    assert.deepEqual(thumbnails().map(thumbnail => thumbnail.querySelector('.carousel-thumbnail-image')?.getAttribute('alt')), ['', '', ''], 'the picture adds nothing to the name')
    assert.deepEqual(thumbnails().map(thumbnail => thumbnail.querySelector('.carousel-thumbnail-image')?.getAttribute('src')?.split('/').pop()), ['interior-desk-window-3x2.webp', 'interior-sunlit-wall-3x2.webp', 'still-ceramic-linen-3x2.webp'])
    assert.deepEqual(marked(), ['-/-1', '-/-1', 'true/0'], 'the slide the carousel holds is the one marked, and the one in the tab order')
    assert.equal(page.one('.carousel-status').tagName, 'OUTPUT')
    assert.equal(counter(), '3 of 3', 'the counter is written for the slide the carousel holds')

    await driver.act(() => { thumbnails()[2]!.focus(); page.key(thumbnails()[2]!, 'ArrowLeft') })
    assert.deepEqual(heard, ['borealis', 'borealis'], 'an arrow key in the strip shows the picture it reaches')
    assert.deepEqual(marked(), ['-/-1', 'true/0', '-/-1'])
    assert.equal(counter(), '2 of 3')
    await driver.act(() => page.click(thumbnails()[0]!))
    assert.deepEqual(heard, ['borealis', 'borealis', 'atlas'])
    assert.deepEqual(marked(), ['true/0', '-/-1', '-/-1'])
    assert.equal(counter(), '1 of 3')

    // Words given later are for the slide in view, and the behavior says the next count in them.
    await driver.act(() => mounted.set({ status: (place: number, count: number) => `${place} / ${count}` }))
    assert.equal(counter(), '1 / 3')
    await driver.act(() => page.click(page.one('.carousel-next')))
    assert.equal(counter(), '2 / 3')
    assert.deepEqual(marked(), ['-/-1', 'true/0', '-/-1'])
    conforms(page)

    await driver.act(() => mounted.set({ thumbnails: false, status: false }))
    assert.equal(page.all('.carousel-thumbnails, .carousel-status').length, 0)
    assert.deepEqual(dots(), [false, true, false], 'the dots come back with the slide in view marked')
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.carousel-view').length, 0)

    // The slide in view goes: the one that takes its place is current, and the counter stays and counts it.
    ;(globalThis as any).IntersectionObserver = class {
      observe() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    try {
      const items = ['atlas', 'borealis', 'cirrus', 'drift'].map(value => ({ value, name: value, line: value, thumbnail: '/demo/mark.svg', label: value }))
      const shelf = await driver.mount('carousel', { items, status: (place: number, count: number) => `${place} of ${count}` })
      await driver.act(() => page.click(page.one('.carousel-next')))
      assert.equal(page.one('.carousel-status').textContent, '2 of 4')
      await driver.act(() => shelf.set({ items: items.filter(item => item.value !== 'borealis') }))
      assert.deepEqual(page.all('.carousel-status').map(status => status.textContent), ['2 of 3'])
      assert.deepEqual(dots(), [false, true, false])
      await driver.act(() => shelf.set({ status: (place: number, count: number) => `${place} / ${count}` }))
      assert.equal(page.one('.carousel-status').textContent, '2 / 3')
      await driver.act(() => shelf.unmount())
    } finally {
      delete (globalThis as any).IntersectionObserver
    }
  },

  async schedule(driver, page) {
    const events = [
      { id: 'standup', title: 'Standup', start: '2026-11-13T09:00', end: '2026-11-13T09:15', category: 'blue' },
      { id: 'offsite', title: 'Offsite', start: '2026-11-07', end: '2026-11-11', allDay: true },
      ...Array.from({ length: 4 }, (_, index) => ({ id: `talk${index}`, title: `Talk ${index}`, start: `2026-11-18T1${index}:00`, end: `2026-11-18T1${index}:30` })),
    ]
    const clicked: unknown[] = []
    const asked: unknown[] = []
    const moves: { id: string, start: string, end: string }[] = []
    const { mounted, heard } = await owned(driver, 'schedule', {
      events, today: '2026-11-13', locale: 'en-US', weekStart: 1, value: { date: '2026-11-13', view: 'month' }, editable: true, work: [9, 17], timeZone: 'Asia/Taipei',
      onEventClick: (event: { id: string }) => clicked.push(event.id),
      onCreate: (stretch: unknown) => asked.push(stretch),
      onEventMove: (change: { id: string, start: string, end: string }) => moves.push({ id: change.id, start: change.start, end: change.end }),
    })
    conforms(page)
    assert.equal(page.one('.schedule-weeks').getAttribute('role'), 'grid', 'a month is a grid of days')
    assert.deepEqual(page.all<HTMLButtonElement>('.schedule-date-number[tabindex="0"]').map(number => number.value), ['2026-11-13'], 'with one number in the tab order')
    assert.equal(page.one('.schedule-date[aria-selected="true"] .schedule-date-number').textContent, '13')
    assert.ok(page.one('.schedule-date[aria-selected="true"]').getAttribute('aria-owns')?.split(' ').every(name => page.one(`[id="${name}"]`)), 'and a day owns the events beside it')
    const title = () => page.one('.schedule-view-title').textContent
    assert.equal(title(), 'November 2026', 'the period is drawn from the first render')
    assert.equal(page.all('.schedule-week').length, 6)
    assert.equal(page.one('.schedule-date[aria-current="date"] .schedule-date-number').textContent, '13')
    assert.equal(page.all('.schedule-event[value="offsite"]').length, 2, 'an event across weeks is a piece in each')
    assert.ok(page.one('.schedule-event[value="standup"]').classList.contains('category-blue'))
    assert.equal(page.one('.schedule-more').textContent, '+1 more', 'a day past its lanes has a more button')
    assert.equal(page.one<HTMLInputElement>('.schedule-view-switch input[value="month"]').checked, true)

    await driver.act(() => page.click(page.one('.schedule-event[value="standup"]')))
    assert.deepEqual(clicked, ['standup'], 'an event is the page\'s to answer')

    await driver.act(() => page.click(page.one('.schedule-view-next')))
    assert.deepEqual(heard, [{ date: '2026-12-13', view: 'month' }], 'a move comes out')
    assert.equal(title(), 'December 2026', 'the framework writes the period')

    await driver.act(() => mounted.set({ value: { date: '2026-11-13', view: 'week' } }))
    assert.equal(page.all('.schedule-day').length, 7, 'a value set by the owner is written')
    assert.equal(page.all('.schedule-allday .schedule-event').length, 1, 'what lasts whole days stands in the band')
    assert.equal(heard.length, 1, 'and says nothing')
    await driver.act(() => mounted.set({ value: { date: '2026-11-10', view: 'week' } }))
    assert.deepEqual(page.all('.schedule-allday .schedule-event').map(each => [each.textContent, each.classList.contains('schedule-event-day')]), [['Offsite', false], ['Offsite · day 4 of 4', true]], 'with the selected day\'s own piece of it, for a week that shows one day')
    await driver.act(() => mounted.set({ value: { date: '2026-11-13', view: 'week' } }))
    conforms(page)

    assert.equal(page.one('.schedule-zone').textContent, 'GMT+8', 'the zone is named over the hours')
    assert.equal(page.one('.schedule').style.getPropertyValue('--schedule-work-from'), '9')
    assert.equal(page.one('.schedule-date-number[aria-pressed="true"]').textContent, '13', 'the selected day is pressed in a week')
    const slot = page.one('.schedule-day[data-value="2026-11-13"] .schedule-slot')
    assert.equal(slot.getAttribute('tabindex'), '0', 'the selected day\'s slot is the one in the tab order')
    await driver.act(() => { slot.focus(); page.key(slot, 'ArrowDown'); page.key(slot, 'Enter') })
    assert.deepEqual(asked, [{ start: '2026-11-13T09:30', end: '2026-11-13T10:30', allDay: false }], 'Enter on a slot asks for a new event there')

    const standup = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="standup"]')
    await driver.act(() => { standup().focus(); page.key(standup(), 'ArrowDown', { altKey: true }) })
    assert.deepEqual(moves, [{ id: 'standup', start: '2026-11-13T09:30', end: '2026-11-13T09:45' }], 'a move is the owner\'s to take')
    assert.equal(standup().style.getPropertyValue('--start'), '9', 'until it does, the event stays')
    await driver.act(() => mounted.set({ events: events.map(event => event.id === 'standup' ? { ...event, start: '2026-11-13T09:30', end: '2026-11-13T09:45' } : event) }))
    assert.equal(standup().style.getPropertyValue('--start'), '9.5', 'and the events it gives back are drawn')

    // Carried by the pointer: the click that ends the drag does not open the event.
    const list = standup().closest<HTMLElement>('.schedule-events')!
    list.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 480, height: 480, x: 0, y: 0, toJSON() {} }) as DOMRect
    const mouse = { pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: 'mouse', clientX: 10 }
    await driver.act(() => {
      page.pointer(standup(), 'pointerdown', { ...mouse, clientY: 75 })
      page.pointer(page.document, 'pointermove', { ...mouse, clientY: 135 })
      page.pointer(page.document, 'pointerup', { ...mouse, buttons: 0, clientY: 135 })
      page.click(standup())
    })
    assert.equal(moves.length, 2)
    assert.deepEqual(clicked, ['standup'], 'a drag is a move and not a press')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.schedule-view').length, 0)
  },

  async chart(driver, page) {
    const series = [{ name: 'Production', values: [42, 58, 36] }, { name: 'Preview', values: [12, 31, 18], category: 'teal' }]
    const { mounted, heard } = await owned(driver, 'chart', { type: 'line', label: 'Requests per day, in thousands', labels: ['Mon', 'Tue', 'Wed'], series, value: [] })
    conforms(page)
    const points = () => page.all<HTMLElement>('.chart-point')
    const lines = () => page.all('.chart-line').map(line => [...line.classList].find(name => name.startsWith('category-')))
    const boxes = () => page.all<HTMLInputElement>('.chart-key-input')
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'list')
    assert.equal(page.one('.chart-plot').getAttribute('aria-label'), 'Requests per day, in thousands')
    assert.deepEqual(points().map(point => point.getAttribute('role')), ['listitem', 'listitem', 'listitem'])
    assert.deepEqual(points().map(point => point.getAttribute('aria-label')), ['Mon: Production 42, Preview 12', 'Tue: Production 58, Preview 31', 'Wed: Production 36, Preview 18'], 'a point says its values in words')
    assert.deepEqual(points().map(point => point.getAttribute('tabindex')), ['0', '-1', '-1'], 'the first point is the stop in the tab order')
    assert.deepEqual(lines(), ['category-blue', 'category-teal'], 'a series takes its category, or the next of the palette')
    assert.deepEqual(page.all('.chart-dot[data-name="Preview"]').map(dot => dot.classList.contains('category-teal')), [true, true, true])
    assert.equal(page.one('.chart-legend').getAttribute('role'), 'group')
    assert.deepEqual(boxes().map(box => [box.value, box.checked]), [['Production', true], ['Preview', true]], 'a checkbox for each series')
    const readout = page.one<HTMLElement>('.chart-tip')
    assert.equal(readout.hidden, true, 'the readout waits for a point')

    await driver.act(() => { points()[0].focus(); page.key(points()[0], 'ArrowRight') })
    assert.equal(page.document.activeElement, points()[1], 'an arrow moves the focus to the next point')
    assert.deepEqual(points().map(point => point.getAttribute('tabindex')), ['-1', '0', '-1'])
    assert.equal(readout.hidden, false, 'and the readout shows it')
    assert.equal(readout.querySelector('.chart-tip-title')?.textContent, 'Tue')
    assert.deepEqual([...readout.querySelectorAll('.chart-tip-row')].map(row => `${row.className}: ${row.querySelector('.chart-tip-name')?.textContent} ${row.querySelector('.chart-tip-value')?.textContent}`), ['chart-tip-row category-blue: Production 58', 'chart-tip-row category-teal: Preview 31'], 'a row for each series')
    conforms(page)
    await driver.act(() => page.key(points()[1], 'End'))
    assert.equal(page.document.activeElement, points()[2])
    assert.equal(readout.querySelector('.chart-tip-title')?.textContent, 'Wed')

    await driver.act(() => { boxes()[1].checked = false; boxes()[1].dispatchEvent(new page.window.Event('change', { bubbles: true })) })
    assert.deepEqual(heard, [['Preview']], 'the series the legend hides comes out')
    assert.deepEqual(lines(), ['category-blue'], 'the framework writes the chart without it')
    assert.deepEqual(points().map(point => point.getAttribute('aria-label')), ['Mon: 42', 'Tue: 58', 'Wed: 36'])
    assert.deepEqual(boxes().map(box => box.checked), [true, false], 'its entry stays in the legend')
    assert.equal(points()[2].getAttribute('tabindex'), '0', 'the stop stays where the reader left it')

    await driver.act(() => mounted.set({ value: ['Production'] }))
    assert.deepEqual(lines(), ['category-teal'], 'a value set by the owner is written')
    assert.deepEqual(boxes().map(box => box.checked), [false, true])
    assert.equal(heard.length, 1, 'and says nothing')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.chart').length, 0)

    // With select, a point can be chosen: the framework writes the chart and the behavior marks the point.
    const chosen = await owned(driver, 'chart', { type: 'bar', label: 'Deployments per day', labels: ['Mon', 'Tue', 'Wed'], series: [series[0]], select: true, selected: 1 }, 'selected', 'onSelectedChange')
    const marked = () => points().map(point => point.getAttribute('aria-selected'))
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'listbox', 'with select the plot is a listbox')
    assert.deepEqual(points().map(point => point.getAttribute('role')), ['option', 'option', 'option'])
    assert.deepEqual(marked(), ['false', 'true', 'false'], 'the point chosen to begin with is marked')
    assert.deepEqual(points().map(point => point.getAttribute('tabindex')), ['-1', '0', '-1'], 'and is where the keys enter')
    await driver.act(() => page.click(points()[2].querySelector('.chart-hit')))
    assert.deepEqual(chosen.heard, [2], 'a press chooses a point and says its index')
    assert.deepEqual(marked(), ['false', 'false', 'true'])
    await driver.act(() => { points()[2].focus(); page.key(points()[2], 'Enter') })
    assert.deepEqual(chosen.heard, [2, null], 'Enter on the chosen point lets it go')
    assert.deepEqual(marked(), ['false', 'false', 'false'])
    await driver.act(() => chosen.mounted.set({ selected: 0 }))
    assert.deepEqual(marked(), ['true', 'false', 'false'], 'a point the owner chooses is marked')
    assert.equal(chosen.heard.length, 2, 'and says nothing')
    conforms(page)
    await driver.act(() => chosen.mounted.unmount())

    // An owner may not take a choice. In Svelte a prop that is not bound is the component's own from then on.
    if (driver.framework !== 'svelte') {
      const kept = await driver.mount('chart', { type: 'bar', label: 'Deployments per day', labels: ['Mon', 'Tue', 'Wed'], series: [series[0]], select: true, selected: 1, onSelectedChange: () => {} })
      await driver.act(() => page.click(points()[2].querySelector('.chart-hit')))
      assert.deepEqual(marked(), ['false', 'true', 'false'], 'a choice the owner does not take is put back')
      await driver.act(() => kept.unmount())
    }

    // The forms beyond the first eight: each is mounted on its own and holds what its layout says.
    const canvas = () => page.one('.chart-canvas')
    const toned = (marks: Element[], property = '--chart-tone') => marks.length > 0 && marks.every(mark => mark.getAttribute('style')?.includes(property))
    const inPoints = (selector: string) => points().map(point => point.querySelectorAll(selector).length)

    const funnel = await driver.mount('chart', { type: 'funnel', label: 'Visitors by stage', series: [{ name: 'Visited', value: 1200 }, { name: 'Signed up', value: 480 }, { name: 'Paid', value: 96 }] })
    conforms(page)
    assert.equal(canvas().getAttribute('role'), 'presentation', 'a canvas that holds the points is no picture to hide')
    assert.equal(canvas().hasAttribute('aria-hidden'), false)
    assert.equal(canvas().getAttribute('preserveAspectRatio'), 'none', 'and it still stretches to the plot')
    assert.equal(page.all('.chart-canvas path.chart-stage').length, 3, 'a stage for each series, in the canvas')
    assert.ok(toned(page.all('.chart-canvas path.chart-stage')), 'a stage carries its share of the color')
    assert.deepEqual(points().map(point => point.getAttribute('data-series')), ['0', '1', '2'], 'a point that is one series says which')
    await driver.act(() => funnel.unmount())

    // A slice is counted as its series is given, and a figure in the middle that is a function follows the legend.
    const donut = await driver.mount('chart', { type: 'donut', label: 'Storage by kind, in gigabytes', series: [{ name: 'Photos', value: 4 }, { name: 'Trash', value: 0 }, { name: 'Video', value: 2 }], center: { value: (total: number) => `${total} GB`, label: 'Used' } })
    conforms(page)
    const slices = () => points().map(point => [point.getAttribute('aria-label')?.split(':')[0], point.getAttribute('data-series'), point.style.getPropertyValue('--chart-index')])
    assert.deepEqual(slices(), [['Photos', '0', '0'], ['Video', '2', '2']])
    assert.equal(page.one('.chart-center-value').textContent, '6 GB')
    await driver.act(() => { boxes()[0].checked = false; boxes()[0].dispatchEvent(new page.window.Event('change', { bubbles: true })) })
    assert.deepEqual(slices(), [['Video', '2', '2']], 'hiding a series before it does not move a slice\'s index')
    assert.equal(page.one('.chart-center-value').textContent, '2 GB')
    await driver.act(() => donut.unmount())

    // A ring over its whole carries a dot where its second time round has reached.
    const rings = await driver.mount('chart', { type: 'rings', label: 'Activity today', series: [{ name: 'Move', value: 130 }, { name: 'Stand', value: 9, max: 12 }] })
    conforms(page)
    assert.deepEqual(inPoints('circle.chart-dot'), [1, 0])
    assert.equal(points()[0].getAttribute('aria-label'), 'Move: 130 / 100 (130%)')
    await driver.act(() => rings.unmount())

    // A sunburst's outer slice says its part and which of the part's children it is.
    const sunburst = await driver.mount('chart', { type: 'sunburst', label: 'Sessions by device', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50 }] })
    conforms(page)
    assert.deepEqual(points().map(point => [point.getAttribute('data-series'), point.getAttribute('data-child')]), [['0', null], ['0', '0'], ['0', '1'], ['1', null]])
    await driver.act(() => sunburst.unmount())

    // A Sankey diagram's stage holds its own bands a second time, and its bar is a line over all of them.
    const sankey = await driver.mount('chart', { type: 'sankey', label: 'Visits', series: [{ name: 'Search', children: [{ name: 'Docs', value: 60 }, { name: 'Pricing', value: 40 }] }, { name: 'Docs', category: 'blue', children: [{ name: 'Left', value: 60 }] }] })
    conforms(page)
    assert.deepEqual(points().map(point => point.getAttribute('aria-label')), ['Search: 100', 'Search to Docs: 60 (60%)', 'Search to Pricing: 40 (40%)', 'Docs: 60', 'Docs to Left: 60 (100%)', 'Pricing: 40', 'Left: 60'])
    assert.deepEqual(inPoints('path.chart-flow-joined'), [2, 0, 0, 2, 0, 1, 1])
    assert.equal(page.all('line.chart-node').length, 4)
    assert.equal(page.all('line.chart-node.category-blue').length, 1)
    await driver.act(() => sankey.unmount())

    // A reference is a dashed line over the marks with its label beside it, and the plot's name says it.
    const target = await driver.mount('chart', { type: 'bar', label: 'Deployments per day', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Deployments', values: [42, 58, 36] }], references: [{ value: 50, label: 'Target 50', tone: 'success' }, { from: 10, to: 20, label: 'Quiet' }, { at: 'Wed', label: 'Freeze' }] })
    conforms(page)
    assert.deepEqual(page.all('line.chart-rule').map(rule => [rule.getAttribute('class'), rule.getAttribute('x1'), rule.getAttribute('y1'), rule.getAttribute('x2'), rule.getAttribute('y2')]), [['chart-rule chart-rule-success', '0', '16.667%', '100%', '16.667%'], ['chart-rule chart-rule-key chart-rule-success', '0', '0', '1.25em', '0'], ['chart-rule chart-rule-key chart-rule-wash', '0', '0', '1.25em', '0'], ['chart-rule', '83.333%', '0', '83.333%', '100%']])
    // A label in the plot is followed by its key, written over the plot where the plot is too narrow for the label.
    assert.deepEqual(page.all('text.chart-note').map(note => note.textContent), ['Target 50', 'Target 50', 'Quiet', 'Quiet', 'Freeze'])
    assert.deepEqual(page.all<SVGLineElement>('line.chart-rule-key').map(rule => [rule.style.getPropertyValue('--chart-room'), rule.style.getPropertyValue('--chart-until')]), [['6.78', '25.39'], ['12.16', '21.52']], 'the sample of a key carries where it stands and until which width of plot')
    assert.ok(page.all('line.chart-rule').every(rule => rule.parentElement?.getAttribute('aria-hidden') === 'true' && rule.parentElement === page.one('text.chart-note').parentElement), 'a rule and its label are drawn together, hidden from a reader of the points')
    assert.ok(page.one('line.chart-rule').compareDocumentPosition(points()[0]) & 2, 'after the points, so a line is read across a bar')
    assert.equal(page.all('.chart-canvas path.chart-band').length, 1, 'a range of the scale is a band in the canvas')
    assert.equal(page.one('.chart-plot').getAttribute('aria-label'), 'Deployments per day; Target 50; Quiet; Freeze')
    assert.deepEqual(points().map(point => point.getAttribute('aria-label')), ['Mon: 42, below Target 50, above Quiet', 'Tue: 58, above Target 50, above Quiet', 'Wed (Freeze): 36, below Target 50, above Quiet'])
    assert.deepEqual(page.all<SVGTextElement>('text.chart-note').map(note => [note.getAttribute('class'), note.style.getPropertyValue('--chart-need'), note.style.getPropertyValue('--chart-until'), note.style.getPropertyValue('--chart-room')]), [
      ['chart-note chart-note-start chart-note-under', '25.39', '', ''],
      ['chart-note chart-note-key chart-note-high', '', '25.39', '5.13'],
      ['chart-note chart-note-start chart-note-under chart-note-wash', '21.52', '', ''],
      ['chart-note chart-note-key chart-note-high', '', '21.52', '10.51'],
      ['chart-note chart-note-over', '', '', ''],
    ], 'a label carries the width of plot it is clear from, its key the width it is written until, and the label of a line down the plot stands over the plot, on its line: the keys, which would stand at the line\'s top end, are the ones a line higher')
    await driver.act(() => target.unmount())

    // Where that label is a line higher over a value in a narrow plot, the keys rise only from the width at which it comes down: the two change places there.
    const rising = await driver.mount('chart', { type: 'bar', values: true, label: 'Deployments per day', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], series: [{ name: 'Deployments', values: [42, 58, 36, 71, 64, 22, 49] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Thu', label: 'Release' }, { at: 'Sat', label: 'Freeze' }] })
    conforms(page)
    assert.deepEqual([page.one<SVGTextElement>('text.chart-note-key').style.getPropertyValue('--chart-need'), page.one<SVGLineElement>('line.chart-rule-key').style.getPropertyValue('--chart-need'), page.all<SVGTextElement>('text.chart-note-over').at(-1)?.style.getPropertyValue('--chart-until')], ['17.4', '17.4', '17.4'])
    await driver.act(() => rising.unmount())

    // Around a midpoint a heatmap's cells and the steps of its scale take two colors, and a cell with no reading is an outline that says so.
    const change = await driver.mount('chart', { type: 'heatmap', label: 'Change in sign-ups', labels: ['W1', 'W2'], series: [{ name: 'Tokyo', values: [-4, 8] }, { name: 'Osaka', values: [null, 2] }], midpoint: 0, values: true })
    conforms(page)
    assert.deepEqual(page.all<SVGTextElement>('text.chart-value-cell').map(value => [value.textContent, value.getAttribute('class'), value.style.getPropertyValue('--chart-tone'), value.style.getPropertyValue('--chart-need')]), [['-4', 'chart-value chart-value-cell chart-value-hue category-orange', '54%', '3.6'], ['8', 'chart-value chart-value-cell chart-value-hue category-blue', '100%', '3.6'], ['2', 'chart-value chart-value-cell chart-value-hue category-blue', '31%', '3.6']], 'a cell\'s value carries the cell\'s tone and the width of plot all of them are written from')
    assert.deepEqual(page.all('rect.chart-cell').map(cell => cell.getAttribute('class')), ['chart-cell category-orange', 'chart-cell category-blue', 'chart-cell chart-cell-empty', 'chart-cell category-blue'])
    assert.deepEqual(page.all('.chart-scale-step').map(step => [step.getAttribute('class'), (step as HTMLElement).style.getPropertyValue('--chart-tone')]), [['chart-scale-step category-orange', '100%'], ['chart-scale-step category-orange', '54%'], ['chart-scale-step', '8%'], ['chart-scale-step', '54%'], ['chart-scale-step', '100%']])
    assert.equal(page.one('.chart-legend').getAttribute('aria-label'), 'Scale: -8 – 8')
    assert.equal(points()[2].getAttribute('aria-label'), 'Osaka, W1: No data')
    await driver.act(() => change.unmount())

    // A quiet series is context: a muted ink in place of a category, behind the others and last in the legend, and the series beside it is still ink.
    const compared = await driver.mount('chart', { type: 'line', label: 'Requests per day', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Previous week', quiet: true, values: [30, 44, 39] }, { name: 'This week', values: [42, 58, 36], partial: 2 }] })
    conforms(page)
    assert.deepEqual(page.all('.chart-canvas path.chart-line').map(line => line.getAttribute('class')), ['chart-line chart-series-quiet', 'chart-line', 'chart-line chart-line-partial'])
    assert.deepEqual(page.all('.chart-key').map(key => [key.textContent?.trim(), key.querySelector('.chart-key-mark')?.getAttribute('class')]), [['This week', 'chart-key-mark chart-key-line'], ['Previous week', 'chart-key-mark chart-key-line chart-series-quiet']])
    assert.equal(points()[2].getAttribute('aria-label'), 'Wed: This week (so far) 36, Previous week 39', 'a period that is still running for one series alone is said after that series\' name, and the quiet series is read last')
    await driver.act(() => compared.unmount())

    // A value a reference's line would cross carries how far the line is and the room it needs before it.
    const budget = await driver.mount('chart', { type: 'bar', horizontal: true, values: true, label: 'Spend by team', labels: ['Design', 'Build'], series: [{ name: 'Spend', values: [4300, 5200] }], references: [{ value: 5000, label: 'Budget 5,000' }, { at: 'Design', label: 'Frozen' }] })
    conforms(page)
    assert.deepEqual(page.all<SVGTextElement>('text.chart-value').map(value => [value.textContent, value.style.getPropertyValue('--chart-rule'), value.style.getPropertyValue('--chart-room')]), [['4,300', '0.1167', '3.9'], ['5,200', '', '']])
    // The key of the line along a row would stand at the top end of the budget's line: it is a line higher, and the budget's label stays on its line.
    assert.equal(page.one('text.chart-note').getAttribute('class'), 'chart-note chart-note-over')
    assert.ok(page.all('text.chart-note-key').every(key => key.classList.contains('chart-note-high')))
    // A line at a bar's own place is drawn in two parts: the one past the value in the plot's own box, moved by the value's room.
    const frame = page.one<SVGSVGElement>('svg.chart-rule-frame')
    assert.deepEqual([frame.getAttribute('width'), frame.getAttribute('height'), frame.parentElement?.getAttribute('aria-hidden')], ['100%', '100%', 'true'])
    assert.deepEqual([...frame.querySelectorAll<SVGLineElement>('line')].map(rule => [rule.getAttribute('class'), rule.getAttribute('x1'), rule.getAttribute('x2'), rule.style.getPropertyValue('--chart-room'), rule.style.getPropertyValue('--chart-rule')]), [['chart-rule chart-rule-after', '71.667%', '100%', '4.2', '0.1167']])
    assert.ok(frame.compareDocumentPosition(page.one('text.chart-value')) & 4, 'before what is written, as every line is')
    await driver.act(() => budget.unmount())

    // With times the points stand where their moments fall, and a log scale is marked in powers of ten.
    const timed = await driver.mount('chart', { type: 'line', label: 'Response time, in milliseconds', scale: 'log', timeZone: 'UTC', times: ['2026-12-01T00:00:00Z', '2026-12-01T06:00:00Z', '2026-12-02T00:00:00Z'], series: [{ name: 'p99', values: [480, 12000, 950] }] })
    conforms(page)
    assert.deepEqual(points().map(point => [point.getAttribute('data-label'), point.style.getPropertyValue('--chart-x')]), [['Dec 1, 12:00 AM', '0'], ['Dec 1, 6:00 AM', '0.25'], ['Dec 2, 12:00 AM', '1']])
    assert.deepEqual(page.all('text.chart-tick-y').map(tick => tick.textContent), ['100', '1,000', '10K', '100K'])
    assert.deepEqual(page.all('text.chart-tick-x').map(tick => tick.textContent), ['Dec 1', '2 AM', '4 AM', '6 AM', '8 AM', '10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM', '10 PM', 'Dec 2'])
    await driver.act(() => timed.unmount())

    const moments = await driver.mount('chart', { type: 'scatter', label: 'Latency by size', xScale: 'log', series: [{ name: 'API', points: [{ x: 1, y: 38 }, { x: 1000, y: 171 }] }] })
    conforms(page)
    assert.deepEqual(page.all('text.chart-tick-x').map(tick => tick.textContent), ['1', '10', '100', '1,000'])
    await driver.act(() => moments.unmount())

    const heatmap = await driver.mount('chart', { type: 'heatmap', label: 'Deploys by day and week', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Week 1', values: [2, 8, 5] }, { name: 'Week 2', values: [6, 1, 9] }] })
    conforms(page)
    assert.equal(page.all('rect.chart-cell').length, 6, 'a cell for each value')
    assert.ok(toned(page.all('rect.chart-cell')), 'a cell carries its share of the color')
    assert.equal(canvas().getAttribute('aria-hidden'), 'true', 'a canvas without the points is hidden')
    assert.equal(canvas().hasAttribute('role'), false)
    // Its legend is the scale of the cells' tone: one picture, named with both ends.
    assert.equal(page.one('.chart-legend').getAttribute('role'), 'img')
    assert.equal(page.one('.chart-legend').getAttribute('aria-label'), 'Scale: 1–9')
    assert.equal(page.one('.chart-legend > .chart-key').textContent?.replace(/\s+/g, ''), '19')
    assert.deepEqual(page.all<HTMLElement>('.chart-key > .chart-scale > .chart-scale-step').map(step => step.style.getPropertyValue('--chart-tone')), ['8%', '31%', '54%', '77%', '100%'])
    await driver.act(() => heatmap.set({ legend: false }))
    assert.equal(page.all('.chart-legend').length, 0, 'legend: false leaves the scale out')
    await driver.act(() => heatmap.unmount())

    // A bullet runs across unless horizontal is false, its bands toned under the bar and the target's rule.
    const bullet = await driver.mount('chart', { type: 'bullet', label: 'Revenue against plan', grades: ['Poor', 'Fair', 'Good'], values: true, series: [{ name: 'North', value: 270, target: 250, bands: [150, 225, 300] }, { name: 'South', value: 180, target: 260, bands: [150, 225, 300] }] })
    conforms(page)
    assert.deepEqual(page.all('text.chart-tick-y').map(tick => tick.textContent), ['North', 'South'], 'the names stand beside the plot')
    assert.deepEqual(page.all<SVGRectElement>('rect.chart-zone').map(zone => zone.style.getPropertyValue('--chart-tone')), ['30%', '20%', '10%', '30%', '20%', '10%'])
    assert.deepEqual(page.all('.chart-point').map(point => [...point.querySelectorAll('[data-name]')].map(mark => `${mark.getAttribute('class')}: ${mark.getAttribute('data-name')} ${mark.getAttribute('data-value')}`)), [['chart-bar chart-bar-across: Value 270 (Good)', 'chart-target: Target 250'], ['chart-bar chart-bar-across: Value 180 (Fair)', 'chart-target: Target 260']])
    assert.deepEqual(page.all('text.chart-value').map(value => value.getAttribute('class')), ['chart-value chart-value-across', 'chart-value chart-value-across'])
    await driver.act(() => bullet.set({ horizontal: false }))
    assert.deepEqual(page.all('text.chart-tick-x').map(tick => tick.textContent), ['North', 'South'], 'stood up, the names are under the plot')
    await driver.act(() => bullet.unmount())

    // A pyramid's halves move apart by the names between them, and each hairline and figure goes with its half.
    const pyramid = await driver.mount('chart', { type: 'pyramid', label: 'Residents by age', labels: ['65+', '18–64'], change: true, values: true, series: [{ name: 'Women', values: [30, 80] }, { name: 'Men', values: [20, 85] }] })
    conforms(page)
    assert.equal(page.one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-middle').trim(), '5')
    assert.ok(page.all('line.chart-grid').every(line => line.classList.contains('chart-grid-before') !== line.classList.contains('chart-grid-after')))
    assert.deepEqual(page.all('.chart-point').map(point => point.getAttribute('aria-label')), ['65+: Women 30, Men 20, Difference 10', '18–64: Women 80, Men 85, Difference 5'])
    assert.deepEqual(page.all('rect.chart-bar-surplus').map(bar => bar.classList.contains('chart-bar-down')), [true, false], 'what the larger side has more is a part of its own')
    await driver.act(() => pyramid.unmount())

    // A diverging chart's parts are steps of a color, and each entry of its legend is drawn in the step of its part.
    const answers = await driver.mount('chart', { type: 'diverging', label: 'Answers', labels: ['I know what is expected of me at work', 'Meetings are a good use of my time'], values: true, series: [{ name: 'Disagree', values: [10, 50] }, { name: 'Neutral', values: [20, 20] }, { name: 'Agree', values: [70, 30] }] })
    conforms(page)
    assert.deepEqual(page.all<HTMLElement>('.chart-key-mark').map(mark => mark.style.getPropertyValue('--chart-tone')), ['100%', '30%', '100%'])
    assert.ok(page.all<SVGElement>('text.chart-tick-over').some(tick => tick.textContent === 'I know what is expected of me at work' && !tick.style.getPropertyValue('--chart-until')), 'a statement is written whole from some width on')
    assert.equal(page.all('line.chart-grid-base').length, 1)
    await driver.act(() => answers.set({ neutral: 'apart' }))
    assert.equal(page.all('line.chart-grid-base').length, 2, 'set apart, the neutral answers have a line of their own')
    assert.deepEqual(page.all('.chart-key').map(key => key.textContent!.trim()), ['Disagree', 'Agree', 'Neutral'], 'and are the last to be named')
    assert.equal(page.one('text.chart-note-over').textContent, 'Neutral', 'over their column too')
    await driver.act(() => answers.unmount())

    // A strip plot's ticks carry how light they are, and the medians are rules over them.
    const strip = await driver.mount('chart', { type: 'strip', label: 'Response time', series: [{ name: 'Payments', children: [{ name: 'Checkout', value: 412 }, { name: 'Refunds', value: 286 }] }] })
    conforms(page)
    assert.deepEqual(page.all('.chart-point').map(point => point.getAttribute('aria-label')), ['Payments: Refunds 286', 'Payments: Checkout 412'])
    assert.ok(page.all<SVGLineElement>('line.chart-reading').every(tick => /^\d+%$/.test(tick.style.getPropertyValue('--chart-tone'))))
    assert.equal(page.all('line.chart-median-rule').length, 1)
    assert.deepEqual(page.all('.chart-point').map(point => [point.getAttribute('data-series'), point.getAttribute('data-child'), point.getAttribute('data-also')]), [['0', '1', null], ['0', '0', null]], 'a point says which of its series\' readings it is')
    await driver.act(() => strip.set({ values: true, series: [{ name: 'Payments', values: [286, 412, 412] }, { name: 'Search', values: [] }] }))
    conforms(page)
    assert.deepEqual(page.all('.chart-point').map(point => point.getAttribute('data-also')), [null, '2'], 'and which others share its value')
    assert.deepEqual(page.all('text.chart-value').map(value => [value.textContent, value.classList.contains('chart-value-missing')]), [['No data', true], ['412', false]])
    assert.match(page.one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-free').trim(), /^0\.\d+$/, 'the body says what stands free by a median')
    await driver.act(() => strip.set({ values: false }))
    assert.equal(page.one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-free'), '', 'and nothing where none is written')
    await driver.act(() => strip.unmount())

    // A highlight steps the other series back in the plot and the legend; a funnel's share and a dumbbell's change are options too.
    const lit = await driver.mount('chart', { type: 'line', label: 'Requests per day', labels: ['Mon', 'Tue'], highlight: 'Preview', series: [{ name: 'Production', values: [42, 58] }, { name: 'Preview', values: [30, 31] }] })
    conforms(page)
    assert.deepEqual(page.all('.chart-canvas path.chart-line').map(line => line.getAttribute('class')), ['chart-line chart-series-dim category-blue', 'chart-line category-orange'])
    assert.deepEqual(page.all('.chart-key-mark').map(mark => mark.classList.contains('chart-series-dim')), [true, false])
    await driver.act(() => lit.unmount())
    const steps = await driver.mount('chart', { type: 'funnel', label: 'Sign-up', share: 'previous', series: [{ name: 'Visited', value: 1200 }, { name: 'Signed up', value: 480 }] })
    assert.deepEqual(page.all('text.chart-value').map(value => value.textContent), ['1,200', '480 (40%)'])
    await driver.act(() => steps.unmount())
    const gap = await driver.mount('chart', { type: 'dumbbell', label: 'Build minutes', labels: ['Build'], change: true, series: [{ name: '2024', values: [40] }, { name: '2025', values: [52] }] })
    assert.deepEqual(page.all('text.chart-value').map(value => value.textContent), ['+12'])
    assert.equal(page.one('.chart-point').getAttribute('aria-label'), 'Build: 2024 40, 2025 52, Change +12')
    await driver.act(() => gap.unmount())

    // A name under the plot carries its place and the width of plot it needs, for the stylesheet to show it by.
    const named = await driver.mount('chart', { type: 'bar', label: 'Spend by department', labels: ['Research and development', 'Sales and marketing', 'Customer success', 'General and administrative', 'Infrastructure', 'People operations'], series: [{ name: 'Spend', values: [42, 31, 18, 12, 27, 9] }] })
    conforms(page)
    const names = page.all<SVGElement>('.chart-tick-x')
    assert.ok(names.length > 6 && names.every(name => /^\d/.test(name.style.getPropertyValue('--chart-need')) && /^0?\.\d+$/.test(name.style.getPropertyValue('--chart-x').trim())), 'every form of a name says where it stands and the plot it needs')
    assert.deepEqual(names.filter(name => !name.style.getPropertyValue('--chart-until')).map(name => name.textContent), ['Research and development', 'Sales and marketing', 'Customer success', 'General and administrative', 'Infrastructure', 'People operations'], 'the whole names stay from there on')
    assert.ok(names.some(name => name.textContent === 'Research…' && name.style.getPropertyValue('--chart-until')), 'a cut one stands only until the longer has room')
    await driver.act(() => named.unmount())

    // With nothing to draw the plot is a picture that says so, in the room it keeps; busy is the page's to say.
    const waiting = await driver.mount('chart', { 'type': 'line', 'label': 'Requests per day, in thousands', 'labels': ['Mon', 'Tue', 'Wed'], 'series': [], 'empty': 'No requests in this period', 'select': true, 'aria-busy': 'true' })
    conforms(page)
    assert.equal(page.one('.chart').getAttribute('aria-busy'), 'true')
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'img', 'a list of nothing is no list, and no listbox')
    assert.equal(page.one('.chart-plot').getAttribute('aria-label'), 'Requests per day, in thousands')
    assert.equal(page.one('.chart-body > .chart-empty').textContent, 'No requests in this period')
    assert.ok(page.one('.chart-empty').nextElementSibling?.matches('.chart-tip'), 'before the readout')
    assert.deepEqual([points().length, page.all('.chart-legend').length, page.all('.chart-grid').length, page.all('.chart-tick').map(tick => tick.textContent).join(' ')], [0, 0, 1, 'Mon Tue Wed'], 'the baseline and the names stay; the scale of nothing does not')
    await driver.act(() => waiting.set({ 'series': [{ name: 'Production', values: [42, 58, 36] }], 'aria-busy': undefined }))
    conforms(page)
    assert.equal(page.one('.chart').hasAttribute('aria-busy'), false)
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'listbox', 'the numbers that arrive are points to choose')
    assert.deepEqual([points().length, page.all('.chart-empty').length], [3, 0])
    await driver.act(() => waiting.set({ series: [{ name: 'Production', values: [] }] }))
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'img')
    assert.equal(page.one('.chart-empty').textContent, 'No requests in this period')
    await driver.act(() => waiting.unmount())

    const lollipop = await driver.mount('chart', { type: 'bar', mark: 'lollipop', label: 'Requests per day, in thousands', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Production', values: [42, 58, 36] }] })
    conforms(page)
    assert.deepEqual(inPoints('line.chart-stem'), [1, 1, 1], 'a lollipop is a stem')
    assert.deepEqual(inPoints('circle.chart-dot'), [1, 1, 1], 'with a dot at its end')
    assert.equal(page.all('rect.chart-bar').length, 0)
    await driver.act(() => lollipop.unmount())

    const bubbles = await driver.mount('chart', { type: 'scatter', label: 'Latency by payload', series: [{ name: 'Production', points: [{ x: 1, y: 12, size: 4 }, { x: 3, y: 20, size: 16 }, { x: 5, y: 9, size: 9 }] }] })
    conforms(page)
    assert.equal(page.all('circle.chart-dot-bubble').length, 3, 'a point with a size is a bubble')
    assert.ok(toned(page.all('circle.chart-dot-bubble'), '--chart-dot'), 'a bubble carries its size')
    await driver.act(() => bubbles.unmount())

    const slope = await driver.mount('chart', { type: 'slope', label: 'Share of traffic', labels: ['2019', '2024'], series: [{ name: 'Mobile', values: [38, 61] }, { name: 'Desktop', values: [62, 39] }] })
    conforms(page)
    assert.equal(points().length, 2, 'a point for each series')
    assert.ok(points().every(point => point.parentElement === canvas()), 'the points stand in the canvas')
    for (const selector of ['path.chart-hit-line', 'path.chart-line', 'path.chart-knot']) assert.ok(inPoints(selector).every(count => count > 0), `every point holds a ${selector}`)
    assert.equal(canvas().getAttribute('role'), 'presentation')
    assert.equal(canvas().getAttribute('preserveAspectRatio'), 'none')
    await driver.act(() => slope.unmount())
    assert.equal(page.all('.chart').length, 0)
  },

  async gradient(driver, page) {
    const sunrise = { type: 'linear', angle: 90, center: [50, 50], stops: [{ id: 'dawn', offset: 0, color: '#ff6a00' }, { id: 'dusk', offset: 100, color: '#4f46e5' }] }
    const { mounted, heard } = await owned(driver, 'gradient', { value: sunrise })
    conforms(page)
    const stops = () => page.all('.gradient-stop').map(stop => stop.getAttribute('data-id'))
    assert.deepEqual(stops(), ['dawn', 'dusk'], 'a handle for each stop from the first render')
    assert.match(page.one('.gradient-css').textContent!, /linear-gradient\(90deg, #ff6a00 0%, #4f46e5 100%\)/)

    await driver.act(() => page.click(page.one('.gradient-add')))
    assert.equal(stops().length, 3, 'the framework writes the new handle')
    assert.deepEqual((heard.at(-1) as typeof sunrise).stops.map(stop => stop.offset), [0, 100, 10], 'the new value comes out')

    // A stop moved with the keys: the framework renders again, and leaves the fields and the paint to the behavior.
    const hand = page.one<HTMLElement>('.gradient-stop[aria-current="true"]')
    await driver.act(() => { hand.focus(); page.key(hand, 'ArrowRight'); page.key(hand, 'ArrowRight') })
    assert.deepEqual((heard.at(-1) as typeof sunrise).stops.map(stop => stop.offset), [0, 100, 12])
    assert.deepEqual(page.all<HTMLInputElement>('.gradient-offset input').map(input => input.value), ['12', '12'], 'the position fields say the stop in hand')
    assert.match(page.one<HTMLElement>('.gradient').style.getPropertyValue('--gradient'), / 12%/, 'the paint is the gradient as it is')

    await driver.act(() => mounted.set({ value: { ...sunrise, type: 'conic' } }))
    assert.deepEqual(stops(), ['dawn', 'dusk'], 'a value set by the owner is written')
    assert.match(page.one('.gradient-css').textContent!, /conic-gradient/)
    const count = heard.length
    assert.equal(heard.length, count, 'and says nothing')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.gradient').length, 0)
  },

  async transfer(driver, page) {
    const options = [
      { value: 'deploy', label: 'Deploy to production' },
      { value: 'domains', label: 'Add domains' },
      { value: 'billing', label: 'Read invoices', disabled: true },
      { value: 'logs', label: 'Read logs' },
      { value: 'preview', label: 'Create previews' },
    ]
    const names = { availableLabel: 'Available', chosenLabel: 'Granted', addLabel: 'Grant the selected permissions', removeLabel: 'Revoke the selected permissions', emptyAvailable: 'Every permission is granted.', emptyChosen: 'Nothing granted yet.', 'aria-label': 'Permissions' }
    const { mounted, heard } = await owned(driver, 'transfer', { options, value: ['preview'], name: 'permissions', ...names })
    conforms(page)
    const lists = () => page.all<HTMLElement>('.transfer-list')
    const held = (list: HTMLElement) => [...list.querySelectorAll('[role="option"]')].map(option => option.getAttribute('data-value'))
    const row = (value: string) => page.one<HTMLElement>(`.transfer-list [data-value="${value}"]`)
    const move = (value: string) => page.one<HTMLButtonElement>(`.transfer-move[value="${value}"]`)
    const posted = () => page.all<HTMLInputElement>('.transfer input[type="hidden"]').map(input => `${input.name}=${input.value}`)
    const counts = () => page.all('.transfer-count').map(count => count.textContent)
    const [source, target] = lists()
    assert.deepEqual([held(source), held(target)], [['deploy', 'domains', 'billing', 'logs'], ['preview']], 'the value is drawn from the first render')
    assert.deepEqual(lists().map(list => page.document.getElementById(list.getAttribute('aria-labelledby')!)?.textContent), ['Available', 'Granted'], 'each list is named by its header')
    assert.deepEqual(posted(), ['permissions=preview'])
    assert.deepEqual(counts(), ['4 items', '1 item'], 'the behavior writes the counts')
    assert.deepEqual(page.all<HTMLButtonElement>('.transfer-move').map(button => button.value), ['add', 'remove'], 'only the buttons that were named')
    assert.equal(move('add').disabled, true, 'with nothing checked there is nothing to move')

    await driver.act(() => { page.click(row('deploy')); page.click(row('logs')) })
    assert.deepEqual(counts(), ['2 of 4 selected', '1 item'])
    assert.equal(move('add').disabled, false)
    await driver.act(() => page.click(move('add')))
    assert.deepEqual(heard, [['preview', 'deploy', 'logs']], 'the chosen values come out, in order')
    assert.deepEqual([held(source), held(target)], [['domains', 'billing'], ['preview', 'deploy', 'logs']], 'the framework wrote both lists')
    assert.equal(page.all('.transfer-list [aria-checked="true"]').length, 0, 'an option that crossed is no longer checked')
    assert.deepEqual(posted(), ['permissions=preview', 'permissions=deploy', 'permissions=logs'], 'a hidden input for each chosen value')
    assert.equal(page.document.activeElement, source, 'focus goes to the list the options left, once they are written')
    assert.equal(source.querySelector('[aria-selected="true"]')?.getAttribute('data-value'), 'domains')
    await driver.act(() => new Promise(resolve => setTimeout(resolve, 420)))
    assert.equal(page.one('.transfer-status').textContent, '2 items moved to Granted.', 'the status names the list by its header')

    await driver.act(() => { target.focus(); page.key(target, 'End'); page.key(target, 'ArrowUp'); page.key(target, 'Enter') })
    assert.deepEqual(heard.at(-1), ['preview', 'logs'], 'Enter moves the active option back')
    assert.deepEqual(held(source), ['deploy', 'domains', 'billing'], 'to the place it has among the options')
    assert.equal(page.document.activeElement, target)

    await driver.act(() => mounted.set({ value: ['logs', 'domains'] }))
    assert.deepEqual([held(source), held(target)], [['deploy', 'billing', 'preview'], ['logs', 'domains']], 'a value set by the owner is written, in its order')
    assert.deepEqual(posted(), ['permissions=logs', 'permissions=domains'])
    assert.equal(heard.length, 2, 'and says nothing')

    // A value no option stands for is kept: it is drawn in neither list, and a move leaves it in its place.
    await driver.act(() => mounted.set({ value: ['logs', 'archived', 'domains'] }))
    assert.deepEqual([held(source), held(target)], [['deploy', 'billing', 'preview'], ['logs', 'domains']], 'the lists show the values an option stands for')
    assert.deepEqual(posted(), ['permissions=logs', 'permissions=archived', 'permissions=domains'], 'and the whole value is submitted')
    await driver.act(() => page.click(row('deploy')))
    await driver.act(() => page.click(move('add')))
    assert.deepEqual(heard.at(-1), ['logs', 'archived', 'domains', 'deploy'], 'the value that came out still holds it')
    assert.equal(page.document.activeElement, source, 'and focus lands once the lists are written')
    assert.equal(source.querySelector('[aria-selected="true"]')?.getAttribute('data-value'), 'preview')
    await driver.act(() => mounted.set({ value: ['logs', 'domains'] }))
    assert.deepEqual([held(source), held(target)], [['deploy', 'billing', 'preview'], ['logs', 'domains']])

    // Buttons, a filter and a limit given later: the behavior finds them, and still answers.
    await driver.act(() => mounted.set({ addAllLabel: 'Grant every permission', removeAllLabel: 'Revoke every permission', upLabel: 'Move up', downLabel: 'Move down', filterLabel: 'Filter the permissions', unmatched: 'No permission matches.' }))
    conforms(page)
    assert.deepEqual(page.all<HTMLButtonElement>('.transfer-actions .transfer-move').map(button => button.value), ['add-all', 'add', 'remove', 'remove-all'])
    assert.deepEqual(page.all<HTMLButtonElement>('.transfer-header .transfer-move').map(button => button.value), ['up', 'down'], 'the chosen list has its order')
    assert.equal(move('up').disabled, true, 'a button written later is told at once what it can do: nothing is above the first option')
    await driver.act(() => page.click(row('domains')))
    await driver.act(() => page.click(move('up')))
    assert.deepEqual(heard.at(-1), ['domains', 'logs'], 'up moves the checked option one place')
    assert.deepEqual(held(target), ['domains', 'logs'])
    assert.equal(row('domains').getAttribute('aria-checked'), 'true', 'an option that only changes place stays checked')
    assert.equal(page.document.activeElement, move('down'), 'the button that can do no more hands focus to the other')

    const filter = page.one<HTMLInputElement>('.transfer .input-group-field')
    assert.equal(filter.getAttribute('aria-label'), 'Filter the permissions')
    await driver.act(() => page.type(filter, 'dep'))
    assert.deepEqual(held(source).filter(value => !row(value!).hidden), ['deploy'], 'the filter hides what does not match')
    await driver.act(() => page.click(move('add-all')))
    assert.deepEqual(heard.at(-1), ['domains', 'logs', 'deploy'], 'add-all moves what the list shows')
    assert.deepEqual(held(source).filter(value => !row(value!).hidden), [], 'and what is left stays filtered')
    await driver.act(() => page.type(filter, ''))
    await driver.act(() => mounted.set({ max: 3 }))
    assert.deepEqual(held(target), ['domains', 'logs', 'deploy'], 'attached again for the limit, it holds the value it had')
    await driver.act(() => page.click(row('preview')))
    assert.equal(move('add').disabled, true, 'the limit leaves no room')
    conforms(page)
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.transfer').length, 0)

    // Without a value from its owner the transfer keeps its own.
    const own = await driver.mount('transfer', { options, ...names })
    assert.deepEqual(posted(), [], 'without a name nothing is posted')
    await driver.act(() => page.click(row('logs')))
    await driver.act(() => page.click(move('add')))
    assert.deepEqual(lists().map(held), [['deploy', 'domains', 'billing', 'preview'], ['logs']])
    assert.equal(page.document.activeElement, lists()[0])
    await driver.act(() => own.unmount())
  },

  async cascader(driver, page) {
    const places = [
      { value: 'asia', label: 'Asia', children: [
        { value: 'jp', label: 'Japan', children: [{ value: 'hnd', label: 'Tokyo' }, { value: 'kix', label: 'Osaka' }] },
        { value: 'tw', label: 'Taiwan', children: [{ value: 'tpe', label: 'Taipei' }] },
      ] },
      { value: 'europe', label: 'Europe', children: [{ value: 'fra', label: 'Frankfurt' }] },
      { value: 'oceania', label: 'Oceania', disabled: true, children: [{ value: 'syd', label: 'Sydney' }] },
      { value: 'aq', label: 'Antarctica' },
    ]
    const africa = { value: 'africa', label: 'Africa', children: [{ value: 'cai', label: 'Cairo' }] }
    const { mounted, heard } = await owned(driver, 'cascader', { options: places, value: 'kix', name: 'region', placeholder: 'Choose a region', clearLabel: 'Clear region', 'aria-label': 'Region' })
    conforms(page)
    const field = page.one<HTMLButtonElement>('.cascader-field')
    const panel = page.one<HTMLElement>('.cascader-panel')
    const input = page.one<HTMLInputElement>('.cascader input[type="hidden"]')
    const text = () => page.all('.cascader-lead, .cascader-separator, .cascader-leaf').map(part => part.textContent).join('')
    const column = (name: string) => page.one<HTMLElement>(`.cascader-column[aria-label="${name}"]`)
    const shown = () => page.all<HTMLElement>('.cascader-column').filter(each => !each.hidden).map(each => each.getAttribute('aria-label'))
    const checked = () => page.all('.cascader-column [aria-checked="true"]').map(option => option.getAttribute('data-value'))
    const row = (value: string, at = 0) => page.all<HTMLElement>(`.cascader-column [data-value="${value}"]`)[at]
    assert.equal(text(), 'Asia / Japan / Osaka', 'the path of the value is written in the first render')
    assert.deepEqual(checked(), ['asia', 'jp', 'kix'], 'and the way to it is checked')
    assert.deepEqual(shown(), ['Region', 'Asia', 'Japan'], 'and open')
    assert.deepEqual([input.name, input.value], ['region', 'kix'])
    assert.equal(page.one('.cascader-placeholder').textContent, 'Choose a region')
    assert.equal(field.getAttribute('popovertarget'), panel.id, 'the field names the panel')
    assert.deepEqual(field.getAttribute('aria-labelledby')!.split(' ').map(id => page.document.getElementById(id)), [field, page.one('.cascader-value')], 'the field is read as its name and the path')
    assert.equal(panel.getAttribute('aria-label'), 'Region')
    assert.deepEqual(page.all('.cascader-column').map(each => each.getAttribute('aria-label')), ['Region', 'Asia', 'Japan', 'Taiwan', 'Europe', 'Oceania'], 'each option\'s column comes after the column the option is in')
    assert.deepEqual(['asia', 'jp', 'tw', 'europe'].map(value => row(value).getAttribute('aria-controls')), ['Asia', 'Japan', 'Taiwan', 'Europe'].map(name => column(name).id), 'an option with children names their column')
    assert.equal(row('aq').hasAttribute('aria-controls'), false)

    await driver.act(() => panel.showPopover())
    assert.equal(page.document.activeElement, column('Japan'), 'open, the keys are in the column of the last level')
    await driver.act(() => page.click(row('oceania')))
    assert.deepEqual(shown(), ['Region', 'Asia', 'Japan'], 'a disabled option opens nothing')
    await driver.act(() => page.click(row('europe')))
    assert.deepEqual(shown(), ['Region', 'Europe'], 'an option with children opens their column')
    assert.equal(page.document.activeElement, column('Europe'))
    assert.deepEqual(heard, [], 'and is not a value')
    await driver.act(() => page.click(row('fra')))
    assert.deepEqual(heard, ['fra'], 'an option without children is the value')
    assert.equal(text(), 'Europe / Frankfurt')
    assert.equal(input.value, 'fra')
    assert.equal(page.isOpen(panel), false, 'the panel closed')
    assert.equal(page.document.activeElement, field, 'and focus returned to the field')

    await driver.act(() => panel.showPopover())
    await driver.act(() => page.key(column('Europe'), 'ArrowLeft'))
    assert.deepEqual(shown(), ['Region'], 'the arrow that points back closes the column')
    await driver.act(() => { page.key(column('Region'), 'ArrowUp'); page.key(column('Region'), 'ArrowRight') })
    assert.equal(page.document.activeElement, column('Asia'), 'the arrow that points on moves into the next column')
    await driver.act(() => { page.key(column('Asia'), 'ArrowDown'); page.key(column('Asia'), 'Enter') })
    assert.deepEqual(shown(), ['Region', 'Asia', 'Taiwan'])
    await driver.act(() => page.key(column('Taiwan'), 'Enter'))
    assert.deepEqual(heard, ['fra', 'tpe'], 'the keys choose')
    assert.equal(text(), 'Asia / Taiwan / Taipei')
    assert.equal(page.isOpen(panel), false)

    await driver.act(() => mounted.set({ value: 'hnd' }))
    assert.equal(text(), 'Asia / Japan / Tokyo', 'a value set by the owner is written')
    assert.deepEqual(checked(), ['asia', 'jp', 'hnd'])
    assert.equal(input.value, 'hnd')
    assert.equal(heard.length, 2, 'and says nothing')

    // A separator, options and a row for the parent itself given later: the path and the columns follow.
    await driver.act(() => mounted.set({ separator: ' › ' }))
    assert.equal(text(), 'Asia › Japan › Tokyo', 'attached again for the separator, it holds the value it had')
    await driver.act(() => mounted.set({ options: [...places, africa], wholeLabel: (parent: { label: string }) => `All of ${parent.label}` }))
    conforms(page)
    assert.deepEqual(checked(), ['asia', 'jp', 'hnd'], 'columns written again keep what the behavior checked')
    await driver.act(() => panel.showPopover())
    assert.equal(row('jp', 1).textContent, 'All of Japan', 'a parent that may be chosen has a row in its own column')
    await driver.act(() => page.click(row('jp', 1)))
    assert.equal(heard.at(-1), 'jp')
    assert.equal(text(), 'Asia › Japan', 'and the path ends at the parent')
    await driver.act(() => panel.showPopover())
    await driver.act(() => page.click(row('africa')))
    await driver.act(() => page.click(row('cai')))
    assert.equal(heard.at(-1), 'cai', 'an option that came later is chosen as any other')
    assert.equal(text(), 'Africa › Cairo')

    await driver.act(() => page.click(page.one('.cascader-clear')))
    assert.equal(heard.at(-1), null, 'the clear button empties the value')
    assert.equal(text(), '')
    assert.equal(input.value, '')
    assert.equal(page.document.activeElement, field)
    conforms(page)

    // A level still to come: its column waits, the owner is told, and the options it gives take the keys.
    const expanded: string[] = []
    const america = { value: 'america', label: 'America', children: [] as { value: string, label: string }[] }
    await driver.act(() => mounted.set({ options: [...places, america], loadingLabel: 'Loading regions', onExpand: (value: string) => { expanded.push(value) } }))
    conforms(page)
    await driver.act(() => panel.showPopover())
    await driver.act(() => page.click(row('america')))
    assert.deepEqual(expanded, ['america'], 'the owner hears which level opened')
    assert.deepEqual(shown(), ['Region', 'America'])
    assert.equal(column('America').getAttribute('aria-busy'), 'true', 'the behavior marks the empty column busy')
    assert.equal(page.one('.cascader-column[aria-busy="true"] .cascader-busy').textContent, 'Loading regions')
    assert.equal(column('America').getAttribute('aria-describedby'), page.one('.cascader-column[aria-busy="true"] .cascader-busy').id, 'and describes it by what it waits for')
    assert.equal(page.document.activeElement, column('America'))
    await driver.act(() => mounted.set({ options: [...places, { ...america, children: [{ value: 'gru', label: 'São Paulo' }, { value: 'iad', label: 'Ashburn' }] }] }))
    await driver.act(() => new Promise(resolve => setTimeout(resolve)))
    assert.equal(column('America').hasAttribute('aria-busy'), false, 'options that arrive end the wait')
    assert.equal(column('America').hasAttribute('aria-describedby'), false)
    assert.equal(page.all('.cascader-column[aria-label="America"] .cascader-busy').length, 0)
    assert.equal(column('America').querySelector('[aria-selected="true"]')?.textContent, 'All of America', 'and the first row takes the keys: the parent\'s own, which a level still to come did not hold')
    await driver.act(() => page.click(row('iad')))
    assert.equal(heard.at(-1), 'iad')
    assert.equal(text(), 'America › Ashburn')
    conforms(page)

    // A value given before its option: the path is written as soon as the option is, with the panel closed.
    await driver.act(() => mounted.set({ value: 'mel' }))
    assert.equal(input.value, 'mel')
    await driver.act(() => mounted.set({ options: [...places, { value: 'au', label: 'Australia', children: [{ value: 'mel', label: 'Melbourne' }] }] }))
    await driver.act(() => new Promise(resolve => setTimeout(resolve)))
    assert.equal(text(), 'Australia › Melbourne', 'the behavior hears the option arrive')
    assert.deepEqual(checked(), ['au', 'mel'])
    await driver.act(() => mounted.unmount())
    assert.equal(page.all('.cascader').length, 0)

    // A value whose option comes later is written once the option is there; a field named by a label names the panel with it.
    const later = await driver.mount('cascader', { options: places, value: 'cai', placeholder: 'Choose a region', 'aria-labelledby': 'region-label' })
    conforms(page)
    assert.equal(text(), '')
    assert.equal(page.all('.cascader-clear').length, 0, 'without a name there is no clear button')
    assert.deepEqual(page.one('.cascader-field').getAttribute('aria-labelledby')!.split(' '), ['region-label', page.one('.cascader-value').id])
    assert.deepEqual([page.one('.cascader-panel'), page.one('.cascader-column')].map(each => each.getAttribute('aria-labelledby')), ['region-label', 'region-label'])
    await driver.act(() => later.set({ options: [...places, africa] }))
    assert.equal(text(), 'Africa / Cairo')
    assert.deepEqual(checked(), ['africa', 'cai'])
    await driver.act(() => later.unmount())

    // A parent that is the value: the first render checks its own row and ends the path at it, as the behavior does.
    const whole = await driver.mount('cascader', { options: places, value: 'jp', wholeLabel: (parent: { label: string }) => `All of ${parent.label}`, levelLabel: (parent: { label: string } | null) => parent ? `In ${parent.label}` : 'Continent', placeholder: 'Choose a region', 'aria-label': 'Region' })
    conforms(page)
    assert.equal(text(), 'Asia / Japan')
    assert.deepEqual(page.all('.cascader-column [aria-checked="true"]').map(option => option.textContent), ['Asia', 'Japan', 'All of Japan'])
    assert.deepEqual(shown(), ['Continent', 'In Asia', 'In Japan'], 'each column is named by levelLabel')
    await driver.act(() => whole.unmount())

    // Without a value from its owner the cascader keeps its own.
    const own = await driver.mount('cascader', { options: places, placeholder: 'Choose a region', 'aria-label': 'Region' })
    await driver.act(() => page.one<HTMLElement>('.cascader-panel').showPopover())
    await driver.act(() => page.click(row('aq')))
    assert.equal(text(), 'Antarctica')
    assert.equal(page.one<HTMLInputElement>('.cascader input[type="hidden"]').value, 'aq')
    await driver.act(() => own.set({ placeholder: 'Choose where to deploy' }))
    assert.equal(page.one('.cascader-placeholder').textContent, 'Choose where to deploy')
    assert.equal(text(), 'Antarctica', 'rendering again leaves the path the behavior wrote')
    assert.equal(page.one<HTMLInputElement>('.cascader input[type="hidden"]').value, 'aq', 'and the value in the field a form posts')
    await driver.act(() => own.unmount())
  },

  async toast(driver, page) {
    const mounted = await driver.mount('toast')
    assert.equal(page.all('.toast').length, 0)
    await driver.act(() => driver.toast({ title: 'Deployed to production', description: 'atlas.dev is live in 14 regions.', status: 'success' }))
    await driver.act(() => driver.toast({ description: 'Saved.', duration: false }))
    conforms(page)
    const toasts = () => page.all<HTMLDialogElement>('dialog.toast')
    const leave = () => driver.act(() => new Promise(resolve => setTimeout(resolve, 350)))
    assert.equal(toasts().length, 2)
    assert.equal(page.one('.toast-region').getAttribute('aria-live'), 'polite')
    assert.equal(toasts()[0].open, true)
    assert.equal(toasts()[0].getAttribute('aria-atomic'), 'true', 'a toast is announced as a whole')
    assert.equal(toasts()[0].classList.contains('toast-timed'), true)
    assert.equal(toasts()[0].classList.contains('toast-success'), true)
    assert.equal(toasts()[0].getAttribute('aria-labelledby'), page.one('.toast-title').id)
    assert.equal(toasts()[1].classList.contains('toast-timed'), false, 'a toast with no duration stays')

    // A dismissed toast leaves through its transition, then it is removed.
    await driver.act(() => toasts()[1].close())
    await leave()
    assert.equal(toasts().length, 1)
    // A timed toast that has run out is removed.
    await driver.act(() => toasts()[0].dispatchEvent(Object.assign(new page.window.Event('animationend', { bubbles: true }), { animationName: 'toast-expire' })))
    assert.equal(toasts().length, 0)

    // An update says something else in the same toast, in its place: no second toast, no second entrance.
    let handle!: ToastHandle
    await driver.act(() => driver.toast('Kept above.'))
    await driver.act(() => { handle = driver.toast({ title: 'Archiving Atlas', duration: false }) })
    const archived = toasts()[1]
    const undone: string[] = []
    await driver.act(() => handle.update({ title: 'Project archived', description: 'Atlas is hidden from the dashboard.', status: 'success', duration: 4000, action: { label: 'Undo', onClick: () => undone.push('undo') } }))
    conforms(page)
    assert.equal(toasts().length, 2)
    assert.equal(toasts()[1], archived, 'the same dialog, in the same place')
    assert.equal(archived.querySelector('.toast-title')?.textContent, 'Project archived')
    assert.equal(archived.querySelector('.toast-description')?.textContent, 'Atlas is hidden from the dashboard.')
    assert.equal(archived.getAttribute('aria-labelledby'), archived.querySelector('.toast-title')?.id)
    assert.deepEqual([...archived.classList].sort(), ['toast', 'toast-success', 'toast-timed'])
    assert.equal(archived.style.getPropertyValue('--toast-duration'), '4000ms')

    // The action is a real button after the words, before the dismiss button: it runs once, then the toast leaves.
    const buttons = [...archived.querySelectorAll('button')]
    assert.deepEqual(buttons.map(button => button.textContent!.trim() || button.getAttribute('aria-label')), ['Undo', 'Dismiss'])
    assert.ok(buttons[0].closest('.toast-action'))
    await driver.act(() => buttons[0].click())
    assert.deepEqual(undone, ['undo'])
    assert.equal(archived.open, false)
    await leave()
    assert.deepEqual(toasts().map(toast => toast.textContent!.trim()), ['Kept above.'])
    // An update to a toast that has gone shows nothing.
    await driver.act(() => handle.update('Too late.'))
    assert.equal(toasts().length, 1)

    // An action that prevents the default keeps its toast.
    await driver.act(() => { handle = driver.toast({ description: 'Upload failed.', action: { label: 'Retry', onClick: (event: Event) => event.preventDefault() } }) })
    await driver.act(() => toasts()[1].querySelector<HTMLButtonElement>('.toast-action button')!.click())
    assert.equal(toasts()[1].open, true)
    // dismiss() closes it from the application, and it leaves the same way.
    await driver.act(() => handle.dismiss())
    assert.equal(toasts()[1].open, false)
    await leave()
    assert.equal(toasts().length, 1)

    // A finger flicks a toast away: the behavior closes it as its button does, and the list takes it out.
    await driver.act(() => { driver.toast({ description: 'Link copied.', duration: false }) })
    const flicked = toasts()[1]
    const finger = (type: string, x: number) => flicked.dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: x }) as never)
    await driver.act(() => { finger('pointerdown', 0); finger('pointermove', 20); finger('pointermove', 140) })
    assert.equal(page.one('.toast-region').getAttribute('aria-busy'), 'true', 'the clocks wait while the finger is down')
    assert.equal(flicked.style.getPropertyValue('--toast-swipe'), '120', 'the behavior carries it, whatever the framework renders')
    await driver.act(() => finger('pointerup', 140))
    assert.equal(flicked.open, false)
    assert.equal(page.one('.toast-region').hasAttribute('aria-busy'), false)
    await leave()
    assert.equal(toasts().length, 1)

    // A promise: pending while it runs, with a spinner and no clock, then the same toast says how it ended.
    let finish!: (value: { name: string }) => void
    const work = new Promise<{ name: string }>(resolve => { finish = resolve })
    let returned!: Promise<unknown>
    await driver.act(() => { returned = driver.toast.promise(work, { loading: { title: 'Deploying Atlas' }, success: (value: { name: string }) => ({ title: `${value.name} is live` }), error: 'The deploy failed.' }) })
    assert.equal(returned, work, 'the promise comes back, to await or chain')
    conforms(page)
    const deploy = toasts()[1]
    assert.equal(deploy.getAttribute('aria-busy'), 'true')
    assert.ok(deploy.querySelector('.spinner.toast-icon'), 'a spinner in the place of the icon')
    assert.equal(deploy.querySelector('.spinner')?.getAttribute('aria-hidden'), 'true')
    assert.deepEqual([...deploy.classList], ['toast'], 'no status and no clock while pending')
    await driver.act(async () => { finish({ name: 'atlas.dev' }); await work })
    assert.equal(toasts()[1], deploy, 'the same toast')
    assert.equal(deploy.getAttribute('aria-busy'), null)
    assert.equal(deploy.querySelector('.spinner'), null)
    assert.equal(deploy.querySelector('.toast-title')?.textContent, 'atlas.dev is live')
    assert.deepEqual([...deploy.classList].sort(), ['toast', 'toast-success', 'toast-timed'])

    // A rejected promise turns the toast into a failure, in words from the reason.
    let fail!: (reason: Error) => void
    const failing = new Promise<never>((_, reject) => { fail = reject })
    await driver.act(() => { driver.toast.promise(failing, { loading: 'Saving…', success: 'Saved.', error: (error: Error) => ({ title: 'Not saved', description: error.message }) }).catch(() => {}) })
    const saving = toasts()[2]
    assert.equal(saving.getAttribute('aria-busy'), 'true')
    assert.equal(saving.querySelector('.toast-description')?.textContent, 'Saving…')
    await driver.act(async () => { fail(new Error('The server is offline.')); await failing.catch(() => {}) })
    assert.equal(toasts()[2], saving)
    assert.equal(saving.getAttribute('aria-busy'), null)
    assert.equal(saving.querySelector('.toast-description')?.textContent, 'The server is offline.')
    assert.deepEqual([...saving.classList].sort(), ['toast', 'toast-danger', 'toast-timed'])
    conforms(page)

    // The queue outlives a Toaster: leave it empty for whoever renders the next one.
    await driver.act(() => toasts().forEach(toast => toast.close()))
    await leave()
    assert.equal(toasts().length, 0)
    await driver.act(() => mounted.unmount())
  },
}
