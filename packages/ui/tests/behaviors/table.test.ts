import { test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { table } from '../../behaviors/table.js'

/**
 * The table's behavior passes one number on for each column that has a handle: its width in pixels, to
 * --table-column-width on the heading and to the handle's aria-valuenow. A drag is measured by how far the
 * pointer moved, so nothing here needs a layout; only a handle that says no width reads its heading's box.
 */
const heading = (name: string, width: number, attributes = '') => `<th class="table-heading" scope="col" style="--table-column-width: ${width}px">${name}
  <span class="table-resize" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Resize the ${name} column" aria-valuenow="${width}" aria-valuemin="96" aria-valuemax="480" ${attributes}></span>
</th>`

const markup = (attributes = '', root = '') => `<table class="table" ${root}>
  <thead>
    <tr class="table-row">${heading('Project', 224, attributes)}${heading('Owner', 160)}<th class="table-heading table-numeric" scope="col" style="--table-column-width: 120px">Requests</th></tr>
  </thead>
  <tbody>
    <tr class="table-row"><th class="table-cell" scope="row">Atlas</th><td class="table-cell">Ada Lovelace</td><td class="table-cell table-numeric">1,204</td></tr>
  </tbody>
</table>`

function setup(attributes = '', rootAttributes = '') {
  const page = dom(markup(attributes, rootAttributes))
  const root = page.one('.table')
  const [project, owner] = page.all('.table-resize')
  const captured: number[] = []
  for (const handle of [project, owner]) handle.setPointerCapture = (id: number) => { captured.push(id) }
  const heard: string[] = []
  root.addEventListener('input', (event: any) => heard.push(`input ${event.target.getAttribute('aria-label')}`))
  root.addEventListener('change', (event: any) => heard.push(`change ${event.target.getAttribute('aria-label')}`))
  const width = (handle: any) => handle.closest('.table-heading').style.getPropertyValue('--table-column-width')
  const now = (handle: any) => handle.getAttribute('aria-valuenow')
  return { ...page, root, project, owner, captured, heard, width, now }
}

test('table: ArrowRight widens the column by a step and ArrowLeft narrows it', () => {
  const { root, project, owner, key, heard, width, now, errors } = setup()
  table(root)
  assert.equal(key(project, 'ArrowRight'), true, 'a key the behavior handles is prevented')
  assert.equal(width(project), '240px')
  assert.equal(now(project), '240')
  assert.deepEqual(heard, ['input Resize the Project column', 'change Resize the Project column'])
  assert.equal(key(project, 'ArrowLeft'), true)
  assert.equal(key(project, 'ArrowLeft'), true)
  assert.equal(width(project), '208px')
  assert.equal(width(owner), '160px', 'the other columns keep their widths')
  assert.deepEqual(errors, [])
})

test('table: the step is an option, and the arrows across the handle are left alone', () => {
  const { root, project, key, width, heard } = setup()
  table(root, { step: 40 })
  key(project, 'ArrowRight')
  assert.equal(width(project), '264px')
  heard.length = 0
  assert.equal(key(project, 'ArrowUp'), false)
  assert.equal(key(project, 'ArrowDown'), false)
  assert.deepEqual(heard, [])
})

test('table: right to left the arrows trade places, since the edge is on the other side', () => {
  const { root, project, key, width } = setup('', 'style="direction: rtl"')
  table(root)
  key(project, 'ArrowLeft')
  assert.equal(width(project), '240px')
  key(project, 'ArrowRight')
  key(project, 'ArrowRight')
  assert.equal(width(project), '208px')
})

test('table: Home and End go to the least and the greatest width, and no further', () => {
  const { root, project, key, width, now, heard } = setup()
  table(root)
  key(project, 'Home')
  assert.equal(width(project), '96px')
  assert.equal(now(project), '96')
  heard.length = 0
  assert.equal(key(project, 'ArrowLeft'), true, 'the key is still the handle\'s')
  assert.equal(width(project), '96px')
  assert.deepEqual(heard, [], 'a key that moves nothing says nothing')
  key(project, 'End')
  assert.equal(width(project), '480px')
  key(project, 'ArrowRight')
  assert.equal(width(project), '480px')
})

test('table: Enter and a double click put the column back to the width its markup gave it', () => {
  const { root, project, key, width, heard, window } = setup()
  table(root)
  key(project, 'End')
  assert.equal(key(project, 'Enter'), true)
  assert.equal(width(project), '224px')
  key(project, 'ArrowRight')
  key(project, 'ArrowRight')
  heard.length = 0
  project.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }))
  assert.equal(width(project), '224px')
  assert.deepEqual(heard, ['input Resize the Project column', 'change Resize the Project column'])
  heard.length = 0
  project.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }))
  assert.deepEqual(heard, [], 'a column already at that width says nothing')
})

test('table: a modifier leaves the key to the browser, and so does a disabled handle', () => {
  const { root, project, owner, key, pointer, width } = setup('aria-disabled="true"')
  table(root)
  assert.equal(key(owner, 'ArrowRight', { metaKey: true }), false)
  assert.equal(key(owner, 'ArrowRight', { ctrlKey: true }), false)
  assert.equal(key(owner, 'ArrowRight', { altKey: true }), false)
  assert.equal(width(owner), '160px')
  assert.equal(key(project, 'ArrowRight'), false)
  pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
  pointer(project, 'pointermove', { pointerId: 1, clientX: 360 })
  assert.equal(width(project), '224px')
})

test('table: a drag moves the edge as far as the pointer moved, within the limits, and says change once at its end', () => {
  const { root, project, pointer, heard, width, now, captured } = setup()
  table(root)
  // The press lands a few pixels beside the line: the edge does not jump to it.
  pointer(project, 'pointerdown', { pointerId: 7, button: 0, clientX: 321 })
  assert.deepEqual(captured, [7])
  assert.equal(width(project), '224px')
  pointer(project, 'pointermove', { pointerId: 7, clientX: 361 })
  assert.equal(width(project), '264px')
  assert.equal(now(project), '264')
  pointer(project, 'pointermove', { pointerId: 7, clientX: 1200 })
  assert.equal(width(project), '480px')
  pointer(project, 'pointermove', { pointerId: 7, clientX: 0 })
  assert.equal(width(project), '96px')
  pointer(project, 'pointermove', { pointerId: 7, clientX: 301 })
  assert.equal(width(project), '204px')
  pointer(project, 'pointerup', { pointerId: 7 })
  assert.deepEqual(heard.filter(line => line.startsWith('change')), ['change Resize the Project column'])
  assert.equal(heard.filter(line => line.startsWith('input')).length, 4)
  // Released: a move that follows is nobody's.
  pointer(project, 'pointermove', { pointerId: 7, clientX: 400 })
  assert.equal(width(project), '204px')
})

test('table: right to left a drag toward the left widens the column', () => {
  const { root, project, pointer, width } = setup('', 'style="direction: rtl"')
  table(root)
  pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
  pointer(project, 'pointermove', { pointerId: 1, clientX: 260 })
  assert.equal(width(project), '264px')
  pointer(project, 'pointerup', { pointerId: 1 })
})

test('table: a press that never moves says nothing, and neither a second pointer nor another button takes the handle', () => {
  const { root, project, owner, pointer, heard, width } = setup()
  table(root)
  pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
  pointer(project, 'pointerup', { pointerId: 1 })
  assert.deepEqual(heard, [])
  pointer(project, 'pointerdown', { pointerId: 1, button: 2, clientX: 300 })
  pointer(project, 'pointermove', { pointerId: 1, clientX: 340 })
  assert.equal(width(project), '224px', 'the secondary button drags nothing')
  pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
  pointer(owner, 'pointerdown', { pointerId: 2, button: 0, clientX: 500 })
  pointer(owner, 'pointermove', { pointerId: 2, clientX: 540 })
  assert.equal(width(owner), '160px', 'a second finger takes nothing while the first holds a handle')
  pointer(project, 'pointermove', { pointerId: 1, clientX: 316 })
  assert.equal(width(project), '240px')
  pointer(project, 'pointerup', { pointerId: 1 })
})

test('table: a gesture the browser takes away ends the hold, and so does losing the capture', () => {
  for (const end of ['pointercancel', 'lostpointercapture']) {
    const { root, project, pointer, heard, width } = setup()
    table(root)
    pointer(project, 'pointerdown', { pointerId: 3, button: 0, clientX: 300 })
    pointer(project, 'pointermove', { pointerId: 3, clientX: 320 })
    pointer(project, end, { pointerId: 3 })
    assert.equal(heard.at(-1), 'change Resize the Project column', end)
    pointer(project, 'pointermove', { pointerId: 3, clientX: 400 })
    assert.equal(width(project), '244px', end)
  }
})

test('table: a mouse that comes back with no button down let the handle go elsewhere', () => {
  const { root, project, pointer, heard, width } = setup()
  table(root)
  pointer(project, 'pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 300 })
  pointer(project, 'pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 320 })
  pointer(project, 'pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 400 })
  assert.equal(width(project), '244px')
  assert.equal(heard.at(-1), 'change Resize the Project column')
})

test('table: a head a renderer replaces is read at the next event, and a handle it took away holds nothing', () => {
  const { root, project, pointer, key, document } = setup()
  table(root)
  pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
  // The renderer draws the head again while the pointer is down: the old handle is gone with its capture.
  const row = root.querySelector('thead .table-row')
  row.innerHTML = `${heading('Project', 224)}${heading('Owner', 160)}`
  const [next] = [...document.querySelectorAll('.table-resize')] as any[]
  next.setPointerCapture = () => {}
  pointer(next, 'pointerdown', { pointerId: 2, button: 0, clientX: 300 })
  pointer(next, 'pointermove', { pointerId: 2, clientX: 332 })
  assert.equal(next.closest('.table-heading').style.getPropertyValue('--table-column-width'), '256px')
  pointer(next, 'pointerup', { pointerId: 2 })
  assert.equal(key(next, 'ArrowRight'), true)
  assert.equal(next.getAttribute('aria-valuenow'), '272')
})

test('table: a handle that says no width yet starts from the width its column is laid out at', () => {
  const page = dom(`<table class="table"><thead><tr class="table-row">
    <th class="table-heading" scope="col">Project<span class="table-resize" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Resize the Project column" aria-valuemin="96" aria-valuemax="480"></span></th>
  </tr></thead></table>`)
  const root = page.one('.table')
  const handle = page.one('.table-resize')
  const column = page.one('.table-heading')
  column.getBoundingClientRect = () => ({ left: 0, top: 0, right: 187.4, bottom: 38, width: 187.4, height: 38, x: 0, y: 0 })
  const columns = table(root)
  assert.deepEqual(columns.value, [187])
  page.key(handle, 'ArrowRight')
  assert.equal(column.style.getPropertyValue('--table-column-width'), '203px')
  assert.equal(handle.getAttribute('aria-valuenow'), '203')
  page.key(handle, 'Enter')
  assert.equal(column.style.getPropertyValue('--table-column-width'), '187px')
})

test('table: the handles of a table inside a cell are that table\'s own', () => {
  const page = dom(`<table class="table" id="outer"><tbody><tr class="table-row"><td class="table-cell">
    <table class="table" id="inner"><thead><tr class="table-row">${heading('Region', 160)}</tr></thead></table>
  </td></tr></tbody></table>`)
  const outer = table(page.one('#outer'))
  const inner = table(page.one('#inner'))
  assert.deepEqual(outer.value, [])
  assert.deepEqual(inner.value, [160])
  page.key(page.one('.table-resize'), 'ArrowRight')
  assert.deepEqual(inner.value, [176], 'one behavior answered, not two')
})

test('table: attaching again replaces the first attachment, and detaching leaves the keys alone', () => {
  const { root, project, key, width, heard } = setup()
  table(root)
  const detach = table(root)
  key(project, 'ArrowRight')
  assert.equal(width(project), '240px', 'one step, not two')
  assert.deepEqual(heard, ['input Resize the Project column', 'change Resize the Project column'])
  detach()
  assert.equal(key(project, 'ArrowRight'), false)
  assert.equal(width(project), '240px')
})

/** The same table with the limits where the stylesheet has them: on the headings, in rem. */
const limited = `<table class="table">
  <thead>
    <tr class="table-row">
      <th class="table-heading" scope="col" style="--table-column-width: 224px; --table-column-min: 6rem; --table-column-max: 30rem">Project
        <span class="table-resize" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Resize the Project column" aria-valuenow="224" aria-valuemin="96" aria-valuemax="480"></span>
      </th>
      <th class="table-heading" scope="col" style="--table-column-width: 160px; --table-column-min: 6rem; --table-column-max: 30rem">Owner
        <span class="table-resize" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Resize the Owner column" aria-valuenow="160" aria-valuemin="96" aria-valuemax="480"></span>
      </th>
    </tr>
  </thead>
</table>`

test('table: the limits are the stylesheet\'s, in pixels at the text size the page is read at', () => {
  const page = dom(limited)
  const root = page.one('.table')
  const [project, owner] = page.all('.table-resize')
  const heard: string[] = []
  root.addEventListener('input', () => heard.push('input'))
  root.addEventListener('change', () => heard.push('change'))
  const limits = (handle: any) => `${handle.getAttribute('aria-valuemin')} ${handle.getAttribute('aria-valuenow')} ${handle.getAttribute('aria-valuemax')}`
  const width = (handle: any) => handle.closest('.table-heading').style.getPropertyValue('--table-column-width')

  const columns = table(root)
  assert.equal(limits(project), '96 224 480', '6rem and 30rem of a 16px root')
  assert.deepEqual(columns.value, [224, 160])

  // Twice the text: the stylesheet lays no column out under 192px now, whatever its heading asks.
  page.document.documentElement.style.fontSize = '32px'
  assert.deepEqual(columns.value, [224, 192], 'the value is what is drawn')
  owner.dispatchEvent(new page.window.FocusEvent('focusin', { bubbles: true }))
  assert.equal(limits(owner), '192 192 960', 'the handle that takes focus says what is drawn')
  assert.equal(width(owner), '160px', 'what was asked is kept for when the text is small again')
  assert.deepEqual(heard, [], 'the reader changed nothing')

  assert.equal(page.key(owner, 'ArrowLeft'), true)
  assert.equal(width(owner), '160px', 'a column at its least goes no narrower')
  assert.deepEqual(heard, [])
  page.key(owner, 'ArrowRight')
  assert.equal(width(owner), '208px', 'a step from where it is drawn, not from what was asked')
  assert.equal(limits(owner), '192 208 960')
  page.key(project, 'End')
  assert.equal(limits(project), '192 960 960')
  page.key(project, 'Home')
  assert.equal(width(project), '192px')
  page.key(project, 'Enter')
  assert.equal(width(project), '224px', 'back to the width the markup gave it')

  // The text is small again: the limits follow it at the next event.
  page.document.documentElement.style.fontSize = '16px'
  page.pointer(owner, 'pointerdown', { pointerId: 1, button: 0, clientX: 400 })
  assert.equal(limits(owner), '96 208 480')
  page.pointer(owner, 'pointermove', { pointerId: 1, clientX: 100 })
  assert.equal(width(owner), '96px')
  page.pointer(owner, 'pointerup', { pointerId: 1, clientX: 100 })
  assert.deepEqual(page.errors, [])
})

test('table: limits the script cannot read leave the handle\'s own, and the least wins where the two cross', () => {
  const page = dom(limited.replaceAll('--table-column-min: 6rem; --table-column-max: 30rem', '--table-column-min: 20cqi; --table-column-max: 60cqi'))
  const root = page.one('.table')
  const [project] = page.all('.table-resize')
  table(root)
  assert.equal(project.getAttribute('aria-valuemin'), '96')
  assert.equal(project.getAttribute('aria-valuemax'), '480')
  page.key(project, 'End')
  assert.equal(project.getAttribute('aria-valuenow'), '480', 'the attributes are the limits then')

  const crossed = dom(limited.replaceAll('--table-column-max: 30rem', '--table-column-max: 80px'))
  const [handle] = crossed.all('.table-resize')
  const columns = table(crossed.one('.table'))
  assert.equal(handle.getAttribute('aria-valuemin'), '96')
  assert.equal(handle.getAttribute('aria-valuemax'), '96', 'as clamp() has it')
  assert.deepEqual(columns.value, [96, 96])
  assert.deepEqual(crossed.errors, [])
})

test('table: a table that changes size says its limits again, and stops when it is detached', () => {
  let resized: () => void = () => {}
  const watched: unknown[] = []
  let disconnected = 0
  ;(globalThis as any).ResizeObserver = class {
    constructor(callback: typeof resized) { resized = callback }
    observe(target: unknown) { watched.push(target) }
    disconnect() { disconnected++ }
  }
  try {
    const page = dom(limited)
    const root = page.one('.table')
    const [project, owner] = page.all('.table-resize')
    const heard: string[] = []
    root.addEventListener('input', () => heard.push('input'))
    const detach = table(root)
    assert.deepEqual(watched, [root])
    page.document.documentElement.style.fontSize = '32px'
    resized()
    assert.equal(project.getAttribute('aria-valuemin'), '192', 'no handle was touched')
    assert.equal(owner.getAttribute('aria-valuenow'), '192')
    assert.equal(owner.getAttribute('aria-valuemax'), '960')
    // Enter asks for the markup's width again, which the larger text still holds wider.
    page.key(owner, 'ArrowRight')
    page.key(owner, 'Enter')
    assert.equal(owner.closest('.table-heading').style.getPropertyValue('--table-column-width'), '160px')
    assert.equal(owner.getAttribute('aria-valuenow'), '192')
    assert.deepEqual(heard, ['input', 'input'])
    // While a pointer holds a handle the drag is not interrupted to say them.
    page.pointer(project, 'pointerdown', { pointerId: 1, button: 0, clientX: 300 })
    page.document.documentElement.style.fontSize = '16px'
    resized()
    assert.equal(owner.getAttribute('aria-valuemin'), '192')
    page.pointer(project, 'pointerup', { pointerId: 1, clientX: 300 })
    resized()
    assert.equal(owner.getAttribute('aria-valuemin'), '96')
    assert.equal(owner.getAttribute('aria-valuenow'), '160')
    detach()
    assert.equal(disconnected, 1)
    assert.deepEqual(page.errors, [])
  } finally {
    delete (globalThis as any).ResizeObserver
  }
})

test('table: a press picks a column edge up without a drag, and the next press on the table brings it there', () => {
  const { root, project, press, key, heard, width, errors, one } = setup()
  project.getBoundingClientRect = () => ({ left: 215, top: 0, width: 9, height: 36 })
  const cell = one('tbody .table-cell:last-child')
  table(root)
  press(project, 220, 10)
  assert.equal(project.getAttribute('aria-busy'), 'true')
  press(cell, 270, 50)
  assert.equal(width(project), '274px', '50 pixels wider')
  assert.equal(project.hasAttribute('aria-busy'), false)
  assert.deepEqual(heard, ['input Resize the Project column', 'change Resize the Project column'])
  assert.equal(key(project, 'Enter'), true)
  assert.equal(width(project), '224px', 'and back to the width of the markup')
  assert.deepEqual(errors, [])
})
