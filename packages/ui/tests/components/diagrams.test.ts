import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit, type Browser, type Page } from 'playwright'

/**
 * What only a browser can say of the components whose meaning is drawn: that the lines of a flow, an org chart and a
 * bracket meet at every width, lead from what is there and to what is there, and turn to ink as far as they should;
 * that a sidenote is never lost, never over another one and never apart from its word; and that a clock has its
 * quarters at every size and tells day from night in every theme.
 *
 * Every line here is a pseudo-element, so it is read from the pixels or from its computed style. Run it after a build:
 * `node --import tsx --test tests/components/diagrams.test.ts`, with MASTER_UI_BROWSER as in tests/frameworks/browser.test.ts.
 * MASTER_UI_BROWSER_CHANNEL=chrome takes the Chrome that is installed in place of Playwright's own Chromium.
 */
const engine = process.env.MASTER_UI_BROWSER ?? 'chromium'
const browsers = { chromium, firefox, webkit }
if (!(engine in browsers)) throw new Error(`Unknown MASTER_UI_BROWSER: ${engine}`)

let browser: Browser
let css: string

before(async () => {
  css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  browser = await browsers[engine as keyof typeof browsers].launch({ channel: process.env.MASTER_UI_BROWSER_CHANNEL })
})

after(async () => { await browser?.close() })

interface Options { width?: number, height?: number, scale?: number, dark?: boolean, rtl?: boolean, forced?: boolean }

async function show(html: string, { width = 800, height = 700, scale = 1, dark = false, rtl = false, forced = false }: Options = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: dark ? 'dark' : 'light', forcedColors: forced ? 'active' : 'none', reducedMotion: 'reduce' })
  await page.setContent(`<!doctype html><html dir="${rtl ? 'rtl' : 'ltr'}" style="color-scheme:${dark ? 'dark' : 'light'}"><head><style>${css}</style></head><body style="margin:0"><main id="room" style="width:${width}px">${html}</main></body></html>`)
  // tsx names the functions inside a callback with a helper the page does not have.
  await page.evaluate('globalThis.__name = value => value')
  return page
}

/** How dark each point is against white, from 0 to 255, read from what is painted. */
async function luminance(page: Page, points: [number, number][]) {
  const shot = (await page.screenshot({ animations: 'disabled' })).toString('base64')
  return page.evaluate(async ({ shot, points }) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, 0, 0)
    const scale = image.width / innerWidth
    return points.map(([x, y]) => {
      const [red, green, blue] = context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data
      return Math.round(red * .2126 + green * .7152 + blue * .0722)
    })
  }, { shot, points })
}

const pseudo = (page: Page, selector: string, side: '::before' | '::after', property: string) =>
  page.evaluate(({ selector, side, property }) => [...document.querySelectorAll(selector)].map(element => getComputedStyle(element, side).getPropertyValue(property)), { selector, side, property })
const style = (page: Page, selector: string, property: string) =>
  page.evaluate(({ selector, property }) => [...document.querySelectorAll(selector)].map(element => getComputedStyle(element).getPropertyValue(property)), { selector, property })

/** Lets what was pressed come to rest. A branch that opens is still laid out as closed in the first frame of its fade. */
const rest = (page: Page) => page.evaluate(async () => {
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})))
})

/* Flow */

type State = '' | 'complete' | 'failed' | 'current'
const step = (name: string, state: State = '') => `<li class="flow-step${state === 'complete' || state === 'failed' ? ` flow-step-${state}` : ''}" id="${name}"${state === 'current' ? ' aria-current="step"' : ''}>${name}</li>`
const branch = (label: string, ...steps: string[]) => `<div class="flow-branch">${label && `<p class="flow-label">${label}</p>`}<ol class="flow">${steps.join('')}</ol></div>`
const split = (id: string, ...branches: string[]) => `<li class="flow-split" id="${id}">${branches.join('')}</li>`
const flow = (...steps: string[]) => `<ol class="flow">${steps.join('')}</ol>`

const nested = flow(
  step('filed', 'complete'),
  split('outer',
    branch('Under $500', step('auto')),
    branch('Over $500', step('lead', 'complete'), split('inner', branch('EU', step('milan')), branch('US', step('boston', 'complete'))))),
  step('paid', 'current'))

/** Every point along a vertical line, one to a pixel. */
const down = (x: number, from: number, to: number) => Array.from({ length: Math.floor(to - from) }, (_, index) => [x, from + index] as [number, number])
const across = (y: number, from: number, to: number) => Array.from({ length: Math.floor(to - from) }, (_, index) => [from + index, y] as [number, number])

test('a flow in a column runs its line past every split, into the last branch where nothing follows', async () => {
  for (const options of [{}, { rtl: true }, { dark: true }, { forced: true }] as Options[]) {
    const page = await show(nested, { width: 330, height: 640, ...options })
    const at = await page.evaluate(() => {
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect()
      const rtl = document.documentElement.dir === 'rtl'
      const line = (id: string) => rtl ? box(id).right - 20 : box(id).left + 20
      return { x: line('filed'), top: box('filed').bottom + 2, foot: box('paid').top - 8, innerX: line('lead'), innerTop: box('lead').bottom + 2, innerFoot: box('boston').top - 28, clear: box('paid').top - 60 }
    })
    const [outer, inner, [after], [ground]] = [
      await luminance(page, down(at.x, at.top, at.foot)),
      await luminance(page, down(at.innerX, at.innerTop, at.innerFoot)),
      await luminance(page, [[at.innerX, at.clear + 30]]),
      await luminance(page, [[at.x + 6, at.top + 4]]),
    ]
    // In forced colors the ink is the system's highlight, which on a Mac is a pale blue.
    const drawn = (value: number) => Math.abs(value - ground) > (options.forced ? 30 : 60)
    assert.ok(outer.every(drawn), `the line past the split has a gap (${JSON.stringify(options)})`)
    assert.ok(inner.every(drawn), `the line of the split inside a branch has a gap (${JSON.stringify(options)})`)
    assert.ok(!drawn(after), `the line of a split that nothing follows runs on (${JSON.stringify(options)})`)
    await page.close()
  }
})

test('a split inside the first or the last split of a flow keeps its own line in a column', async () => {
  const inner = split('inner', branch('EU', step('eu')), branch('US', step('us')))
  const cases = {
    last: flow(step('filed'), split('outer', branch('Under', step('auto')), branch('Over', step('lead'), inner, step('after')))),
    first: flow(split('outer', branch('A', step('lead'), inner, step('after')), branch('B', step('b'))), step('end')),
  }
  for (const [name, html] of Object.entries(cases)) for (const rtl of [false, true]) {
    const page = await show(html, { width: 380, rtl })
    const at = await page.evaluate(() => {
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect()
      return { x: document.documentElement.dir === 'rtl' ? box('lead').right - 20 : box('lead').left + 20, from: box('lead').bottom + 2, to: box('after').top - 8 }
    })
    const [ground] = await luminance(page, [[at.x + 6, at.from + 4]])
    const line = await luminance(page, down(at.x, at.from, at.to))
    assert.ok(line.every(value => ground - value > 60), `the outer split comes ${name}, and the line of the one inside it has a gap`)
    await page.close()
  }
})

test('the line of a flow is in ink where the run went, and nowhere in a branch it passed by', async () => {
  const page = await show(flow(
    step('filed', 'complete'),
    split('outer', branch('Under', step('auto', 'complete')), branch('Over', step('lead'), split('inner', branch('EU', step('eu')), branch('US', step('us'))), step('after'))),
    step('paid', 'complete')), { width: 380 })
  const at = await page.evaluate(() => {
    const box = (id: string) => document.getElementById(id)!.getBoundingClientRect()
    return { run: box('filed').left + 20, passed: box('lead').left + 20, from: box('lead').bottom + 4, to: box('after').top - 8, top: box('filed').bottom + 4, foot: box('auto').top }
  })
  const run = await luminance(page, down(at.run, at.top, at.foot))
  const passed = await luminance(page, down(at.passed, at.from, at.to))
  assert.ok(Math.max(...run) < 90, 'the way the run took is not in ink')
  assert.ok(Math.min(...passed) > 110, 'a branch that will not run has its line in ink')
  await page.close()
})

test('the rail of a flow has no gap at any width', async () => {
  const three = flow(step('first', 'complete'), split('split', branch('A', step('a', 'complete')), branch('B', step('b')), branch('C', step('c'))), step('last', 'current'))
  for (const scale of [1, 1.5, 2]) {
    const page = await show(three, { width: 640, scale })
    for (let width = 560; width < 640; width += 7) {
      await page.evaluate(width => { document.getElementById('room')!.style.width = `${width}px` }, width)
      const at = await page.evaluate(() => {
        const box = (id: string) => document.getElementById(id)!.getBoundingClientRect()
        const middle = (id: string) => box(id).left + box(id).width / 2
        return { from: middle('a') + 8, to: middle('c') - 8, top: box('split').top - 14, foot: box('split').bottom - 1 }
      })
      for (const y of [at.top, at.foot]) {
        // Between two pixels of the screen WebKit takes the one and Chromium the other: one row is whole, whichever it is.
        const rows = [-1, 0, 1].map(row => across(y + .25 + row / scale, at.from, at.to))
        const [ground, ...values] = await luminance(page, [[at.from, y - 6], ...rows.flat()])
        const { length } = rows[0]
        assert.ok(rows.some((_, row) => values.slice(row * length, (row + 1) * length).every(value => ground - value > 20)), `a gap in the rail at ${width}px, ${scale}x`)
      }
    }
    await page.close()
  }
})

test('the middle one of three branches keeps its line straight from the step above to the arrow below', async () => {
  const three = flow(step('first', 'complete'), split('split', branch('A', step('a')), branch('B', step('b')), branch('C', step('c'))), step('last'))
  for (const rtl of [false, true]) {
    const page = await show(three, { width: 900, height: 360, rtl })
    // Whole widths, and widths a hair short of one, as a share of a grid may be: the two round differently.
    for (const width of Array.from({ length: 28 }, (_, index) => 545 + index * 13).flatMap(whole => [whole, whole - .04])) {
      await page.evaluate(width => { document.getElementById('room')!.style.width = `${width}px` }, width)
      const at = await page.evaluate(() => {
        const box = (id: string) => document.getElementById(id)!.getBoundingClientRect()
        return { middle: Math.round(box('split').left + box('split').width / 2), rows: [box('first').bottom + 3, box('split').top - 5, box('split').bottom - 6, box('last').top - 9] }
      })
      const drawn = await luminance(page, at.rows.flatMap(y => across(y, at.middle - 5, at.middle + 5)))
      const columns = at.rows.map((_, index) => {
        const [ground, ...row] = drawn.slice(index * 10, index * 10 + 10)
        return row.findIndex(value => ground - value > 20)
      })
      assert.ok(columns.every(column => column >= 0 && column === columns[0]), `the line jogs at ${width}px${rtl ? ' from right to left' : ''}: ${columns}`)
    }
    await page.close()
  }
})

test('a split inside the last branch of a flow is joined to the step after the outer one', async () => {
  const page = await show(nested, { width: 800 })
  const joined = await pseudo(page, '#inner .flow-branch', '::after', 'content')
  assert.deepEqual(joined, ['""', '""'])
  const ends = await show(flow(step('a'), split('outer', branch('', step('b')), branch('', step('c')))), { width: 800 })
  assert.deepEqual(await pseudo(ends, '#outer .flow-branch', '::after', 'content'), ['none', 'none'])
  await page.close()
  await ends.close()
})

test('a flow whose split stands inside another waits for more room, and four branches keep the column', async () => {
  const sides = (page: Page) => style(page, '.flow-split', 'flex-direction')
  const page = await show(nested, { width: 700 })
  assert.deepEqual(await sides(page), ['column', 'column'])
  await page.evaluate(() => { document.getElementById('room')!.style.width = '780px' })
  assert.deepEqual(await sides(page), ['row', 'row'])
  const one = await show(flow(step('a'), split('s', branch('', step('b')), branch('', step('c')))), { width: 560 })
  assert.deepEqual(await sides(one), ['row'])
  const four = await show(flow(step('a'), split('s', ...['b', 'c', 'd', 'e'].map(name => branch('', step(name))))), { width: 1200 })
  assert.deepEqual(await sides(four), ['column'])
  await Promise.all([page.close(), one.close(), four.close()])
})

test('only a branch with a label of its own is passed over', async () => {
  const parallel = await show(flow(
    step('sent', 'complete'),
    split('all',
      branch('', step('legal', 'complete')),
      branch('', step('budget'), split('amount', branch('Up to $5k', step('small')), branch('Over $5k', step('large'))))),
    step('sign')))
  assert.deepEqual(await style(parallel, '#budget, #small, #large', 'outline-style'), ['none', 'none', 'none'], 'a branch that runs beside its neighbors is drawn as one that will not')
  const taken = await show(nested)
  assert.deepEqual(await style(taken, '#auto, #milan', 'outline-style'), ['dashed', 'dashed'])
  assert.deepEqual(await style(taken, '#lead, #boston', 'outline-style'), ['none', 'none'])
  await parallel.close()
  await taken.close()
})

test('the step under way and the one that failed lead a flow in strong ink', async () => {
  const page = await show(flow(step('done', 'complete'), step('failed', 'failed'), step('current', 'current'), step('waiting')) + '<i id="strong" style="color:var(--color-text-strong)"></i>')
  const [done, failed, current, waiting] = await style(page, '.flow-step', 'color')
  const [strong] = await style(page, '#strong', 'color')
  assert.equal(failed, strong)
  assert.equal(current, strong)
  assert.equal(new Set([done, current, waiting]).size, 3, 'three states share an ink')
  const [halo] = await pseudo(page, '#current', '::after', 'box-shadow')
  assert.notEqual(halo, 'none')
  const middles = await page.evaluate(() => ['done', 'failed', 'current'].map(id => { const mark = getComputedStyle(document.getElementById(id)!, '::after'); return parseFloat(mark.top) + parseFloat(mark.marginTop) + parseFloat(mark.height) / 2 }))
  assert.ok(Math.max(...middles) - Math.min(...middles) < .1, `the marks stand at ${middles}`)
  await page.close()
})

/* Hidden */

test('every part of the three diagrams can be hidden, and the lines end at what is left', async () => {
  const node = (name: string, hidden = false) => `<li class="org-chart-item"${hidden ? ' hidden' : ''}><div class="org-chart-node">${name}</div></li>`
  const html = `
    <ol class="flow"><li class="flow-step" hidden>Hidden</li><li class="flow-step" id="shown">Shown<span class="flow-description" hidden>Hidden</span></li>
      <li class="flow-split" id="ends"><div class="flow-branch" hidden><p class="flow-label">Hidden</p></div><div class="flow-branch"><p class="flow-label" hidden>Hidden</p><ol class="flow"><li class="flow-step">One</li></ol></div></li><li class="flow-step" hidden>Hidden</li><li class="flow-split" hidden></li></ol>
    <ul class="org-chart">${node('Hidden', true)}<li class="org-chart-item"><div class="org-chart-node">Top</div><details class="org-chart-branch" open><summary class="org-chart-toggle" hidden>2</summary><ul class="org-chart-reports" id="reports">${node('Hidden', true)}${node('A')}${node('B')}${node('Hidden', true)}</ul></details><details class="org-chart-branch" hidden></details><ul class="org-chart-reports" hidden></ul></li></ul>
    <ol class="bracket"><li class="bracket-round"><ol class="bracket-matches" hidden></ol></li><li class="bracket-round" id="last"><ol class="bracket-matches"><li class="bracket-slot" hidden></li><li class="bracket-slot"><div class="bracket-match"><span class="bracket-side">A</span><span class="bracket-side" hidden>B</span></div></li></ol></li><li class="bracket-round" hidden></li></ol>
    <span class="clock" hidden></span><span class="sidenote" hidden></span>`
  for (const width of [330, 800]) {
    const page = await show(html, { width })
    const shown = await page.evaluate(() => [...document.querySelectorAll('[hidden]')].filter(element => getComputedStyle(element).display !== 'none').map(element => element.className))
    assert.deepEqual(shown, [], `drawn at ${width}px though hidden`)
    assert.deepEqual(await pseudo(page, '#shown', '::before', 'content'), ['none'], 'an arrow leads to the first step that shows')
    assert.deepEqual(await pseudo(page, '#last .bracket-slot:not([hidden])', '::before', 'content'), ['none'], 'a line leaves the last round that shows')
    await page.close()
  }
  const wide = await show(html, { width: 800 })
  assert.deepEqual(await pseudo(wide, '#reports > :not([hidden])', '::before', 'content'), ['none', '""'], 'the rail starts before the first person who shows')
  assert.deepEqual(await pseudo(wide, '#reports > :not([hidden])', '::after', 'content'), ['""', 'none'], 'the rail runs on after the last person who shows')
  await wide.close()
})

/* Bracket */

const side = (name: string, score?: number, classes = '') => `<span class="bracket-side ${classes}">${name}${score === undefined ? '' : ` <span class="bracket-score">${score}</span>`}</span>`
const match = (...sides: string[]) => `<li class="bracket-slot"><div class="bracket-match">${sides.join('')}</div></li>`
const round = (...slots: string[]) => `<li class="bracket-round"><span>Round</span><ol class="bracket-matches">${slots.join('')}</ol></li>`
const bye = '<li class="bracket-slot"> <span class="sr-only">C goes straight on</span>\n</li>'

test('a bracket draws its lines from the matches that are played, and none from a pair of byes', async () => {
  const page = await show(`<ol class="bracket">${round(match(side('A', 3, 'bracket-side-winner bracket-side-self'), side('B', 1)), bye, bye, bye)}${round(match(side('A', undefined, 'bracket-side-self'), side('C')), match(side('D'), side('E')))}${round(match(side('?'), side('?')))}</ol>`)
  const lines = [...await pseudo(page, '.bracket-round:first-child .bracket-slot', '::before', 'content'), ...await pseudo(page, '.bracket-round:first-child .bracket-slot', '::after', 'content')]
  assert.deepEqual(lines, ['""', 'none', 'none', 'none', '""', 'none', 'none', 'none'])
  const gaps = await page.evaluate(() => [...document.querySelectorAll('.bracket-round:nth-child(2) .bracket-match')].map(element => { const box = element.getBoundingClientRect(); return { x: box.left - 9, y: box.top + box.height / 2 } }))
  const near = async ({ x, y }: { x: number, y: number }) => Math.min(...await luminance(page, [[x, y - 1], [x, y], [x, y + 1]]))
  assert.ok(await near(gaps[0]) < 90, 'the way of the side that won is not in ink up to its next match')
  assert.ok(await near(gaps[1]) > 240, 'a line leads into a match from two byes')
  await page.close()
})

test('a long name keeps the score inside its match', async () => {
  const page = await show(`<ol class="bracket scroll-area scroll-area-inline">${round(match(side('Rechtsschutzversicherungsgesellschaften', 3, 'bracket-side-winner'), side('someone.with.a.long.address@example.com', 1)))}${round(match(side('A')))}</ol>`, { width: 342 })
  const room = await page.evaluate(() => [...document.querySelectorAll('.bracket-score')].map(score => score.closest('.bracket-match')!.getBoundingClientRect().right - score.getBoundingClientRect().right))
  assert.ok(room.every(value => value > 8), `the scores end ${room}px before the edge`)
  await page.close()
})

/* Org chart */

const person = (name: string, ...reports: string[]) => `<li class="org-chart-item"><a class="org-chart-node" href="#${name}">${name}</a>${reports.length ? `<details class="org-chart-branch" open><summary class="org-chart-toggle">${reports.length}</summary><ul class="org-chart-reports">${reports.join('')}</ul></details>` : ''}</li>`

test('an org chart wider than its room opens on the person at the top and leaves the page where it is', { skip: engine !== 'chromium' && 'scroll-initial-target is in Chromium only' }, async () => {
  const teams = Array.from({ length: 7 }, (_, index) => person(`team-${index}`, person(`one-${index}`), person(`two-${index}`)))
  const page = await show(`<div style="height:1200px"></div><div class="scroll-area scroll-area-inline"><ul class="org-chart">${person('top', ...teams)}</ul></div><div style="height:1200px"></div>`, { width: 654 })
  const at = await page.evaluate(() => { const area = document.querySelector('.scroll-area')!.getBoundingClientRect(), face = document.querySelector('.org-chart-node')!.getBoundingClientRect(); return { off: Math.abs((area.left + area.right) / 2 - (face.left + face.right) / 2), scrolled: scrollY } })
  assert.ok(at.off < 2, `the top person stands ${at.off}px from the middle`)
  assert.equal(at.scrolled, 0)
  await page.close()
})

test('a count of an org chart stands on the line of its reports, is 24px tall and stays put when pressed', async () => {
  for (const rtl of [false, true]) {
    const page = await show(`<ul class="org-chart">${person('top', person('a', person('a1'), person('a2')), person('b', person('b1')))}</ul>`, { rtl })
    const counts = page.locator('.org-chart-toggle')
    for (const index of [0, 1, 2]) {
      const before = (await counts.nth(index).boundingBox())!
      assert.ok(before.height >= 24)
      await counts.nth(index).click()
      await rest(page)
      const folded = (await counts.nth(index).boundingBox())!
      assert.deepEqual([folded.x, folded.y], [before.x, before.y], 'the count moved from under the pointer')
      await counts.nth(index).click()
      await rest(page)
    }
    const off = await page.evaluate(() => [...document.querySelectorAll('.org-chart-reports .org-chart-toggle')].map(count => {
      const box = count.getBoundingClientRect(), list = count.parentElement!.querySelector('.org-chart-reports')!.getBoundingClientRect()
      return Math.abs(box.left + box.width / 2 - (document.documentElement.dir === 'rtl' ? list.right - .5 : list.left + .5))
    }))
    assert.ok(off.every(value => value < 1), `the counts stand ${off}px off their line`)
    await page.close()
  }
})

test('an org chart sets no name letter by letter, however deep the outline or large the text', async () => {
  const deep = ['5', '4', '3', '2', '1'].reduce((reports, level) => person(`Katherine ${level}`, reports), person('Katherine 6'))
  const page = await show(`<div class="scroll-area scroll-area-inline"><ul class="org-chart">${deep}</ul></div>`, { width: 280 })
  const heights = () => page.evaluate(() => [...document.querySelectorAll('.org-chart-node')].map(node => node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)))
  assert.ok((await heights()).every(lines => lines < 3.5), 'a name is broken into letters')
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  assert.ok((await heights()).every(lines => lines < 3.5), 'a name is broken into letters at 200%')
  const covered = await page.evaluate(() => [...document.querySelectorAll('.org-chart-toggle')].some(count => { const box = count.getBoundingClientRect(), node = count.closest('.org-chart-item')!.querySelector('.org-chart-node')!.getBoundingClientRect(); return box.top < node.bottom - 1 }))
  assert.ok(!covered, 'a count covers the name it belongs to')
  await page.close()
})

test('a word longer than a face of an org chart ends inside it', async () => {
  const word = 'Rechtsschutzversicherungsgesellschaft'
  const page = await show(`<div class="scroll-area scroll-area-inline"><ul class="org-chart">${person(word, person(word, person(word) + person('Kenta')) + person(word, person('Misaki')))}</ul></div>`, { width: 700 })
  const over = await page.evaluate(() => [...document.querySelectorAll('.org-chart-node')].filter(node => {
    const words = document.createRange()
    words.selectNodeContents(node)
    const box = node.getBoundingClientRect()
    return [...words.getClientRects()].some(line => line.right > box.right + .5 || line.left < box.left - .5)
  }).length)
  assert.equal(over, 0, 'a word runs out of its face')
  await page.close()
})

/* Sidenote */

let notes = 0
const note = (text: string) => `<span class="sidenote" style="--sidenote-number: ${++notes}"><button class="sidenote-mark" type="button" id="mark-${notes}" popovertarget="note-${notes}"><span class="sr-only">Note ${notes}</span></button><span class="popover sidenote-body" id="note-${notes}" role="note" aria-labelledby="mark-${notes}" popover>${text}</span></span>`
const sentence = 'Support tickets used to wait four days for a first answer, and the wait grew each month that the team tried to hire its way out of it.'
const long = 'This one needs three sentences, the most a note should take. It says when the count began, who kept it and what was left out. After that it stops, since a longer one is a section of its own.'
const read = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.sidenote')].map(root => {
  const mark = root.querySelector('.sidenote-mark')!, body = root.querySelector('.sidenote-body')!, box = body.getBoundingClientRect()
  return { button: getComputedStyle(mark).visibility === 'visible', shown: box.width > 0, mark: mark.getBoundingClientRect().top, top: box.top, bottom: box.bottom, left: box.left }
}))

test('a sidenote stands in the margin from the text, and stays a button inside anything that places or cuts it off', { skip: engine === 'firefox' && 'needs anchor positioning' }, async () => {
  notes = 0
  // Two sentences between the first two marks: a line apart, the second note would stand under the first, not at its mark.
  const page = await show(`<article class="breakout"><p>${sentence}${note('One.')} ${sentence} ${sentence}${note('Two.')}</p>
    <blockquote class="quote"><p class="quote-text">Quoted.${note('Three.')}</p></blockquote>
    <div class="scroll-area scroll-area-inline"><table class="table"><tbody><tr><td>Cell${note('Four.')}</td></tr></tbody></table></div>
    <div class="sheet">On a sheet.${note('Five.')}</div>
    <p>${sentence}${note('Six.')}</p><p>${sentence}</p></article>`, { width: 1280 })
  const all = await read(page)
  assert.deepEqual(all.map(({ button, shown }) => [button, shown]), [[false, true], [false, true], [true, false], [true, false], [true, false], [false, true]])
  for (const { mark, top } of [all[0], all[1], all[5]]) assert.ok(Math.abs(mark - top) < 2, `a note stands ${top - mark}px from its mark`)
  await page.evaluate(() => { document.getElementById('room')!.style.width = '1140px' })
  // A popover leaves over a moment, and its display with it.
  await page.waitForTimeout(400)
  assert.ok((await read(page)).every(({ button, shown }) => button && !shown), 'the margin begins before there is room for it')
  await page.close()
})

test('the notes at the end of an article stay in it while there is room, and never lie over one another', { skip: engine === 'firefox' && 'needs anchor positioning' }, async () => {
  // The last article is shorter than its notes: each stands under the one before it, past the end.
  const lines = [sentence, sentence, 'The last line.']
  for (const [paragraphs, texts] of [[lines, ['Short.', '', long]], [lines, [long, '', long]], [['One line.', 'Another line.', 'The last line.'], [long, long, long]]]) {
    notes = 0
    const page = await show(`<article class="breakout" style="padding-block:48px">${paragraphs.map((words, index) => `<p>${words}${texts[index] && note(texts[index])}</p>`).join('')}</article>`, { width: 1280 })
    const all = await read(page)
    const end = await page.evaluate(() => document.querySelector('.breakout')!.getBoundingClientRect().bottom)
    for (const [index, { top }] of all.slice(1).entries()) assert.ok(top >= all[index].bottom + 15, `note ${index + 2} is printed over the one before it, ${top - all[index].bottom}px under its end`)
    const last = all.at(-1)!
    if (texts[0] === 'Short.') assert.ok(last.bottom <= end + .5 && last.top < last.mark, `the last note ends ${last.bottom - end}px past its article`)
    await page.close()
  }
})

test('a sidenote that is open while the window grows stays where it was opened', async () => {
  notes = 0
  const page = await show(`<article class="breakout"><p>${sentence}${note(long)}</p></article>`, { width: 1000 })
  await page.locator('.sidenote-mark').click()
  await page.evaluate(() => { document.getElementById('room')!.style.width = '1280px' })
  await page.setViewportSize({ width: 1280, height: 700 })
  const [open] = await read(page)
  assert.ok(open.button && open.top > open.mark, 'the open note lost its button or its place under the line')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.querySelector('.sidenote-body')!.matches(':popover-open')), false)
  await page.close()
})

test('the mark of a sidenote never starts a line', async () => {
  notes = 0
  const page = await show(`<p id="text">Every new colleague needed the time of an old one.${note('Short.')} By June the queue was longer than in January, and in August.${note('Short.')} Then it fell.</p>`)
  const apart = await page.evaluate(() => {
    const text = document.getElementById('text')!, widths: number[] = []
    for (let width = 160; width <= 620; width++) {
      text.style.width = `${width}px`
      for (const mark of document.querySelectorAll('.sidenote-mark')) if (mark.getBoundingClientRect().left - text.getBoundingClientRect().left < 4) widths.push(width)
    }
    return widths
  })
  assert.deepEqual(apart, [])
  await page.close()
})

/* Clock */

test('a clock is light from 6 to 18 and dark for the rest, in every theme', async () => {
  for (const options of [{}, { dark: true }, { forced: true }, { forced: true, dark: true }] as Options[]) {
    const page = await show([5, 6, 17, 18].map(hour => `<span class="clock" style="--clock-hour: ${hour}; --clock-minute: 0"></span>`).join(''), options)
    // A quarter of the way out toward half past seven, where no hand and no tick stands at these hours.
    const points = await page.evaluate(() => [...document.querySelectorAll('.clock')].map(clock => { const box = clock.getBoundingClientRect(); return [box.left + box.width * .3, box.top + box.height * .3] as [number, number] }))
    const [five, six, seventeen, eighteen] = await luminance(page, points)
    assert.ok(five < 60 && eighteen < 60, `night is light (${JSON.stringify(options)})`)
    assert.ok(six > 200 && seventeen > 200, `day is dark (${JSON.stringify(options)})`)
    await page.close()
  }
})

test('a clock has a tick at each quarter at every size and on every screen', async () => {
  for (const scale of [1, 2]) for (const size of [24, 28, 32, 48, 64, 96]) {
    const page = await show(`<span class="clock" style="--clock-size: ${size}px; --clock-hour: 7; --clock-minute: 22"></span>`, { scale })
    const ticks = await page.evaluate(() => {
      const box = document.querySelector('.clock')!.getBoundingClientRect(), out = box.width / 2 * .845, x = box.left + box.width / 2, y = box.top + box.height / 2
      return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => [-.75, -.25, .25, .75].map(off => [x + dx * out + (dy ? off : 0), y + dy * out + (dx ? off : 0)] as [number, number]))
    })
    for (const [index, tick] of ticks.entries()) assert.ok(Math.min(...await luminance(page, tick)) < 190, `no tick at ${[12, 3, 6, 9][index]} at ${size}px, ${scale}x`)
    await page.close()
  }
})
