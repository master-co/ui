import { test, mock, afterEach } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { tree } from '../../behaviors/tree.js'

/**
 * The tree's behavior walks and folds the two trees the stylesheet draws: branches that are native details
 * (the page's first example) and rows that say aria-expanded inside role="tree" (its last). happy-dom turns
 * no key into a click, so where a browser activates a summary, a link or a button by itself the tests
 * assert that the key was left alone.
 */
const folders = (attributes = '') => `<ul class="tree" ${attributes}>
  <li>
    <details class="tree-group" open>
      <summary class="tree-item tree-toggle">packages</summary>
      <ul class="tree-sub">
        <li>
          <details class="tree-group" open>
            <summary class="tree-item tree-toggle">ui</summary>
            <ul class="tree-sub">
              <li><a class="tree-item" href="#button" aria-current="page">button.css</a></li>
              <li><a class="tree-item" href="#input">input.css</a></li>
              <li><a class="tree-item" href="#theme">theme.css</a></li>
            </ul>
          </details>
        </li>
        <li>
          <details class="tree-group">
            <summary class="tree-item tree-toggle">tests</summary>
            <ul class="tree-sub">
              <li><a class="tree-item" href="#test">master.test.ts</a></li>
            </ul>
          </details>
        </li>
      </ul>
    </details>
  </li>
  <li><a class="tree-item" href="#readme">README.md</a></li>
  <li><a class="tree-item" href="#license">LICENSE</a></li>
</ul>`

const outline = `<ul class="tree" role="tree" aria-label="Outline">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="true" tabindex="0">Introduction</div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" aria-selected="true" tabindex="-1">How it fits together</div></li>
      <li role="none"><div class="tree-item" role="treeitem" tabindex="-1">Principles</div></li>
    </ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="false" tabindex="-1">Theme</div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" tabindex="-1">Surfaces</div></li>
    </ul>
  </li>
</ul>`

afterEach(() => mock.timers.reset())

function setup(html = folders(), attach = true) {
  const page = dom(html)
  const root = page.one('.tree')
  const text = (item: any) => item?.textContent.trim()
  /** A row, by what it says. */
  const row = (name: string) => {
    const found = page.all('.tree-item').find((item) => text(item) === name)
    if (!found) throw new Error(`No row says ${name}`)
    return found
  }
  /** The rows in the tab order. */
  const stops = () => page.all('.tree-item').filter((item) => item.getAttribute('tabindex') === '0').map(text)
  const focus = () => text(page.document.activeElement)
  /** Press a key on the row in focus, as a keyboard does. */
  const press = (name: string, init: Record<string, unknown> = {}) => page.key(page.document.activeElement, name, init)
  const detach = attach ? tree(root) : () => {}
  return { ...page, root, row, stops, focus, press, detach, text }
}

test('tree: the tree is one tab stop, at the current row', () => {
  const { all, stops } = setup()
  assert.deepEqual(stops(), ['button.css'])
  assert.ok(all('.tree-item').every((item) => ['0', '-1'].includes(item.getAttribute('tabindex'))), 'a summary and a link leave the tab order')
})

test('tree: Tab enters at the first row when none is current, and at the row the markup chose when it chose one', () => {
  const plain = setup(folders().replace(' aria-current="page"', ''))
  assert.deepEqual(plain.stops(), ['packages'])
  const chosen = setup(outline)
  assert.deepEqual(chosen.stops(), ['Introduction'], 'tabindex="0" in the markup wins over the selected row')
  const selected = setup(outline.replace('tabindex="0"', 'tabindex="-1"'))
  assert.deepEqual(selected.stops(), ['How it fits together'])
  const folded = setup(folders().replace('<details class="tree-group" open>\n            <summary class="tree-item tree-toggle">ui', '<details class="tree-group">\n            <summary class="tree-item tree-toggle">ui'))
  assert.deepEqual(folded.stops(), ['packages'], 'a current row inside a closed branch cannot take focus')
})

test('tree: ArrowDown and ArrowUp move to the next and the previous visible row', () => {
  const { row, press, focus, stops } = setup()
  row('packages').focus()
  const walked = []
  for (let step = 0; step < 7; step++) {
    assert.equal(press('ArrowDown'), true, 'a key the behavior handles is prevented')
    walked.push(focus())
  }
  assert.deepEqual(walked, ['ui', 'button.css', 'input.css', 'theme.css', 'tests', 'README.md', 'LICENSE'], 'the row inside the closed branch is passed over')
  assert.deepEqual(stops(), ['LICENSE'])
  assert.equal(press('ArrowDown'), true)
  assert.equal(focus(), 'LICENSE', 'the keys do not wrap')
  press('ArrowUp')
  press('ArrowUp')
  assert.equal(focus(), 'tests')
  row('packages').focus()
  assert.equal(press('ArrowUp'), true)
  assert.equal(focus(), 'packages')
})

test('tree: ArrowRight opens a closed branch and, on an open branch, moves to its first row', () => {
  const { row, press, focus, one } = setup()
  const tests = row('tests')
  tests.focus()
  assert.equal(press('ArrowRight'), true)
  assert.equal(tests.parentElement.open, true)
  assert.equal(focus(), 'tests', 'opening keeps focus on the branch')
  press('ArrowRight')
  assert.equal(focus(), 'master.test.ts')
  assert.equal(press('ArrowRight'), true)
  assert.equal(focus(), 'master.test.ts', 'a leaf has nowhere further in')
  assert.equal(one('details').open, true)
})

test('tree: ArrowLeft closes an open branch and, on a closed branch or a leaf, moves to the row of its parent', () => {
  const { row, press, focus, stops } = setup()
  row('input.css').focus()
  assert.equal(press('ArrowLeft'), true)
  assert.equal(focus(), 'ui')
  press('ArrowLeft')
  assert.equal(row('ui').parentElement.open, false)
  assert.equal(focus(), 'ui')
  press('ArrowLeft')
  assert.equal(focus(), 'packages', 'a closed branch moves to its parent')
  press('ArrowLeft')
  assert.equal(row('packages').parentElement.open, false)
  assert.equal(press('ArrowLeft'), true)
  assert.equal(focus(), 'packages', 'a row at the top has no parent')
  assert.deepEqual(stops(), ['packages'])
  row('README.md').focus()
  press('ArrowLeft')
  assert.equal(focus(), 'README.md')
})

test('tree: in right-to-left text ArrowLeft opens and goes in, and ArrowRight closes and goes out', () => {
  const { row, press, focus } = setup(folders('style="direction: rtl"'))
  row('tests').focus()
  press('ArrowLeft')
  assert.equal(row('tests').parentElement.open, true)
  press('ArrowLeft')
  assert.equal(focus(), 'master.test.ts')
  press('ArrowRight')
  assert.equal(focus(), 'tests')
  press('ArrowRight')
  assert.equal(row('tests').parentElement.open, false)
})

test('tree: Home and End move to the first and the last visible row', () => {
  const { row, press, focus } = setup()
  row('input.css').focus()
  assert.equal(press('End'), true)
  assert.equal(focus(), 'LICENSE')
  assert.equal(press('Home'), true)
  assert.equal(focus(), 'packages')
  const { row: last, press: again, focus: where } = setup(folders().replace('<li><a class="tree-item" href="#readme">README.md</a></li>\n  <li><a class="tree-item" href="#license">LICENSE</a></li>', ''))
  last('packages').focus()
  again('End')
  assert.equal(where(), 'tests', 'End does not open a closed branch to reach its last row')
})

test('tree: a character moves to the next visible row that starts with it, and typed again to the one after', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const { row, press, focus } = setup()
  row('packages').focus()
  assert.equal(press('t'), true)
  assert.equal(focus(), 'theme.css')
  press('t')
  assert.equal(focus(), 'tests')
  press('t')
  assert.equal(focus(), 'theme.css', 'the search wraps, and master.test.ts in the closed branch is not found')
  mock.timers.tick(500)
  press('L')
  assert.equal(focus(), 'LICENSE', 'a capital finds the row all the same')
  mock.timers.tick(500)
  assert.equal(press('z'), true)
  assert.equal(focus(), 'LICENSE', 'no row starts with it')
})

test('tree: characters typed quickly are one word, and Space is one of them', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const { row, press, focus, root } = setup(folders().replace('README.md', 'theme notes'))
  let clicks = 0
  root.addEventListener('click', () => clicks++)
  row('packages').focus()
  for (const letter of 'the') press(letter)
  assert.equal(focus(), 'theme.css')
  press('Shift')
  for (const letter of 'me') press(letter)
  assert.equal(focus(), 'theme.css', 'a word that grows keeps the row it still names, and Shift does not end it')
  assert.equal(press(' '), true)
  assert.equal(focus(), 'theme notes')
  assert.equal(clicks, 0, 'Space inside a word activates nothing')
  mock.timers.tick(499)
  press('n')
  assert.equal(focus(), 'theme notes')
  press('ArrowUp')
  assert.equal(focus(), 'tests')
  press('t')
  assert.equal(focus(), 'theme notes', 'a key that is not a character ends the word: t alone, not "theme nt"')
  press('Home')
  assert.equal(press(' '), false, 'and Space after it is Space again, which a summary answers itself')
  mock.timers.tick(500)
  press('u')
  assert.equal(focus(), 'ui', 'after a pause a letter starts a new word')
})

test('tree: Enter and Space are left to a summary, which opens and closes by itself', () => {
  const { row, press, click } = setup()
  const tests = row('tests')
  tests.focus()
  assert.equal(press('Enter'), false)
  assert.equal(press(' '), false)
  click(tests)
  assert.equal(tests.parentElement.open, true, 'the click a browser makes of the key opens the details')
})

test('tree: Enter is left to a link and Space follows it', () => {
  const { row, press, root, text } = setup()
  const followed: string[] = []
  root.addEventListener('click', (event: any) => {
    followed.push(text(event.target))
    event.preventDefault()
  })
  row('README.md').focus()
  assert.equal(press('Enter'), false, 'a link follows Enter by itself')
  assert.deepEqual(followed, [])
  assert.equal(press(' '), true)
  assert.deepEqual(followed, ['README.md'])
})

test('tree: * opens every closed branch at the level of the row in focus', () => {
  const { row, press, focus, all } = setup(folders().replace(/<details class="tree-group" open>/g, '<details class="tree-group">'))
  row('README.md').focus()
  assert.equal(press('*'), true)
  assert.deepEqual(all('details').map((details) => details.open), [true, false, false], 'the branches beside it, not the ones inside them')
  row('ui').focus()
  press('*')
  assert.deepEqual(all('details').map((details) => details.open), [true, true, true])
  assert.equal(focus(), 'ui')
})

test('tree: a disabled row that a press focuses does not become the tab stop', () => {
  const { row, stops } = setup(folders().replace('href="#input">', 'href="#input" aria-disabled="true">'))
  const before = stops()
  row('input.css').focus()
  assert.deepEqual(stops(), before)
  row('button.css').focus()
  assert.deepEqual(stops(), ['button.css'], 'a row that is not disabled does')
})

test('tree: the keys pass over disabled and hidden rows, and a disabled row does nothing', () => {
  const html = folders()
    .replace('href="#input">', 'href="#input" aria-disabled="true">')
    .replace('<li><a class="tree-item" href="#readme">', '<li hidden><a class="tree-item" href="#readme">')
    .replace('<summary class="tree-item tree-toggle">tests', '<summary class="tree-item tree-toggle" aria-disabled="true">tests')
  const { row, press, focus, click, document } = setup(html)
  row('button.css').focus()
  press('ArrowDown')
  assert.equal(focus(), 'theme.css')
  press('ArrowDown')
  assert.equal(focus(), 'LICENSE', 'the disabled branch and the hidden row are passed over')
  press('ArrowUp')
  assert.equal(focus(), 'theme.css')
  press('ArrowUp')
  assert.equal(focus(), 'button.css')
  press('End')
  assert.equal(focus(), 'LICENSE')
  press('i')
  assert.equal(focus(), 'LICENSE', 'typed letters do not find a disabled row')
  let followed = true
  document.addEventListener('click', (event: any) => { followed = !event.defaultPrevented })
  click(row('input.css'))
  assert.equal(followed, false, 'the link of a disabled row is not followed')
  click(row('tests'))
  assert.equal(row('tests').parentElement.open, false, 'a disabled branch stays closed')
  row('ui').focus()
  press('*')
  assert.equal(row('tests').parentElement.open, false)
})

test('tree: a key with a modifier, a key on something inside a row and an unknown key are left alone', () => {
  const { row, key, press, focus } = setup(folders().replace('LICENSE', 'LICENSE <input aria-label="Rename">'))
  row('ui').focus()
  assert.equal(press('ArrowDown', { ctrlKey: true }), false)
  assert.equal(press('a', { metaKey: true }), false)
  assert.equal(press('ArrowRight', { altKey: true }), false)
  assert.equal(press('Tab'), false)
  assert.equal(press('Escape'), false)
  assert.equal(key(row('LICENSE').querySelector('input'), 'ArrowUp'), false)
  assert.equal(key(row('LICENSE').querySelector('input'), 'p'), false)
  assert.equal(focus(), 'ui')
})

test('tree: a branch that closes over the tab stop takes it', () => {
  const { row, stops, click } = setup()
  assert.deepEqual(stops(), ['button.css'])
  row('ui').parentElement.open = false
  assert.deepEqual(stops(), ['ui'], 'closed from outside the script')
  row('theme.css').parentElement.closest('details').open = true
  row('theme.css').focus()
  assert.deepEqual(stops(), ['theme.css'])
  click(row('packages'))
  assert.equal(row('packages').parentElement.open, false)
  assert.deepEqual(stops(), ['packages'])
})

test('tree: a row that takes focus or a click becomes the tab stop', () => {
  const { row, stops, click } = setup()
  row('LICENSE').focus()
  assert.deepEqual(stops(), ['LICENSE'])
  click(row('tests'))
  assert.deepEqual(stops(), ['tests'])
  assert.equal(row('tests').parentElement.open, true, 'the details still opens by itself')
})

test('tree: with aria-expanded rows the arrows fold and unfold the branch and walk past its hidden rows', () => {
  const { row, press, focus, stops } = setup(outline)
  row('Introduction').focus()
  press('End')
  assert.equal(focus(), 'Theme', 'Surfaces is inside a collapsed branch')
  assert.equal(press('ArrowRight'), true)
  assert.equal(row('Theme').getAttribute('aria-expanded'), 'true')
  press('ArrowRight')
  assert.equal(focus(), 'Surfaces')
  press('ArrowLeft')
  assert.equal(focus(), 'Theme')
  press('ArrowLeft')
  assert.equal(row('Theme').getAttribute('aria-expanded'), 'false')
  press('ArrowUp')
  assert.equal(focus(), 'Principles')
  press('Home')
  press('ArrowLeft')
  assert.equal(row('Introduction').getAttribute('aria-expanded'), 'false')
  press('ArrowDown')
  assert.equal(focus(), 'Theme')
  assert.deepEqual(stops(), ['Theme'])
  press('*')
  assert.equal(row('Introduction').getAttribute('aria-expanded'), 'true')
  assert.equal(row('Theme').getAttribute('aria-expanded'), 'true')
})

test('tree: Enter and Space open and close a branch that has no activation of its own', () => {
  const { row, press } = setup(outline)
  const theme = row('Theme')
  theme.focus()
  assert.equal(press('Enter'), true)
  assert.equal(theme.getAttribute('aria-expanded'), 'true')
  assert.equal(press(' '), true)
  assert.equal(theme.getAttribute('aria-expanded'), 'false')
  assert.equal(theme.hasAttribute('aria-selected'), false, 'a branch is folded, not selected')
})

test('tree: Enter, Space and a click select a treeitem leaf and say so with a change event', () => {
  const { row, press, click, all, root, document } = setup(outline)
  const heard: unknown[] = []
  document.addEventListener('change', (event: any) => heard.push([event.target === root, event.detail.item.textContent]))
  const selected = () => all('[aria-selected]').map((item) => [item.textContent, item.getAttribute('aria-selected')])
  row('Principles').focus()
  assert.equal(press('Enter'), true)
  assert.deepEqual(selected(), [['Principles', 'true']], 'the row that was selected loses the attribute')
  assert.deepEqual(heard, [[true, 'Principles']])
  press(' ')
  assert.equal(heard.length, 1, 'selecting the selected row changes nothing')
  click(row('How it fits together'))
  assert.deepEqual(selected(), [['How it fits together', 'true']])
  assert.equal(heard.length, 2)
  click(row('Theme'))
  assert.equal(row('Theme').getAttribute('aria-expanded'), 'true')
  assert.deepEqual(selected(), [['How it fits together', 'true']])
})

test('tree: a link is not selected: its current row is the page\'s to mark', () => {
  const { row, click, all, root } = setup()
  root.addEventListener('click', (event: any) => event.preventDefault())
  click(row('README.md'))
  assert.equal(all('[aria-selected]').length, 0)
  assert.equal(row('button.css').getAttribute('aria-current'), 'page')
})

test('tree: detach removes the listeners and gives every row its tabindex back', () => {
  const { row, key, detach, all, click, stops } = setup()
  row('ui').focus()
  detach()
  assert.ok(all('.tree-item').every((item) => !item.hasAttribute('tabindex')), 'every row is a tab stop again')
  assert.equal(key(row('ui'), 'ArrowDown'), false)
  assert.equal(key(row('ui'), 'ArrowLeft'), false)
  assert.equal(row('ui').parentElement.open, true)
  click(row('LICENSE'))
  row('LICENSE').focus()
  assert.deepEqual(stops(), [])
  const aria = setup(outline)
  aria.row('Principles').focus()
  aria.detach()
  assert.deepEqual(aria.all('.tree-item').map((item) => item.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1'], 'the markup\'s own tabindex is back')
  assert.equal(aria.key(aria.row('Principles'), 'Enter'), false)
  aria.click(aria.row('Theme'))
  assert.equal(aria.row('Theme').getAttribute('aria-expanded'), 'false')
})

test('tree: attaching twice detaches the first', () => {
  const { root, row, press, document } = setup(outline)
  tree(root)
  let heard = 0
  document.addEventListener('change', () => heard++)
  row('Theme').focus()
  press('Enter')
  assert.equal(row('Theme').getAttribute('aria-expanded'), 'true', 'two behaviors would open it and close it again')
  row('Principles').focus()
  press('Enter')
  assert.equal(heard, 1)
})

/** A tree where any number of files are selected. c.ts is disabled; guide.md is inside a closed branch. */
const files = `<ul class="tree" role="tree" aria-label="Files" aria-multiselectable="true">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="true">src</div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="a">a.ts</div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="b">b.ts</div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="c" aria-disabled="true">c.ts</div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="d">d.ts</div></li>
    </ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="false">docs</div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="guide">guide.md</div></li>
    </ul>
  </li>
  <li role="none"><div class="tree-item" role="treeitem" data-value="readme" aria-selected="true">README.md</div></li>
</ul>`

/** What a multiselectable tree has selected, and what it said. */
function several(html = files) {
  const page = setup(html)
  const heard: string[][] = []
  const control = page.detach as ReturnType<typeof tree>
  page.root.addEventListener('change', () => heard.push(control.value as string[]))
  const selected = () => page.all('[aria-selected="true"]').map(page.text)
  return { ...page, control, heard, selected }
}

test('tree: in a multiselectable tree every row that can be selected says whether it is, and the value is the list', () => {
  const { all, control, text } = several()
  assert.deepEqual(all('.tree-item').map((item) => [text(item), item.getAttribute('aria-selected')]), [
    ['src', null], ['a.ts', 'false'], ['b.ts', 'false'], ['c.ts', 'false'], ['d.ts', 'false'], ['docs', null], ['guide.md', 'false'], ['README.md', 'true'],
  ], 'a branch is folded, not selected')
  assert.deepEqual(control.value, ['readme'])
  control.value = ['guide', 'a']
  assert.deepEqual(control.value, ['a', 'guide'], 'in the order of the document')
  control.value = []
  assert.deepEqual(control.value, [])
})

test('tree: a click selects one row alone, and Control or Command with a click selects one more or one less', () => {
  const { row, click, control, heard, selected, stops } = several()
  click(row('a.ts'))
  assert.deepEqual(selected(), ['a.ts'], 'the row that was selected is not any more')
  assert.deepEqual(stops(), ['a.ts'])
  click(row('b.ts'), { ctrlKey: true })
  assert.deepEqual(control.value, ['a', 'b'])
  click(row('a.ts'), { metaKey: true })
  assert.deepEqual(control.value, ['b'])
  click(row('b.ts'))
  assert.deepEqual(heard, [['a'], ['a', 'b'], ['b']], 'selecting what is selected changes nothing')
  click(row('docs'), { ctrlKey: true })
  assert.equal(row('docs').getAttribute('aria-expanded'), 'true', 'a branch opens all the same')
  click(row('c.ts'), { ctrlKey: true })
  assert.deepEqual(control.value, ['b'], 'a disabled row is not selected')
})

test('tree: in a multiselectable tree Space selects or unselects the row in focus, and the arrows only move', () => {
  const { row, press, focus, control, heard } = several()
  row('a.ts').focus()
  assert.equal(press(' '), true)
  assert.deepEqual(control.value, ['a', 'readme'])
  press('ArrowDown')
  assert.equal(focus(), 'b.ts')
  assert.deepEqual(control.value, ['a', 'readme'], 'moving selects nothing')
  press(' ')
  press('ArrowUp')
  press(' ')
  assert.deepEqual(heard, [['a', 'readme'], ['a', 'b', 'readme'], ['b', 'readme']])
  row('docs').focus()
  press(' ')
  assert.equal(row('docs').getAttribute('aria-expanded'), 'true', 'Space opens a branch')
  press('Enter')
  assert.equal(row('docs').getAttribute('aria-expanded'), 'false')
  row('d.ts').focus()
  press('Enter')
  assert.deepEqual(control.value, ['d'], 'Enter does what a click does')
})

test('tree: Shift with an arrow key moves and selects every visible row from the anchor, passing over disabled ones', () => {
  const { row, press, focus, control } = several()
  row('a.ts').focus()
  assert.equal(press('ArrowDown', { shiftKey: true }), true)
  assert.equal(focus(), 'b.ts')
  assert.deepEqual(control.value, ['a', 'b', 'readme'], 'the run starts at the row the keys were on')
  press('ArrowDown', { shiftKey: true })
  assert.equal(focus(), 'd.ts')
  assert.deepEqual(control.value, ['a', 'b', 'd', 'readme'])
  press('ArrowDown', { shiftKey: true })
  press('ArrowDown', { shiftKey: true })
  assert.equal(focus(), 'README.md', 'docs is a branch: the run passes it, and guide.md inside it')
  assert.deepEqual(control.value, ['a', 'b', 'd', 'readme'])
  press('ArrowDown', { shiftKey: true })
  assert.equal(focus(), 'README.md', 'the keys do not wrap')
  row('src').focus()
  assert.equal(press('ArrowUp', { shiftKey: true }), true)
  assert.equal(focus(), 'src')
})

test('tree: Shift with a click or Space selects the run from the row chosen last, and Control or Command with Shift and Home or End the run to an end', () => {
  const { row, click, press, focus, control } = several()
  click(row('b.ts'))
  click(row('README.md'), { shiftKey: true })
  assert.deepEqual(control.value, ['b', 'd', 'readme'])
  click(row('a.ts'))
  row('d.ts').focus()
  assert.equal(press(' ', { shiftKey: true }), true)
  assert.deepEqual(control.value, ['a', 'b', 'd'])
  click(row('d.ts'))
  assert.equal(press('Home', { shiftKey: true, ctrlKey: true }), true)
  assert.equal(focus(), 'src')
  assert.deepEqual(control.value, ['a', 'b', 'd'])
  assert.equal(press('End', { shiftKey: true, metaKey: true }), true)
  assert.equal(focus(), 'README.md')
  assert.deepEqual(control.value, ['a', 'b', 'd', 'readme'])
})

test('tree: Control or Command with A selects every visible row, or none when they all are', () => {
  const { row, press, control, heard } = several()
  row('a.ts').focus()
  assert.equal(press('a', { ctrlKey: true }), true)
  assert.deepEqual(control.value, ['a', 'b', 'd', 'readme'], 'not the disabled row, nor the row inside a closed branch')
  assert.equal(press('A', { metaKey: true }), true)
  assert.deepEqual(control.value, [])
  assert.equal(heard.length, 2)
})

test('tree: a tree that is not multiselectable leaves Shift, Control and Command alone', () => {
  const { row, press, focus, click, all } = setup(outline)
  row('How it fits together').focus()
  assert.equal(press('a', { ctrlKey: true }), false)
  assert.equal(press('ArrowDown', { shiftKey: true }), true, 'Shift with an arrow moves as the arrow does')
  assert.equal(focus(), 'Principles')
  click(row('Principles'), { ctrlKey: true })
  assert.deepEqual(all('[aria-selected]').map((item) => item.textContent), ['Principles'], 'one row is selected')
})

test('tree: rows that arrive in a multiselectable tree say they are not selected', async () => {
  const { one, all } = several()
  one('.tree-sub').insertAdjacentHTML('beforeend', '<li role="none"><div class="tree-item" role="treeitem" data-value="e">e.ts</div></li>')
  await Promise.resolve()
  const arrived = all('.tree-item').find((item) => item.textContent === 'e.ts')
  assert.equal(arrived.getAttribute('aria-selected'), 'false')
  assert.equal(arrived.getAttribute('tabindex'), '-1')
})

/** A checkbox tree. lib is closed; a.ts starts checked. */
const checks = `<ul class="tree" role="tree" aria-label="Files" aria-multiselectable="true">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="true" aria-checked="false" data-value="src"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">src</span></div>
    <ul class="tree-sub" role="group">
      <li role="none">
        <div class="tree-item tree-toggle" role="treeitem" aria-expanded="false" aria-checked="false" data-value="lib"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">lib</span></div>
        <ul class="tree-sub" role="group">
          <li role="none"><div class="tree-item" role="treeitem" aria-checked="false" data-value="x"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">x.ts</span></div></li>
          <li role="none"><div class="tree-item" role="treeitem" aria-checked="false" data-value="y"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">y.ts</span></div></li>
        </ul>
      </li>
      <li role="none"><div class="tree-item" role="treeitem" aria-checked="true" data-value="a"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">a.ts</span></div></li>
      <li role="none"><div class="tree-item" role="treeitem" aria-checked="false" data-value="b"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">b.ts</span></div></li>
    </ul>
  </li>
  <li role="none"><div class="tree-item" role="treeitem" aria-checked="false" data-value="readme"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">README.md</span></div></li>
</ul>`

function checkboxes(html = checks) {
  const page = setup(html)
  const control = page.detach as ReturnType<typeof tree>
  const heard: [string, string[]][] = []
  page.root.addEventListener('change', (event: any) => heard.push([page.text(event.detail.item), control.value as string[]]))
  const state = () => Object.fromEntries(page.all('.tree-item').map((item) => [item.getAttribute('data-value'), item.getAttribute('aria-checked')]))
  return { ...page, control, heard, state }
}

test('tree: a checkbox tree says each branch from the rows under it, and its value is the checked leaves', () => {
  const { state, control, all } = checkboxes()
  assert.deepEqual(state(), { src: 'mixed', lib: 'false', x: 'false', y: 'false', a: 'true', b: 'false', readme: 'false' })
  assert.deepEqual(control.value, ['a'])
  assert.ok(all('.tree-item').every((item) => !item.hasAttribute('aria-selected')), 'a checkbox tree selects nothing')
  control.value = ['y', 'readme']
  assert.deepEqual(state(), { src: 'mixed', lib: 'mixed', x: 'false', y: 'true', a: 'false', b: 'false', readme: 'true' })
  control.value = ['x', 'y', 'a', 'b']
  assert.equal(state().src, 'true', 'a branch whose rows are all checked is checked')
  assert.deepEqual(control.value, ['x', 'y', 'a', 'b'], 'branches are not in the value')
})

test('tree: Space checks a row and every row under it, inside closed branches too, and unchecks them again', () => {
  const { row, press, state, heard } = checkboxes()
  row('src').focus()
  assert.equal(press(' '), true)
  assert.deepEqual(state(), { src: 'true', lib: 'true', x: 'true', y: 'true', a: 'true', b: 'true', readme: 'false' }, 'a mixed branch is checked')
  assert.equal(row('src').getAttribute('aria-expanded'), 'true', 'Space checks, it does not fold')
  press(' ')
  assert.deepEqual(state(), { src: 'false', lib: 'false', x: 'false', y: 'false', a: 'false', b: 'false', readme: 'false' })
  assert.deepEqual(heard, [['src', ['x', 'y', 'a', 'b']], ['src', []]])
})

test('tree: a click checks a leaf, and checks a branch only on its check: the rest of its row folds it', () => {
  const { row, click, state, control, one } = checkboxes()
  click(row('b.ts'))
  assert.deepEqual(control.value, ['a', 'b'])
  assert.equal(state().src, 'mixed')
  click(row('src'))
  assert.equal(row('src').getAttribute('aria-expanded'), 'false')
  assert.equal(state().src, 'mixed')
  click(one('[data-value="lib"] .tree-check'))
  assert.deepEqual(state(), { src: 'true', lib: 'true', x: 'true', y: 'true', a: 'true', b: 'true', readme: 'false' })
  click(row('x.ts'))
  assert.deepEqual(state(), { src: 'mixed', lib: 'mixed', x: 'false', y: 'true', a: 'true', b: 'true', readme: 'false' }, 'unchecking one says mixed all the way up')
})

test('tree: Enter checks a leaf and folds a branch in a checkbox tree', () => {
  const { row, press, state } = checkboxes()
  row('README.md').focus()
  assert.equal(press('Enter'), true)
  assert.equal(state().readme, 'true')
  row('src').focus()
  press('Enter')
  assert.equal(row('src').getAttribute('aria-expanded'), 'false')
  assert.equal(state().src, 'mixed')
})

test('tree: a disabled row keeps its check, and a branch it leaves mixed unchecks when the rest is checked', () => {
  const { row, press, click, state } = checkboxes(checks.replace('aria-checked="false" data-value="b"', 'aria-checked="false" aria-disabled="true" data-value="b"'))
  row('src').focus()
  press(' ')
  assert.deepEqual(state(), { src: 'mixed', lib: 'true', x: 'true', y: 'true', a: 'true', b: 'false', readme: 'false' })
  press(' ')
  assert.deepEqual(state(), { src: 'false', lib: 'false', x: 'false', y: 'false', a: 'false', b: 'false', readme: 'false' }, 'pressed again, it does not stay where it was')
  click(row('b.ts'))
  assert.equal(state().b, 'false', 'a click on a disabled row checks nothing')
  row('b.ts').focus()
  press(' ')
  assert.equal(state().b, 'false')
})

/** A tree whose remote branch has no rows yet. */
const lazy = `<ul class="tree" role="tree" aria-label="Files">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="false" data-value="remote"><span class="spinner" aria-hidden="true"></span><span class="tree-label">remote</span></div>
    <ul class="tree-sub" role="group"></ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="false" data-value="local"><span class="tree-label">local</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem">notes.md</div></li>
    </ul>
  </li>
</ul>`

test('tree: a branch that opens with no rows says aria-busy until its rows arrive, and every branch that opens says expand', async () => {
  const { row, press, focus, root, one, stops, click, errors } = setup(lazy)
  const heard: unknown[] = []
  root.addEventListener('expand', (event: any) => heard.push([event.target === root, event.detail.value, event.detail.item.getAttribute('aria-busy')]))
  row('remote').focus()
  assert.equal(press('ArrowRight'), true)
  assert.equal(row('remote').getAttribute('aria-expanded'), 'true')
  assert.deepEqual(heard, [[true, 'remote', 'true']], 'the branch is busy when the page hears it opened')
  press('ArrowRight')
  assert.equal(focus(), 'remote', 'a busy branch has no row to go in to')
  press('ArrowLeft')
  press('ArrowRight')
  assert.equal(heard.length, 2)
  assert.equal(row('remote').getAttribute('aria-busy'), 'true')

  one('.tree-sub').innerHTML = '<li role="none"><div class="tree-item" role="treeitem">origin</div></li><li role="none"><div class="tree-item" role="treeitem">upstream</div></li>'
  await Promise.resolve()
  assert.equal(row('remote').hasAttribute('aria-busy'), false, 'the rows took it away')
  assert.equal(row('origin').getAttribute('tabindex'), '-1', 'the rows that arrived are out of the tab order at once')
  assert.deepEqual(stops(), ['remote'])
  press('ArrowRight')
  assert.equal(focus(), 'origin')
  press('ArrowDown')
  assert.equal(focus(), 'upstream')

  click(row('local'))
  assert.deepEqual(heard.at(-1), [true, 'local', null], 'a branch with rows is not busy')
  click(row('local'))
  assert.equal(heard.length, 3, 'closing says nothing')
  assert.deepEqual(errors, [])
})

test('tree: the rows that arrive under a checked branch are checked', async () => {
  const html = lazy
    .replace('aria-expanded="false" data-value="remote">', 'aria-expanded="false" aria-checked="false" data-value="remote"><span class="tree-check" aria-hidden="true"></span>')
    .replace('aria-expanded="false" data-value="local">', 'aria-expanded="false" aria-checked="false" data-value="local">')
    .replace('role="treeitem">notes.md', 'role="treeitem" aria-checked="false">notes.md')
  const { row, press, one, control, root, text } = checkboxes(html)
  row('remote').focus()
  press(' ')
  press('ArrowRight')
  assert.equal(row('remote').getAttribute('aria-checked'), 'true', 'a branch with no rows keeps its own check')
  assert.deepEqual(control.value, [], 'and is not in the value')
  const heard: string[] = []
  root.addEventListener('change', (event: any) => heard.push(text(event.detail.item)))
  one('.tree-sub').innerHTML = '<li role="none"><div class="tree-item" role="treeitem" aria-checked="false" data-value="origin">origin</div></li>'
  await Promise.resolve()
  assert.equal(row('origin').getAttribute('aria-checked'), 'true')
  assert.deepEqual(control.value, ['origin'])
  assert.deepEqual(heard, ['remote'], 'the value changed, and the tree says so')
})

/** A tree whose rows can be renamed: each label is a tree-label. */
const named = `<ul class="tree" role="tree" aria-label="Files">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" aria-expanded="true" data-value="src"><span class="tree-label">src</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="a"><span class="tree-label">a.ts</span></div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="b" aria-disabled="true"><span class="tree-label">b.ts</span></div></li>
    </ul>
  </li>
  <li role="none"><div class="tree-item" role="treeitem">README.md</div></li>
</ul>`

function renamed(options: Parameters<typeof tree>[1] = { rename: true }) {
  const page = setup(named, false)
  const detach = tree(page.root, options)
  const heard: unknown[] = []
  page.root.addEventListener('rename', (event: any) => heard.push([event.target === page.root, event.detail.value, event.detail.label, page.text(event.detail.item.querySelector('.tree-label'))]))
  const changes: unknown[] = []
  page.root.addEventListener('change', (event: any) => changes.push(event.target))
  page.root.addEventListener('input', (event: any) => changes.push(event.target))
  const field = () => page.document.querySelector('.tree .editable-field') as any
  return { ...page, detach, heard, changes, field }
}

test('tree: F2 turns the label of the row in focus into an editable, and Enter saves it and gives focus back to the row', () => {
  const { row, press, field, one, heard, changes, document, key, type, errors } = renamed()
  const a = row('a.ts')
  const words = one('[data-value="a"] .tree-label')
  const text = words.firstChild
  a.focus()
  assert.equal(press('F2'), true)
  assert.equal(document.activeElement, field(), 'the field takes focus')
  assert.equal(field().value, 'a.ts')
  assert.equal(field().getAttribute('aria-label'), 'Rename a.ts')
  assert.equal(words.hidden, true, 'the editable takes the label\'s place')
  assert.equal(field().closest('.editable').previousElementSibling, words)
  assert.equal(one('[data-value="a"] .editable-preview').textContent, 'a.ts', 'the preview holds the cell open at the label\'s width')

  type(field(), 'alpha.ts')
  assert.equal(key(field(), 'Enter'), true)
  assert.equal(document.activeElement, a, 'focus returns to the row')
  assert.equal(document.querySelector('.tree .editable'), null, 'the field is gone')
  assert.equal(words.hidden, false)
  assert.equal(words.textContent, 'alpha.ts')
  assert.equal(words.firstChild, text, 'the text a framework wrote is written, not replaced')
  assert.deepEqual(heard, [[true, 'a', 'alpha.ts', 'alpha.ts']], 'the page hears the row, what it stood for and the new label')
  assert.deepEqual(changes, [], 'the field\'s own input and change stay in the field')
  assert.deepEqual(errors, [])
})

test('tree: Escape puts the label back, and an empty label is not saved', () => {
  const { row, press, field, one, heard, document, key, type } = renamed()
  const src = row('src')
  src.focus()
  press('F2')
  type(field(), 'source')
  assert.equal(key(field(), 'Escape'), true)
  assert.equal(document.activeElement, src)
  assert.equal(one('[data-value="src"] .tree-label').textContent, 'src')
  assert.deepEqual(heard, [])
  press('F2')
  type(field(), '')
  key(field(), 'Enter')
  assert.ok(field(), 'the field stays open for the reader to correct')
  type(field(), 'source')
  key(field(), 'Enter')
  assert.equal(document.activeElement, src)
  assert.deepEqual(heard, [[true, 'src', 'source', 'source']])
})

test('tree: leaving the field saves it and leaves focus where the reader took it', async () => {
  const { row, press, field, heard, document, type, errors } = renamed()
  row('a.ts').focus()
  press('F2')
  type(field(), 'alpha.ts')
  row('README.md').focus()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(document.querySelector('.tree .editable'), null)
  assert.equal(document.activeElement, row('README.md'))
  assert.deepEqual(heard, [[true, 'a', 'alpha.ts', 'alpha.ts']])
  assert.deepEqual(errors, [])
})

test('tree: F2 renames only with the option, a row with a label and a row that is not disabled', () => {
  const off = renamed({})
  off.row('a.ts').focus()
  assert.equal(off.press('F2'), false)
  assert.equal(off.field(), null)
  const { row, press, field, click, all } = renamed()
  row('README.md').focus()
  assert.equal(press('F2'), false, 'a row without a tree-label has nothing to rename')
  row('b.ts').focus()
  assert.equal(press('F2'), false, 'a disabled row is not renamed')
  assert.equal(field(), null)
  row('a.ts').focus()
  press('F2')
  click(field())
  assert.deepEqual(all('[aria-selected]'), [], 'a click in the field selects nothing')
})

test('tree: edit() renames a row from a menu or a button, with or without the option', () => {
  const { row, detach, field, document, key, type, heard } = renamed({})
  const control = detach as ReturnType<typeof tree>
  assert.equal(control.edit(row('README.md')), false, 'a row without a tree-label has nothing to rename')
  assert.equal(control.edit(row('a.ts')), true)
  assert.equal(document.activeElement, field())
  assert.equal(control.edit(row('src')), false, 'one rename at a time')
  type(field(), 'alpha.ts')
  key(field(), 'Enter')
  assert.equal(document.activeElement, row('alpha.ts'), 'focus goes to the row, wherever it was before')
  assert.deepEqual(heard, [[true, 'a', 'alpha.ts', 'alpha.ts']])
})

test('tree: detaching during a rename puts the label back', () => {
  const { row, press, field, detach, one } = renamed()
  row('a.ts').focus()
  press('F2')
  assert.ok(field())
  detach()
  assert.equal(field(), null)
  assert.equal(one('[data-value="a"] .tree-label').hidden, false)
})

test('tree: selecting or checking rows says input and then change, each with the row; setting the value says neither', () => {
  const said = (page: ReturnType<typeof setup>) => {
    const events: [string, string][] = []
    for (const type of ['input', 'change']) page.root.addEventListener(type, (event: any) => events.push([type, page.text(event.detail.item)]))
    return events
  }
  const one = setup(outline)
  const first = said(one)
  one.click(one.row('Principles'))
  assert.deepEqual(first, [['input', 'Principles'], ['change', 'Principles']])
  one.click(one.row('Principles'))
  assert.equal(first.length, 2, 'the selected row says nothing again')

  const many = several()
  const second = said(many)
  many.click(many.row('a.ts'), { ctrlKey: true })
  assert.deepEqual(second, [['input', 'a.ts'], ['change', 'a.ts']])
  many.control.value = ['b']
  assert.equal(second.length, 2)

  const checked = checkboxes()
  const third = said(checked)
  checked.click(checked.row('README.md'))
  assert.deepEqual(third, [['input', 'README.md'], ['change', 'README.md']])
  checked.control.value = []
  assert.equal(third.length, 2)
})

test('tree: a row a filter hides gives the tab stop to a row that is shown, and the keys pass over it', async () => {
  const { row, stops, press, focus } = setup(outline)
  assert.deepEqual(stops(), ['Introduction'])
  row('Introduction').parentElement.hidden = true
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(stops(), ['Theme'], 'the rows under a hidden branch are hidden with it')
  row('Introduction').parentElement.hidden = false
  row('Theme').focus()
  press('ArrowUp')
  assert.equal(focus(), 'Principles', 'shown again, they are walked again')
})

/* A checkbox tree in a form. */

test('tree: a checked row enables the hidden field it holds, so a form posts the checked rows', () => {
  const field = (value: string) => `<input type="hidden" name="files" value="${value}" disabled>`
  const html = `<form>${checks.replace(/(data-value="(x|y|a|b|readme)">)/g, (_, open, value) => `${open}${field(value)}`).replace('value="a" disabled', 'value="a"')}</form>`
  const { row, press, click, one, window, control } = checkboxes(html)
  const posted = () => new (window as any).FormData(one('form')).getAll('files')
  assert.deepEqual(posted(), ['a'], 'what the markup checked posts before anything is pressed')
  click(row('README.md'))
  assert.deepEqual(posted(), ['a', 'readme'])
  row('lib').focus()
  press(' ')
  assert.deepEqual(posted(), ['x', 'y', 'a', 'readme'], 'the rows under a checked branch post; the branch holds no field and posts nothing')
  row('src').focus()
  press(' ')
  press(' ')
  assert.deepEqual(posted(), ['readme'])
  control.value = ['b']
  assert.deepEqual(posted(), ['b'], 'a value set from outside posts too')
})

/* Moving rows. */

const library = `<ul class="tree" role="tree" aria-label="Files">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="finance" aria-expanded="true" aria-level="1" aria-posinset="1" aria-setsize="5" tabindex="0"><span class="tree-label">Finance</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="invoices" aria-level="2" aria-posinset="1" aria-setsize="3"><span class="tree-label">Invoices</span><span class="tree-handle" aria-hidden="true"></span></div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="receipts" aria-level="2" aria-posinset="2" aria-setsize="3"><span class="tree-label">Receipts</span><span class="tree-handle" aria-hidden="true"></span></div></li>
      <li role="none"><div class="tree-item" role="treeitem" data-value="taxes" aria-level="2" aria-posinset="3" aria-setsize="3"><span class="tree-label">Taxes</span><span class="tree-handle" aria-hidden="true"></span></div></li>
    </ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="archive" aria-expanded="false" aria-level="1" aria-posinset="2" aria-setsize="5"><span class="tree-label">Archive</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="2024" aria-level="2" aria-posinset="1" aria-setsize="1"><span class="tree-label">2024</span></div></li>
    </ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="drafts" aria-level="1" aria-posinset="3" aria-setsize="5"><span class="tree-label">Drafts</span></div>
    <ul class="tree-sub" role="group"></ul>
  </li>
  <li role="none"><div class="tree-item" role="treeitem" data-value="notes" aria-level="1" aria-posinset="4" aria-setsize="5"><span class="tree-label">Notes</span></div></li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="trash" draggable="false" aria-level="1" aria-posinset="5" aria-setsize="5"><span class="tree-label">Trash</span></div>
    <ul class="tree-sub" role="group"></ul>
  </li>
</ul>
<p class="tree-status" role="status"></p>`

/** Every tree a test attached: a test that fails in the middle of a drag must not leave the drag running. */
const attachedTrees: (() => void)[] = []
afterEach(() => {
  for (const detach of attachedTrees.splice(0)) detach()
})

function moving(options: Parameters<typeof tree>[1] = { movable: true }, html = library) {
  const page = dom(html)
  const root = page.one<HTMLElement>('.tree')
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const control = tree(root, options)
  attachedTrees.push(control)
  const moves: any[] = []
  root.addEventListener('move', (event: any) => moves.push(event.detail))
  /** The tree as it stands: each row's value, set in by its level, and `+` or `-` for an open or a closed branch. */
  const shape = () => page.all('.tree-item').map((item) => {
    let level = 0
    for (let sub = item.closest('.tree-sub'); sub; sub = sub.parentElement!.closest('.tree-sub')) level += 1
    const state = item.getAttribute('aria-expanded')
    return `${'  '.repeat(level)}${item.getAttribute('data-value')}${state === 'true' ? ' +' : state === 'false' ? ' -' : ''}`
  })
  /** The rows a browser would draw: the ones under no closed branch. */
  const drawn = () => page.all<HTMLElement>('.tree-item').filter((item) => {
    for (let sub = item.closest('.tree-sub'); sub; sub = sub.parentElement!.closest('.tree-sub')) {
      if (sub.previousElementSibling?.getAttribute('aria-expanded') === 'false') return false
    }
    return true
  })
  /**
   * happy-dom has no layout. The tree is 240 wide; the rows that are drawn are 28 tall and stand one under
   * the other from the top, each level set in by 16.
   */
  root.getBoundingClientRect = () => ({ left: 0, right: 240, top: 0, bottom: drawn().length * 28, width: 240, height: drawn().length * 28 } as DOMRect)
  for (const item of page.all<HTMLElement>('.tree-item')) {
    item.getBoundingClientRect = () => {
      let level = 0
      for (let sub = item.closest('.tree-sub'); sub; sub = sub.parentElement!.closest('.tree-sub')) level += 1
      const top = drawn().indexOf(item) * 28
      return { left: level * 16, right: 240, top, bottom: top + 28, width: 240 - level * 16, height: 28 } as DOMRect
    }
  }
  /** The middle of a row, or a part of it from 0 at its top to 1 at its foot. */
  const at = (value: string, part = 0.5) => {
    const box = row(value).getBoundingClientRect()
    return [box.left + 40, box.top + box.height * part] as const
  }
  const down = (value: string, init: Record<string, unknown> = {}, target: any = row(value)) => page.pointer(target, 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: at(value)[0], clientY: at(value)[1], ...init })
  const send = (type: string, x: number, y: number, init: Record<string, unknown> = {}) => page.document.dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y, ...init }) as any)
  const move = (x: number, y: number, init: Record<string, unknown> = {}) => send('pointermove', x, y, init)
  const up = (x = 0, y = 0) => send('pointerup', x, y, { buttons: 0 })
  /** Carry a row with a mouse to a point. */
  const drag = (value: string, x: number, y: number) => {
    down(value)
    move(x, y)
  }
  /** Where the mark of a place stands. */
  const marked = () => [
    ...page.all('.tree-item-target').map((each) => `before ${each.getAttribute('data-value')}`),
    ...page.all('.tree-item-into').map((each) => `into ${each.getAttribute('data-value')}`),
    ...page.all('.tree-sub-target').map((each) => `end of ${each.previousElementSibling!.getAttribute('data-value')}`),
    ...(root.classList.contains('tree-target') ? ['end of the tree'] : []),
  ]
  const carried = () => page.all('.tree-item-carried').map((each) => each.getAttribute('data-value'))
  const status = page.one<HTMLElement>('.tree-status')
  /** What the status region says once its pause is over. */
  const said = async () => {
    await new Promise((resolve) => setTimeout(resolve, 450))
    return status.textContent
  }
  const press = (name: string, init: Record<string, unknown> = {}) => page.key(page.document.activeElement, name, init)
  /** Alt with Enter on a row: pick it up with the keys. */
  const grab = (value: string) => {
    row(value).focus()
    return press('Enter', { altKey: true })
  }
  const told = (detail: any) => [detail.value, detail.parent?.getAttribute('data-value') ?? null, detail.index, detail.from.parent?.getAttribute('data-value') ?? null, detail.from.index]
  return { ...page, root, row, control, moves, shape, at, down, move, up, drag, send, marked, carried, said, press, grab, told, status }
}

const start = ['finance +', '  invoices', '  receipts', '  taxes', 'archive -', '  2024', 'drafts', 'notes', 'trash']

test('tree: a tree that is not movable carries nothing, by a key or by a pointer', () => {
  const { grab, drag, up, at, carried, shape, moves, row, document } = moving({})
  assert.equal(grab('receipts'), false, 'Alt with Enter is left alone')
  assert.deepEqual(carried(), [])
  drag('receipts', ...at('notes', 0.9))
  assert.deepEqual(carried(), [])
  up()
  assert.deepEqual(shape(), start)
  assert.deepEqual(moves, [])
  assert.equal(document.activeElement, row('receipts'))
})

test('tree: Alt with Enter picks a row up, the arrows choose a place among its siblings, and Enter drops it there', async () => {
  const { grab, press, carried, marked, said, shape, moves, told, row, document, errors } = moving()
  assert.equal(grab('invoices'), true)
  assert.deepEqual(carried(), ['invoices'])
  assert.deepEqual(marked(), [], 'its own place needs no mark')
  assert.match(await said(), /^Invoices, picked up in Finance, 1 of 3\. /)
  assert.equal(press('ArrowDown'), true)
  assert.deepEqual(marked(), ['before taxes'])
  assert.deepEqual(shape(), start, 'nothing moves until the row is dropped')
  assert.equal(await said(), 'Invoices: in Finance, 2 of 3.')
  press('ArrowDown')
  assert.deepEqual(marked(), ['end of finance'])
  press('ArrowDown')
  assert.deepEqual(marked(), ['end of finance'], 'the last place is the last')
  press('Home')
  assert.deepEqual(marked(), [], 'back where it was')
  press('End')
  assert.equal(press('Enter'), true)
  assert.deepEqual(shape(), ['finance +', '  receipts', '  taxes', '  invoices', 'archive -', '  2024', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['invoices', 'finance', 2, 'finance', 0]], 'one move for the whole carry')
  assert.deepEqual(carried(), [])
  assert.deepEqual(marked(), [])
  assert.equal(document.activeElement, row('invoices'), 'focus stays on the row')
  assert.equal(row('invoices').getAttribute('tabindex'), '0')
  assert.deepEqual(['receipts', 'taxes', 'invoices'].map((value) => row(value).getAttribute('aria-posinset')), ['1', '2', '3'])
  assert.equal(await said(), 'Moved Invoices into Finance, 3 of 3.')
  assert.equal(press('ArrowUp'), true, 'the keys walk the tree again')
  assert.equal(document.activeElement, row('taxes'))
  assert.deepEqual(errors, [])
})

test('tree: the arrow that closes a branch moves a carried row out, after its parent, and the levels are written again', async () => {
  const { grab, press, marked, shape, moves, told, row, said } = moving()
  grab('taxes')
  press('ArrowLeft')
  assert.deepEqual(marked(), ['before archive'], 'the place after Finance, at its level')
  press('ArrowLeft')
  assert.deepEqual(marked(), ['before archive'], 'the top level has no level above it')
  press(' ')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', 'taxes', 'archive -', '  2024', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['taxes', null, 1, 'finance', 2]])
  assert.equal(row('taxes').getAttribute('aria-level'), '1')
  assert.deepEqual(['finance', 'taxes', 'archive', 'drafts', 'notes', 'trash'].map((value) => `${row(value).getAttribute('aria-posinset')}/${row(value).getAttribute('aria-setsize')}`), ['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'])
  assert.deepEqual(['invoices', 'receipts'].map((value) => row(value).getAttribute('aria-setsize')), ['2', '2'])
  assert.equal(await said(), 'Moved Taxes to the top level, 2 of 6.')
})

test('tree: the arrow that opens a branch moves a carried row into the row above, as its last row, and opens it', async () => {
  const { grab, press, marked, shape, moves, told, row, said, root } = moving()
  const opened: string[] = []
  root.addEventListener('expand', (event: any) => opened.push(event.detail.value))
  grab('drafts')
  press('ArrowRight')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'the closed branch opens, so the place is seen')
  assert.deepEqual(marked(), ['end of archive'])
  assert.equal(await said(), 'Drafts: in Archive, 2 of 2.')
  press('Enter')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', '  taxes', 'archive +', '  2024', '  drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['drafts', 'archive', 1, null, 2]])
  assert.equal(row('drafts').getAttribute('aria-level'), '2')
  assert.deepEqual(opened, ['archive'])
})

test('tree: a leaf that receives its first row becomes a branch, and a branch that loses its last becomes a leaf', () => {
  const { grab, press, marked, shape, row } = moving()
  grab('notes')
  press('ArrowRight')
  assert.deepEqual(marked(), ['into drafts'], 'an empty branch has no gap to draw a line in: the row itself is the place')
  press('Enter')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', '  taxes', 'archive -', '  2024', 'drafts +', '  notes', 'trash'])
  press('Enter', { altKey: true })
  press('ArrowLeft')
  press('Enter')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', '  taxes', 'archive -', '  2024', 'drafts', 'notes', 'trash'])
  assert.equal(row('drafts').hasAttribute('aria-expanded'), false, 'a row with nothing under it has nothing to expand')
  assert.equal(row('drafts').hasAttribute('aria-busy'), false, 'and waits for nothing')
})

test('tree: a row that holds no list takes no rows, and the status says so', async () => {
  const { grab, press, marked, said, shape } = moving()
  grab('receipts')
  press('ArrowRight')
  assert.deepEqual(marked(), [])
  assert.equal(await said(), 'Receipts cannot go into Invoices.')
  press('Enter')
  assert.deepEqual(shape(), start)
})

test('tree: Escape puts a carried row back, closes what the keys opened, and moves nothing', async () => {
  const { grab, press, marked, carried, shape, moves, said, row, document } = moving()
  grab('drafts')
  press('ArrowRight')
  assert.deepEqual(marked(), ['end of archive'])
  assert.equal(press('Escape'), true)
  assert.deepEqual(marked(), [])
  assert.deepEqual(carried(), [])
  assert.deepEqual(shape(), start, 'Archive is closed again')
  assert.deepEqual(moves, [])
  assert.equal(document.activeElement, row('drafts'))
  assert.equal(await said(), 'Drafts, move cancelled. Still at the top level, 3 of 5.')
  assert.equal(press('ArrowDown'), true)
  assert.equal(document.activeElement, row('notes'), 'the keys walk again')
})

test('tree: leaving a carried row drops it where the keys chose, and focus stays where it went', () => {
  const { grab, press, shape, moves, row, document, carried } = moving({ movable: true }, `${library}<button id="next">Next</button>`)
  grab('invoices')
  press('ArrowDown')
  document.getElementById('next')!.focus()
  assert.deepEqual(shape().slice(0, 4), ['finance +', '  receipts', '  invoices', '  taxes'])
  assert.equal(moves.length, 1)
  assert.deepEqual(carried(), [])
  assert.equal(document.activeElement, document.getElementById('next'))
  assert.equal(row('invoices').getAttribute('tabindex'), '0', 'the tab stop is still the row that moved')
})

test('tree: while a row is carried the keys of the tree are the carry\'s, and no letter looks for a row', () => {
  const { grab, press, document, row, carried } = moving()
  grab('invoices')
  assert.equal(press('t'), true)
  assert.equal(press('F2'), true)
  assert.equal(document.activeElement, row('invoices'))
  assert.deepEqual(carried(), ['invoices'])
  assert.equal(press('Tab'), false, 'Tab is the browser\'s')
})

test('tree: a locked row is not carried, takes no rows, and no sibling crosses it', async () => {
  const { grab, press, marked, carried, said, shape, drag, up, at, moves, control, row } = moving()
  grab('trash')
  assert.deepEqual(carried(), [])
  assert.equal(await said(), 'Trash is locked: nothing moves past it or into it.')
  grab('notes')
  press('ArrowDown')
  assert.deepEqual(marked(), [])
  assert.equal(await said(), 'Trash is locked: nothing moves past it or into it.')
  press('End')
  assert.deepEqual(marked(), [])
  press('Escape')
  drag('trash', ...at('finance', 0.1))
  assert.deepEqual(carried(), [], 'a mouse does not carry it')
  up()
  drag('invoices', ...at('trash', 0.5))
  assert.deepEqual(marked(), ['before trash'], 'not into it, and not after it: before it')
  drag('invoices', ...at('trash', 0.95))
  up(...at('trash', 0.95))
  assert.deepEqual(shape(), ['finance +', '  receipts', '  taxes', 'archive -', '  2024', 'drafts', 'notes', 'invoices', 'trash'], 'a row from another branch lands before the locked rows a list ends with')
  assert.equal(control.move(row('receipts'), row('trash'), 0), false)
  assert.equal(control.move(row('receipts'), null, 6), false)
  assert.equal(moves.length, 1)
})

test('tree: a disabled row is locked too', async () => {
  const { grab, press, marked, said } = moving({ movable: true }, library.replace('data-value="receipts"', 'data-value="receipts" aria-disabled="true"'))
  grab('invoices')
  press('ArrowDown')
  assert.deepEqual(marked(), [])
  assert.equal(await said(), 'Receipts is locked: nothing moves past it or into it.')
})

test('tree: allow refuses a place before it is marked, and a cancelled move leaves the row to the page', async () => {
  const refused = moving({ movable: true, allow: (move) => move.parent?.getAttribute('data-value') !== 'archive' })
  refused.grab('drafts')
  refused.press('ArrowRight')
  assert.deepEqual(refused.marked(), [])
  assert.equal(refused.row('archive').getAttribute('aria-expanded'), 'false', 'a branch that takes nothing is not opened')
  assert.equal(await refused.said(), 'Drafts cannot go into Archive.')
  refused.press('Escape')
  refused.drag('notes', ...refused.at('archive', 0.4))
  assert.deepEqual(refused.marked(), ['before archive'], 'the middle of a branch that refuses is the place before it or after it')
  refused.move(...refused.at('archive', 0.6))
  assert.deepEqual(refused.marked(), ['before drafts'])
  refused.up()

  const owned = moving()
  owned.root.addEventListener('move', (event: any) => event.preventDefault())
  owned.grab('invoices')
  owned.press('ArrowDown')
  owned.press('Enter')
  assert.deepEqual(owned.shape(), start, 'the page said it draws the move itself')
  assert.deepEqual(owned.moves.map(owned.told), [['invoices', 'finance', 1, 'finance', 0]])
  assert.equal(owned.control.move(owned.row('notes'), owned.row('drafts'), 0), true, 'handed to the page')
  assert.deepEqual(owned.shape(), start)
})

test('tree: a row the page draws in its new place is found by its value, opened to and given focus', async () => {
  const { root, grab, press, row, one, document, said, moves } = moving()
  root.addEventListener('move', (event: any) => {
    event.preventDefault()
    // The page draws from its data: the row that arrives is a new node.
    const { item } = event.detail
    const copy = item.parentElement.cloneNode(true)
    item.parentElement.remove()
    copy.querySelector('.tree-item').removeAttribute('tabindex')
    one('.tree-item[data-value="archive"] + .tree-sub').append(copy)
  })
  grab('drafts')
  press('ArrowRight')
  press('Enter')
  press('ArrowLeft') // nothing is carried any more: the key folds Archive, which the carry opened
  row('archive').setAttribute('aria-expanded', 'false')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(moves.length, 1)
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'the way to the row is opened')
  assert.equal(document.activeElement, row('drafts'))
  assert.equal(row('drafts').getAttribute('tabindex'), '0')
  assert.equal(await said(), 'Moved Drafts into Archive, 2 of 2.')
})

test('tree: a mouse carries a row once the press has moved, and the line stands before the row under its upper half', () => {
  const { down, move, up, at, carried, marked, shape, moves, told, click, row, root, document } = moving()
  const [x, y] = at('taxes')
  down('taxes')
  move(x + 2, y + 2)
  assert.deepEqual(carried(), [], 'a press that has not moved is still a click')
  move(...at('invoices', 0.2))
  assert.deepEqual(carried(), ['taxes'])
  assert.deepEqual(marked(), ['before invoices'])
  move(...at('invoices', 0.8))
  assert.deepEqual(marked(), ['before receipts'], 'the lower half is the place after it')
  move(...at('receipts', 0.8))
  assert.deepEqual(marked(), [], 'the place it has is no place to go')
  move(...at('taxes'))
  assert.deepEqual(marked(), [], 'and neither is itself')
  move(...at('finance', 0.2))
  assert.deepEqual(marked(), ['before finance'])
  move(...at('finance', 0.8))
  assert.deepEqual(marked(), ['before invoices'], 'under an open branch stands its first row')
  assert.deepEqual(shape(), start)
  up(...at('finance', 0.8))
  assert.deepEqual(shape(), ['finance +', '  taxes', '  invoices', '  receipts', 'archive -', '  2024', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['taxes', 'finance', 0, 'finance', 2]])
  assert.deepEqual(carried(), [])
  assert.equal(document.activeElement, row('taxes'))
  const selected: unknown[] = []
  root.addEventListener('change', (event) => selected.push(event))
  click(row('finance'))
  assert.equal(row('finance').getAttribute('aria-expanded'), 'true', 'the click the release makes folds nothing')
  click(row('finance'))
  assert.equal(row('finance').getAttribute('aria-expanded'), 'false', 'the next click is a click')
})

test('tree: after the last row of a branch, how far in the pointer stands chooses the level', () => {
  const { drag, move, up, at, marked, shape, moves, told } = moving()
  const [, y] = at('taxes', 0.8)
  drag('invoices', 60, y)
  assert.deepEqual(marked(), ['end of finance'], 'at the rows\' own depth: inside Finance, at its end')
  move(8, y)
  assert.deepEqual(marked(), ['before archive'], 'further out: after Finance, at its level')
  up(8, y)
  assert.deepEqual(shape(), ['finance +', '  receipts', '  taxes', 'invoices', 'archive -', '  2024', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['invoices', null, 1, 'finance', 0]])
})

test('tree: the middle of a closed branch is the place inside it, and a pointer that rests there opens it', async () => {
  const { drag, move, up, at, marked, shape, row, moves, told } = moving()
  drag('notes', ...at('archive', 0.1))
  assert.deepEqual(marked(), ['before archive'])
  move(...at('archive', 0.5))
  assert.deepEqual(marked(), ['into archive'])
  move(...at('archive', 0.9))
  assert.deepEqual(marked(), ['before drafts'], 'its foot is the place after it')
  move(...at('archive', 0.5))
  await new Promise((resolve) => setTimeout(resolve, 650))
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true')
  assert.deepEqual(marked(), ['before 2024'], 'open, the pointer is over its upper row: the place under it is its first')
  move(...at('2024', 0.8))
  assert.deepEqual(marked(), ['end of archive'])
  up(...at('2024', 0.8))
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', '  taxes', 'archive +', '  2024', '  notes', 'drafts', 'trash'])
  assert.deepEqual(moves.map(told), [['notes', 'archive', 1, null, 3]])
})

test('tree: a row released on a closed branch goes into it, after its rows, and the branch opens', () => {
  const { drag, up, at, shape } = moving()
  drag('receipts', ...at('archive', 0.5))
  up(...at('archive', 0.5))
  assert.deepEqual(shape(), ['finance +', '  invoices', '  taxes', 'archive +', '  2024', '  receipts', 'drafts', 'notes', 'trash'])
})

test('tree: no row goes into itself or under itself', () => {
  const { drag, move, up, at, marked, shape, control, row, moves } = moving()
  drag('finance', ...at('invoices', 0.5))
  assert.deepEqual(marked(), [])
  move(...at('taxes', 0.9))
  assert.deepEqual(marked(), [], 'the rows it holds are part of what is carried')
  up(...at('taxes', 0.9))
  assert.deepEqual(shape(), start)
  const nested = moving({ movable: true }, library.replace('<li role="none"><div class="tree-item" role="treeitem" data-value="invoices" aria-level="2" aria-posinset="1" aria-setsize="3"><span class="tree-label">Invoices</span><span class="tree-handle" aria-hidden="true"></span></div></li>', '<li role="none"><div class="tree-item tree-toggle" role="treeitem" data-value="invoices"><span class="tree-label">Invoices</span></div><ul class="tree-sub" role="group"></ul></li>'))
  assert.equal(nested.control.move(nested.row('finance'), nested.row('invoices'), 0), false)
  assert.equal(nested.control.move(nested.row('finance'), nested.row('finance'), 0), false)
  assert.equal(control.move(row('finance'), null, 0), false, 'the place it has is no move')
  assert.deepEqual([...moves, ...nested.moves], [])
})

test('tree: Escape, a cancelled pointer, a lost capture and a button let go elsewhere each put everything back', async () => {
  for (const end of ['Escape', 'pointercancel', 'lostpointercapture', 'no button']) {
    const { drag, move, up, send, at, marked, carried, shape, moves, key, document, root, pointer, said, row, click } = moving()
    drag('notes', ...at('archive', 0.5))
    await new Promise((resolve) => setTimeout(resolve, 650))
    assert.equal(row('archive').getAttribute('aria-expanded'), 'true', end)
    move(...at('2024', 0.8))
    assert.deepEqual(marked(), ['end of archive'], end)
    if (end === 'Escape') assert.equal(key(document.body, 'Escape'), true)
    else if (end === 'pointercancel') send('pointercancel', 0, 0)
    else if (end === 'lostpointercapture') {
      // The capture a finger gave the handle it touched ends when the tree takes the pointer: that is no loss.
      pointer(row('notes'), 'lostpointercapture', { pointerId: 1 })
      assert.deepEqual(marked(), ['end of archive'])
      pointer(root, 'lostpointercapture', { pointerId: 1 })
    }
    else move(...at('2024', 0.8), { buttons: 0 })
    assert.deepEqual(marked(), [], end)
    assert.deepEqual(carried(), [], end)
    assert.deepEqual(shape(), start, `${end}: the branch the pointer opened is closed again`)
    move(...at('finance', 0.1))
    up(...at('finance', 0.1))
    assert.deepEqual(shape(), start, `${end}: what follows is not a drag`)
    assert.deepEqual(moves, [], end)
    click(row('archive'))
    assert.equal(row('archive').getAttribute('aria-expanded'), 'false', `${end}: the click of the release is not a click`)
    assert.equal(await said(), 'Notes, move cancelled. Still at the top level, 4 of 5.', end)
    click(row('archive'))
    assert.equal(row('archive').getAttribute('aria-expanded'), 'true', `${end}: a click that comes later is`)
  }
})

test('tree: a release no click follows leaves the next click alone, and Space that drops a row activates nothing as it comes up', async () => {
  const { drag, up, at, row, click, grab, press, document, window } = moving()
  drag('notes', ...at('finance', 0.1))
  up(...at('finance', 0.1))
  await new Promise((resolve) => setTimeout(resolve, 0))
  click(row('archive'))
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'no click came with the release, so this one is a click')
  grab('invoices')
  press('ArrowDown')
  press(' ')
  const lifted = new window.KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true })
  document.activeElement.dispatchEvent(lifted as any)
  assert.equal(lifted.defaultPrevented, true)
  const again = new window.KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true })
  document.activeElement.dispatchEvent(again as any)
  assert.equal(again.defaultPrevented, false, 'only the one that dropped')
})

test('tree: detaching during a carry takes the marks away', () => {
  const { drag, at, marked, carried, control, up, shape } = moving()
  drag('notes', ...at('finance', 0.1))
  assert.deepEqual(marked(), ['before finance'])
  control()
  assert.deepEqual(marked(), [])
  assert.deepEqual(carried(), [])
  up(...at('finance', 0.1))
  assert.deepEqual(shape(), start)
})

test('tree: a finger carries a row by its handle and by nothing else', () => {
  const { down, move, up, at, carried, shape, row, click } = moving()
  const touch = { pointerType: 'touch' }
  down('receipts', touch)
  move(...at('invoices', 0.2), touch)
  assert.deepEqual(carried(), [], 'a press on the row is the start of a scroll')
  up()
  const grip = row('receipts').querySelector('.tree-handle')
  assert.equal(down('receipts', touch, grip), false, 'under the handle nothing scrolls')
  move(...at('invoices', 0.2), touch)
  assert.deepEqual(carried(), ['receipts'])
  up(...at('invoices', 0.2))
  assert.deepEqual(shape().slice(0, 4), ['finance +', '  receipts', '  invoices', '  taxes'])
  const selected: unknown[] = []
  row('receipts').closest('.tree')!.addEventListener('change', () => selected.push(1))
  click(grip)
  click(grip)
  assert.deepEqual(selected, [], 'a tap on the handle does not select the row')
})

test('tree: a second pointer does not steer a carry', () => {
  const { drag, send, at, marked } = moving()
  drag('notes', ...at('finance', 0.1))
  send('pointermove', ...at('drafts', 0.1), { pointerId: 2 })
  assert.deepEqual(marked(), ['before finance'])
  send('pointerup', 0, 0, { pointerId: 2 })
  assert.deepEqual(marked(), ['before finance'])
  send('pointercancel', 0, 0)
})

test('tree: move() moves a row as a drop does', async () => {
  const { control, row, shape, moves, told, said } = moving({})
  assert.equal(control.move(row('2024'), row('finance'), 1), true, 'with or without the option')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  2024', '  receipts', '  taxes', 'archive', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['2024', 'finance', 1, 'archive', 0]])
  assert.equal(await said(), 'Moved 2024 into Finance, 2 of 4.')
})

test('tree: a branch that is a details moves whole, and the details a row goes into opens', () => {
  const page = dom(folders())
  const root = page.one<HTMLElement>('.tree')
  const control = tree(root, { movable: true })
  const row = (name: string) => page.all<HTMLElement>('.tree-item').find((item) => item.firstChild?.textContent?.trim() === name)!
  assert.equal(control.move(row('README.md'), row('tests'), 0), true)
  assert.equal(row('tests').parentElement!.hasAttribute('open'), true)
  assert.deepEqual([...row('tests').parentElement!.querySelectorAll('.tree-item')].slice(1).map((item) => item.textContent), ['README.md', 'master.test.ts'])
  assert.equal(control.move(row('ui'), null, 0), true)
  assert.deepEqual([...root.children].map((item) => item.querySelector('.tree-item')!.firstChild!.textContent!.trim()), ['ui', 'packages', 'LICENSE'])
  assert.equal(row('ui').parentElement!.querySelectorAll('.tree-item').length, 4, 'with the rows it holds')
  assert.equal(control.move(row('ui'), row('LICENSE'), 0), false, 'a link holds no list')
})

test('tree: a move settles the checks above where the row was and where it went', () => {
  const html = checks.replace('<ul class="tree" role="tree"', '<ul class="tree" role="tree"').replace('data-value="a">', 'data-value="a"><input type="hidden" name="files" value="a">')
  const { row, control, state } = checkboxes(html)
  assert.equal(state().src, 'mixed')
  assert.equal(state().lib, 'false')
  control.move(row('a.ts'), row('lib'), 0)
  assert.equal(state().lib, 'mixed')
  assert.equal(state().src, 'mixed')
  control.move(row('a.ts'), null, 0)
  assert.equal(state().lib, 'false')
  assert.equal(state().src, 'false')
  assert.equal(state().a, 'true', 'the row keeps its own check')
})

/* Branches that open: a folder that is also a place to go. */

const chevron = '<svg class="icon tree-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8L6 12.5"/></svg>'
const places = `<ul class="tree" role="tree" aria-label="Folders">
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="brand" aria-expanded="false" aria-selected="false" tabindex="0">${chevron}<span class="tree-label">Brand</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item tree-toggle" role="treeitem" data-value="logos">${chevron}<span class="tree-label">Logos</span></div><ul class="tree-sub" role="group"></ul></li>
    </ul>
  </li>
  <li role="none">
    <a class="tree-item tree-toggle" role="treeitem" href="#clients" data-value="clients" aria-expanded="false">${chevron}<span class="tree-label">Clients</span></a>
    <ul class="tree-sub" role="group">
      <li role="none"><a class="tree-item" role="treeitem" href="#northwind" data-value="northwind"><span class="tree-label">Northwind</span></a></li>
    </ul>
  </li>
  <li role="none">
    <div class="tree-item tree-toggle" role="treeitem" data-value="shared" aria-expanded="false">${chevron}<span class="tree-label">Shared</span></div>
    <ul class="tree-sub" role="group">
      <li role="none"><div class="tree-item" role="treeitem" data-value="press"><span class="tree-label">Press</span></div></li>
    </ul>
  </li>
</ul>`

function opening() {
  const page = dom(places)
  const root = page.one<HTMLElement>('.tree')
  const row = (value: string) => page.one<HTMLElement>(`.tree-item[data-value="${value}"]`)
  const control = tree(root)
  attachedTrees.push(control)
  const changes: string[] = []
  root.addEventListener('change', (event: any) => changes.push(event.detail.item.getAttribute('data-value')))
  const open = (value: string) => row(value).getAttribute('aria-expanded')
  const selected = (value: string) => row(value).getAttribute('aria-selected')
  const press = (name: string, init: Record<string, unknown> = {}) => page.key(page.document.activeElement, name, init)
  return { ...page, root, row, control, changes, open, selected, press }
}

test('tree: a branch that says aria-selected is selected by a click on its row and folded by its chevron alone', () => {
  const { row, click, changes, open, selected, control } = opening()
  click(row('brand').querySelector('.tree-label'))
  assert.equal(selected('brand'), 'true', 'the row is selected')
  assert.equal(open('brand'), 'false', 'and stays closed')
  assert.deepEqual(changes, ['brand'])
  assert.equal(control.value, 'brand')
  click(row('brand').querySelector('.tree-chevron path'))
  assert.equal(open('brand'), 'true', 'the chevron opens it')
  assert.deepEqual(changes, ['brand'], 'and selects nothing')
  click(row('brand').querySelector('.tree-chevron'))
  assert.equal(open('brand'), 'false')
  click(row('brand'))
  assert.deepEqual(changes, ['brand'], 'the selected row is not selected again')

  click(row('brand').querySelector('.tree-chevron'))
  click(row('logos'))
  assert.equal(selected('logos'), 'true')
  assert.equal(selected('brand'), 'false', 'a branch the selection leaves still says it can be selected')
  click(row('brand').querySelector('.tree-label'))
  assert.equal(selected('brand'), 'true')
  assert.equal(row('logos').hasAttribute('aria-selected'), false, 'a leaf loses the attribute, as it always did')
  control.value = 'logos'
  assert.equal(selected('brand'), 'false', 'a value set from outside leaves it the same way')
  assert.deepEqual(changes, ['brand', 'logos', 'brand'])
})

test('tree: Enter and Space select a branch that can be selected, and the horizontal arrows open and close it', () => {
  const { row, press, changes, open, selected, document } = opening()
  row('brand').focus()
  press('ArrowRight')
  assert.equal(open('brand'), 'true')
  assert.deepEqual(changes, [], 'opening selects nothing')
  press('Enter')
  assert.equal(selected('brand'), 'true')
  assert.equal(open('brand'), 'true', 'Enter does what the row does, and leaves the branch as it is')
  press('ArrowLeft')
  assert.equal(open('brand'), 'false')
  press('ArrowDown')
  press('ArrowDown')
  assert.equal(document.activeElement, row('shared'))
  press(' ')
  assert.equal(open('shared'), 'true', 'a branch with nothing of its own to do still folds on Space')
  assert.equal(row('shared').hasAttribute('aria-selected'), false)
  assert.deepEqual(changes, ['brand'])
})

test('tree: a branch that is a link is followed by a click on its row, and its chevron folds it without following', () => {
  const { row, click, open, press } = opening()
  const followed = click(row('clients').querySelector('.tree-label'))
  assert.equal(followed, true, 'the click is left to the link')
  assert.equal(open('clients'), 'false', 'which does not fold')
  const folded = click(row('clients').querySelector('.tree-chevron'))
  assert.equal(folded, false, 'the chevron does not follow the link')
  assert.equal(open('clients'), 'true')
  row('clients').focus()
  assert.equal(press('Enter'), false, 'Enter is left to the link')
  assert.equal(open('clients'), 'true')
  press('ArrowLeft')
  assert.equal(open('clients'), 'false')
})

test('tree: a branch with nothing of its own to do folds on a click anywhere on its row', () => {
  const { row, click, open, changes } = opening()
  click(row('shared').querySelector('.tree-label'))
  assert.equal(open('shared'), 'true')
  click(row('shared'))
  assert.equal(open('shared'), 'false')
  assert.deepEqual(changes, [])
})

test('tree: the chevron\'s target runs from the start of the row, 24 pixels for a mouse and 44 for a finger', () => {
  const { row, click, pointer, open, selected, root } = opening()
  const brand = row('brand')
  // The row starts 16 in and is 28 tall; its chevron stands 4 in from its start and is 14 wide.
  brand.getBoundingClientRect = () => ({ left: 16, right: 240, top: 0, bottom: 28, width: 224, height: 28 } as DOMRect)
  brand.querySelector<HTMLElement>('.tree-chevron')!.getBoundingClientRect = () => ({ left: 20, right: 34, top: 7, bottom: 21, width: 14, height: 14 } as DOMRect)
  const at = (x: number, y = 14) => ({ detail: 1, clientX: x, clientY: y })
  click(brand, at(39))
  assert.equal(open('brand'), 'true', 'beside the chevron, within 24 of the row\'s start, is the chevron')
  assert.equal(selected('brand'), 'false')
  click(brand, at(41))
  assert.equal(open('brand'), 'true', 'further along is the row')
  assert.equal(selected('brand'), 'true')
  click(brand, at(30, 40))
  assert.equal(open('brand'), 'true', 'a point under the row is not on its chevron')

  pointer(brand, 'pointerdown', { pointerType: 'touch', pointerId: 2, isPrimary: true })
  click(brand, at(58))
  assert.equal(open('brand'), 'false', 'a finger has 44')
  click(brand, at(62))
  assert.equal(open('brand'), 'false')
  pointer(brand, 'pointerdown', { pointerType: 'mouse', pointerId: 1, isPrimary: true })
  click(brand, at(58))
  assert.equal(open('brand'), 'false', 'and a mouse after it has 24 again')

  root.setAttribute('dir', 'rtl')
  root.style.direction = 'rtl'
  click(brand, at(220))
  assert.equal(open('brand'), 'true', 'from right to left the target is at the row\'s other end')
  // A click a key makes says no place: it is the row's.
  click(brand, { detail: 0, clientX: 230, clientY: 14 })
  assert.equal(open('brand'), 'true')
})

/* What the page carries itself. */

test('tree: target() rings the row that takes what the page carries, opens a closed branch it rests on, and null takes the ring away', async () => {
  const { control, row, marked, root } = moving()
  const expanded: string[] = []
  root.addEventListener('expand', (event: any) => expanded.push(event.detail.value))
  assert.equal(control.target(row('drafts')), true)
  assert.deepEqual(marked(), ['into drafts'])
  assert.equal(control.target(row('archive')), true)
  assert.deepEqual(marked(), ['into archive'], 'one row has the ring')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'false')
  await new Promise((resolve) => setTimeout(resolve, 650))
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'a closed branch opens once the ring has rested on it')
  assert.deepEqual(expanded, ['archive'])
  assert.deepEqual(marked(), ['into archive'])
  assert.equal(control.target(null), false)
  assert.deepEqual(marked(), [])
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'what the rest opened stays open')

  row('archive').setAttribute('aria-expanded', 'false')
  control.target(row('archive'))
  control.target(row('notes'))
  await new Promise((resolve) => setTimeout(resolve, 650))
  assert.equal(row('archive').getAttribute('aria-expanded'), 'false', 'a ring that moved on opens nothing')
  assert.deepEqual(marked(), ['into notes'], 'a row that takes no rows of the tree may still take what the page carries')

  row('notes').setAttribute('aria-disabled', 'true')
  assert.equal(control.target(row('notes')), false, 'a disabled row takes nothing')
  assert.equal(control.target(root.ownerDocument.createElement('div')), false, 'and neither does what is not a row of the tree')
  assert.deepEqual(marked(), [])
})

test('tree: target() leaves the marks to a row the tree carries itself, and detaching takes the ring away', () => {
  const { control, row, marked, grab, press } = moving()
  grab('notes')
  press('ArrowUp')
  assert.deepEqual(marked(), ['before drafts'])
  assert.equal(control.target(row('archive')), false)
  assert.deepEqual(marked(), ['before drafts'])
  press('Escape')
  control.target(row('archive'))
  assert.deepEqual(marked(), ['into archive'])
  control()
  assert.deepEqual(marked(), [])
})

test('tree: a row the page draws in the branch it was sent into, at the place its own order gives it, is found there', async () => {
  const { root, grab, press, row, one, document, said, shape, marked } = moving()
  root.addEventListener('move', (event: any) => {
    event.preventDefault()
    // The page keeps each branch in the order of the alphabet: Notes goes before Receipts, whatever place was chosen.
    const { item } = event.detail
    const copy = item.parentElement.cloneNode(true)
    item.parentElement.remove()
    copy.querySelector('.tree-item').removeAttribute('tabindex')
    one('.tree-item[data-value="finance"] + .tree-sub').insertBefore(copy, row('receipts').parentElement)
  })
  grab('notes')
  press('ArrowUp')
  press('ArrowUp')
  press('ArrowRight')
  assert.deepEqual(marked(), ['end of finance'], 'the keys chose the end of Finance')
  press('Enter')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(shape().slice(0, 5), ['finance +', '  invoices', '  notes', '  receipts', '  taxes'])
  assert.equal(document.activeElement, row('notes'), 'the row has focus where the page put it')
  assert.equal(await said(), 'Moved Notes into Finance, 2 of 4.', 'and the status says the place it has')
})

/* A sorted tree: the page keeps the order, and a move chooses a branch. */

/** The library with a folder inside Archive: 2024 is a branch that holds nothing yet. */
const nested = library.replace(
  '<li role="none"><div class="tree-item" role="treeitem" data-value="2024" aria-level="2" aria-posinset="1" aria-setsize="1"><span class="tree-label">2024</span></div></li>',
  '<li role="none"><div class="tree-item tree-toggle" role="treeitem" data-value="2024" aria-level="2" aria-posinset="1" aria-setsize="1"><span class="tree-label">2024</span></div><ul class="tree-sub" role="group"></ul></li>',
)

test('tree: in a sorted tree Up and Down walk the branches a row may go into, and the branch is ringed, open or closed', async () => {
  const { grab, press, marked, said, shape, moves, told, row } = moving({ movable: true, sorted: true })
  assert.equal(grab('notes'), true)
  assert.match(await said(), /^Notes, picked up at the top level\. Up and Down choose the branch it goes into, /)
  press('ArrowDown')
  assert.deepEqual(marked(), ['into finance'], 'an open branch is ringed as a closed one is: no line among rows the page orders')
  assert.equal(await said(), 'Notes: into Finance.')
  press('ArrowDown')
  assert.deepEqual(marked(), ['into archive'])
  assert.equal(row('archive').getAttribute('aria-expanded'), 'false', 'the ring is seen on the row: the branch stays closed')
  press('ArrowDown')
  assert.deepEqual(marked(), ['into drafts'], 'an empty branch takes rows')
  press('ArrowDown')
  assert.deepEqual(marked(), ['into drafts'], 'a locked branch takes none, and a leaf is no branch')
  press('Home')
  assert.deepEqual(marked(), [], 'the top level comes first, and it is where Notes is')
  assert.equal(await said(), 'Notes: at the top level, 4 of 5.')
  press('End')
  assert.deepEqual(marked(), ['into drafts'])
  press('ArrowUp')
  press('ArrowUp')
  assert.deepEqual(marked(), ['into finance'])
  assert.deepEqual(shape(), start, 'nothing moves until the row is dropped')
  press('Enter')
  assert.deepEqual(moves.map(told), [['notes', 'finance', 3, null, 3]], 'the move goes to the end of the branch')
  assert.deepEqual(shape(), ['finance +', '  invoices', '  receipts', '  taxes', '  notes', 'archive -', '  2024', 'drafts', 'trash'])
})

test('tree: in a sorted tree the arrow that opens a branch goes into the first branch inside it, and the arrow that closes one goes out', async () => {
  const { grab, press, marked, said, row, shape } = moving({ movable: true, sorted: true }, nested)
  grab('invoices')
  press('ArrowLeft')
  assert.deepEqual(marked(), ['end of the tree'], 'out of Finance, to the top level')
  assert.equal(await said(), 'Invoices: to the top level.')
  press('ArrowLeft')
  assert.deepEqual(marked(), ['end of the tree'], 'the top level has nothing around it')
  press('ArrowRight')
  assert.deepEqual(marked(), [], 'into the first branch at the top level, which is where Invoices is')
  press('ArrowDown')
  assert.deepEqual(marked(), ['into archive'])
  press('ArrowRight')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'a closed branch opens to show the one inside it')
  assert.deepEqual(marked(), ['into 2024'])
  press('ArrowRight')
  assert.deepEqual(marked(), ['into 2024'], 'a branch with no branch inside goes no further')
  press('ArrowDown')
  assert.deepEqual(marked(), ['into drafts'], 'Down walks the branches on screen, the one just opened among them')
  press('ArrowUp')
  press('ArrowLeft')
  assert.deepEqual(marked(), ['into archive'])
  press('Escape')
  assert.equal(row('archive').getAttribute('aria-expanded'), 'false', 'what the keys opened closes again')
  assert.deepEqual(shape(), start)
})

test('tree: in a sorted tree the pointer chooses the branch under it, or the one that holds the row under it', async () => {
  const { drag, move, up, at, marked, row, moves, told } = moving({ movable: true, sorted: true })
  drag('invoices', ...at('notes', 0.5))
  assert.deepEqual(marked(), ['end of the tree'], 'a leaf at the top level is the top level')
  move(...at('finance', 0.1))
  assert.deepEqual(marked(), [], 'the branch Invoices is in, wherever on its row')
  move(...at('taxes', 0.9))
  assert.deepEqual(marked(), [], 'and over its rows')
  move(...at('trash', 0.5))
  assert.deepEqual(marked(), [], 'a locked branch is no place')
  move(...at('trash', 1.4))
  assert.deepEqual(marked(), ['end of the tree'], 'under the last row')
  move(...at('archive', 0.05))
  assert.deepEqual(marked(), ['into archive'], 'the whole row of a branch is the place inside it')
  await new Promise((resolve) => setTimeout(resolve, 650))
  assert.equal(row('archive').getAttribute('aria-expanded'), 'true', 'a pointer that rests on a closed branch opens it')
  move(...at('2024', 0.9))
  assert.deepEqual(marked(), ['into archive'], 'its rows are in it')
  move(...at('drafts', 0.9))
  assert.deepEqual(marked(), ['into drafts'])
  up(...at('drafts', 0.9))
  assert.deepEqual(moves.map(told), [['invoices', 'drafts', 0, 'finance', 0]])
})

test('tree: in a sorted tree a branch allow refuses is passed over, and the page draws the row in its own order', async () => {
  const { root, grab, press, marked, row, one, document, said } = moving({ movable: true, sorted: true, allow: (move) => move.parent?.getAttribute('data-value') !== 'archive' })
  root.addEventListener('move', (event: any) => {
    event.preventDefault()
    // The page keeps each branch in the order of the alphabet: Notes goes before Receipts.
    const copy = event.detail.item.parentElement.cloneNode(true)
    event.detail.item.parentElement.remove()
    copy.querySelector('.tree-item').removeAttribute('tabindex')
    one('.tree-item[data-value="finance"] + .tree-sub').insertBefore(copy, row('receipts').parentElement)
  })
  grab('notes')
  press('End')
  assert.deepEqual(marked(), ['into drafts'])
  press('ArrowUp')
  assert.deepEqual(marked(), ['into finance'], 'Archive is refused, and passed over')
  press('Enter')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(document.activeElement, row('notes'), 'the row has focus where the page put it')
  assert.equal(await said(), 'Moved Notes into Finance, 2 of 4.')
})

test('tree: a key held down acts once', () => {
  const { all, one, key } = dom('<ul class="tree" role="tree" aria-multiselectable="true"><li role="none"><div class="tree-item" role="treeitem">a</div></li><li role="none"><div class="tree-item" role="treeitem">b</div></li></ul>')
  tree(one('.tree'))
  const row = one('.tree-item')
  const selected = () => all('[aria-selected="true"]').length
  key(row, 'a', { ctrlKey: true })
  assert.equal(key(row, 'a', { ctrlKey: true, repeat: true }), true)
  assert.equal(selected(), 2, 'Ctrl+A held keeps every row')
  key(row, ' ')
  const once = selected()
  assert.equal(key(row, ' ', { repeat: true }), true)
  assert.equal(selected(), once)
})

test('tree: a value set from outside selects one row, never a branch that only folds', () => {
  const { all, one } = dom('<ul class="tree" role="tree"><li role="none"><div class="tree-item tree-toggle" role="treeitem" aria-expanded="true" data-value="src">src</div><ul class="tree-sub" role="group"><li role="none"><div class="tree-item" role="treeitem" data-value="src">index</div></li></ul></li></ul>')
  tree(one('.tree')).value = 'src'
  assert.deepEqual(all('[aria-selected="true"]').map(row => row.textContent), ['index'])
})

test('tree: a row the page takes away while it is renamed does not keep the others from being renamed', async () => {
  const page = dom(outline)
  const root = page.one('.tree')
  for (const row of page.all('.tree-item')) row.innerHTML = `<span class="tree-label">${row.textContent}</span>`
  const control = tree(root, { rename: true }) as any
  const rows = page.all('.tree-item')
  assert.equal(control.edit(rows[1]), true)
  rows[1].closest('li').remove()
  await new Promise(resolve => setTimeout(resolve))
  assert.equal(control.edit(rows[2]), true)
})

test('tree: a press on its handle picks a row up without a drag, and the next press puts it where it lands', async () => {
  const { row, at, pointer, click, move, carried, marked, shape, said, moves, told, document } = moving()
  const tap = (target: any, x: number, y: number) => {
    pointer(target, 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y })
    pointer(target, 'pointerup', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y })
    click(target, { detail: 1, clientX: x, clientY: y })
  }
  const grip = (value: string) => row(value).querySelector('.tree-handle')!
  tap(grip('receipts'), 230, at('receipts')[1])
  assert.deepEqual(carried(), ['receipts'])
  assert.equal(grip('receipts').getAttribute('aria-busy'), 'true')
  assert.equal(document.activeElement, row('receipts'))
  assert.match((await said())!, /^Receipts, picked up in Finance, 2 of 3\. Press the place/)
  // A pointer that hovers sees the place.
  move(...at('notes', 0.9), { buttons: 0 })
  assert.deepEqual(marked(), ['before trash'])
  tap(row('drafts'), ...at('drafts', 0.1))
  assert.deepEqual(carried(), [])
  assert.deepEqual(marked(), [])
  assert.deepEqual(shape(), ['finance +', '  invoices', '  taxes', 'archive -', '  2024', 'receipts', 'drafts', 'notes', 'trash'])
  assert.deepEqual(moves.map(told), [['receipts', null, 2, 'finance', 1]])
  assert.equal(grip('receipts').hasAttribute('aria-busy'), false)
})

test('tree: its handle again, Escape and a press outside put a row that was picked up back, and a drag still carries it', () => {
  const { row, at, down, move, up, pointer, click, key, carried, shape, document } = moving()
  document.body.insertAdjacentHTML('beforeend', '<p class="away">Away</p>')
  const tap = (target: any, x: number, y: number) => {
    pointer(target, 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y })
    pointer(target, 'pointerup', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y })
    click(target, { detail: 1, clientX: x, clientY: y })
  }
  const grip = row('receipts').querySelector('.tree-handle')!
  const y = at('receipts')[1]
  for (const leave of [() => tap(grip, 230, y), () => key(row('receipts'), 'Escape'), () => tap(document.querySelector('.away'), 20, 900)]) {
    tap(grip, 230, y)
    assert.deepEqual(carried(), ['receipts'])
    leave()
    assert.deepEqual(carried(), [])
  }
  assert.deepEqual(shape(), start)
  tap(grip, 230, y)
  down('receipts', {}, grip)
  move(...at('finance', 0.1))
  up()
  assert.equal(shape()[0], 'receipts')
  assert.deepEqual(carried(), [])
})
