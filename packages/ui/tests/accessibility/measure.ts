import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Page } from 'playwright'

/**
 * What the accessibility report measures on a page. Each function reads one thing in a real browser and returns what
 * it found, small enough to compare with the findings the report names; `audit.test.ts` runs them on every preview.
 */
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

export interface Finding {
  /** What it was found on: a rule and a class, or the class of an element. */
  what: string
  detail: string
}

/** Every rule axe-core has for WCAG 2.0, 2.1 and 2.2 at A and AA, target size among them, which it leaves off. */
export async function rules(page: Page): Promise<Finding[]> {
  await page.evaluate(axeSource)
  return page.evaluate(async () => {
    const { violations } = await (window as any).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], rules: { 'target-size': { enabled: true } }, resultTypes: ['violations'] })
    return violations.flatMap((rule: any) => rule.nodes.map((node: any) => {
      const element = document.querySelector(node.target.flat().at(-1))
      return { what: `${rule.id} ${element?.classList[0] ? `.${element.classList[0]}` : element?.localName}`, detail: node.html.replace(/\s+/g, ' ').slice(0, 160) }
    }))
  })
}

/** Open what a control opens (a popover, a dialog, a disclosure) and run the rules on it. */
export async function openedRules(page: Page): Promise<{ opened: number, found: Finding[] }> {
  const found: Finding[] = []
  let opened = 0
  const count = await page.evaluate(() => {
    const triggers = [...document.querySelectorAll('[popovertarget], [commandfor], [aria-expanded="false"], summary')]
    triggers.forEach((trigger, index) => trigger.setAttribute('data-opens', String(index)))
    return triggers.length
  })
  for (let index = 0; index < Math.min(count, 12); index++) {
    const trigger = page.locator(`[data-opens="${index}"]`)
    if (!await trigger.isVisible()) continue
    // What an earlier one opened may lie over it: that one is then left out, as a pointer would leave it.
    if (!await trigger.click({ timeout: 700 }).then(() => true, () => false)) continue
    await page.waitForTimeout(350)
    if (await page.evaluate(() => Boolean(document.querySelector(':popover-open, dialog[open], details[open]')))) { opened++; found.push(...await rules(page)) }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(30)
  }
  return { opened, found }
}

/**
 * 1.4.3 by pixels. axe-core leaves out words over a gradient, a picture or anything translucent, which is most of
 * this library. Here the ground is what is painted under the words, read from a picture of the page with its words
 * left out, and the reading is the least contrast but for the last twentieth of the ground.
 */
export async function textContrast(page: Page): Promise<{ count: number, unread: number, found: Finding[] }> {
  // A taller window, not a stitched picture, which would answer the page's own height units a second time.
  const height = await page.evaluate(() => Math.min(8000, Math.max(900, document.documentElement.scrollHeight)))
  await page.setViewportSize({ width: 1280, height })
  await page.waitForTimeout(80)
  const words = await page.evaluate(() => {
    const found: any[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const add = (element: Element, text: string, color: string, style: CSSStyleDeclaration, opacity: number, rects: number[][]) => found.push({
      text: text.trim().slice(0, 40), what: element.classList[0] ? `.${element.classList[0]}` : element.parentElement?.classList[0] ? `.${element.parentElement.classList[0]} ${element.localName}` : element.localName,
      color, opacity, size: parseFloat(style.fontSize), weight: Number(style.fontWeight), rects,
    })
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      const element = node.parentElement!
      if (!node.data.trim() || ['SCRIPT', 'STYLE', 'TITLE', 'OPTION'].includes(element.tagName)) continue
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      // An inactive control and words that are only heard are no part of the criterion.
      if (element.closest(':disabled, [aria-disabled="true"], [inert], .sr-only') || (element.closest('label') as HTMLLabelElement | null)?.control?.matches(':disabled')) continue
      const style = getComputedStyle(element)
      // Words are also out of sight where what holds them is clipped to nothing, as the name of a file tile is.
      let clipped = style.clipPath.includes('50%')
      for (let at = element.parentElement; at && !clipped; at = at.parentElement) clipped = getComputedStyle(at).clipPath === 'inset(50%)'
      if (clipped) continue
      // A figure wider than its bar or its cell is clipped away whole, from its end edge.
      const cut = /^inset\(\S+ ([\d.]+)px/.exec(style.clipPath)
      if (cut && Number(cut[1]) >= element.getBoundingClientRect().width) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()].filter(rect => rect.width > 2 && rect.height > 2)
      if (!rects.length) continue
      // Covered, or out of what its scroller shows: it is read where it can be seen.
      const under = document.elementsFromPoint(rects[0]!.x + Math.min(rects[0]!.width / 2, 40), rects[0]!.y + rects[0]!.height / 2)
      if (under.length && !under.some(each => each === element || each.contains(element) && !['HTML', 'BODY'].includes(each.tagName))) continue
      // Cut by the edge of a scroller or its line, which may fade it as well: it scrolls whole into view.
      let scroller = element.parentElement
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflow)) scroller = scroller.parentElement
      const view = scroller?.getBoundingClientRect()
      if (view && scroller !== document.body && scroller !== document.documentElement && rects.some(rect => rect.x < view.x + 1 || rect.y < view.y + 1 || rect.right > view.right - 1 || rect.bottom > view.bottom - 1)) continue
      let opacity = 1
      for (let at: Element | null = element; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity)
      const color = element instanceof SVGElement ? style.fill : style.webkitTextFillColor || style.color
      add(element, node.data, color, style, opacity, rects.slice(0, 4).map(rect => [rect.x, rect.y, rect.width, rect.height]))
    }
    for (const field of document.querySelectorAll<HTMLInputElement>('input, textarea')) {
      if (!field.checkVisibility() || field.disabled || field.matches(':disabled') || ['checkbox', 'radio', 'range', 'color', 'file', 'hidden'].includes(field.type) || !(field.value || field.placeholder)) continue
      const own = getComputedStyle(field), ink = getComputedStyle(field, field.value ? undefined : '::placeholder'), rect = field.getBoundingClientRect()
      add(field, field.value || field.placeholder, ink.color, own, Number(ink.opacity || 1), [[rect.x + parseFloat(own.paddingLeft), rect.y + rect.height / 4, Math.max(8, rect.width / 4), rect.height / 2]])
    }
    return found
  })
  await page.addStyleTag({ content: '*, *::before, *::after, ::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; text-shadow: none !important; transition: none !important; text-decoration-color: transparent !important; } svg text, svg tspan { fill: transparent !important; stroke: transparent !important }' })
  const picture = (await page.screenshot()).toString('base64')
  await page.setViewportSize({ width: 1280, height: 900 })
  return page.evaluate(async ({ words, picture }) => {
    const image = new Image()
    image.src = `data:image/png;base64,${picture}`
    await image.decode()
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, 0, 0)
    const one = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
    const linear = (value: number) => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
    const light = (color: ArrayLike<number>) => .2126 * linear(color[0]!) + .7152 * linear(color[1]!) + .0722 * linear(color[2]!)
    let unread = 0
    const found = words.flatMap((word: any) => {
      const grounds: number[][] = []
      for (const [x, y, width, height] of word.rects) {
        if (x < 0 || y < 0 || x + width > image.width || y + height > image.height) continue
        const { data } = context.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))
        for (let at = 0; at < data.length; at += 4 * 7) grounds.push([data[at]!, data[at + 1]!, data[at + 2]!])
      }
      if (!grounds.length) { unread++; return [] }
      grounds.sort((first, second) => light(first) - light(second))
      const ratio = Math.min(...[.05, .5, .95].map(share => {
        const ground = grounds[Math.min(grounds.length - 1, Math.floor(grounds.length * share))]!
        // The canvas lays the ink over the ground as the page does, in whatever color space it was written.
        one.globalAlpha = 1; one.fillStyle = `rgb(${ground})`; one.fillRect(0, 0, 1, 1)
        one.globalAlpha = word.opacity; one.fillStyle = word.color; one.fillRect(0, 0, 1, 1)
        const [high, low] = [light(one.getImageData(0, 0, 1, 1).data), light(ground)].sort((first, second) => second - first)
        return (high! + .05) / (low! + .05)
      }))
      const need = word.size >= 24 || word.size >= 18.66 && word.weight >= 700 ? 3 : 4.5
      return ratio < need ? [{ what: word.what, detail: `${ratio.toFixed(2)} "${word.text}"` }] : []
    })
    return { count: words.length, unread, found }
  }, { words, picture })
}

/** 1.4.4, 1.4.10 and 1.4.12: whether the page asks to be scrolled sideways, and by what. */
export async function sideways(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const over = document.documentElement.scrollWidth - innerWidth
    if (over <= 1) return []
    const far = [...document.querySelectorAll('body *')].sort((first, second) => second.getBoundingClientRect().right - first.getBoundingClientRect().right)[0]
    return [{ what: far?.classList[0] ? `.${far.classList[0]}` : 'page', detail: `${over}px wider than the window` }]
  })
}

/**
 * 2.5.8 by asking the page what is under each point, so a target that reaches past its box counts as far as it
 * reaches. A target under 24px passes when it stands in a sentence, or when a 24px circle on its middle meets no
 * other target and no other small target's circle.
 */
export async function crowdedTargets(page: Page): Promise<{ count: number, found: Finding[] }> {
  const height = await page.evaluate(() => Math.min(8000, Math.max(900, document.documentElement.scrollHeight)))
  await page.setViewportSize({ width: 1280, height })
  await page.waitForTimeout(50)
  const read = await page.evaluate(() => {
    const query = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=option], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=tab], [role=slider], [role=treeitem], [role=button], [role=switch], [role=checkbox], [role=radio], [role=separator][tabindex], [role=gridcell][tabindex]'
    const owner = (at: Element | null) => at?.closest(query) ?? (at?.closest('label') as HTMLLabelElement | null)?.control ?? null
    const controls = [...document.querySelectorAll(query)].filter(each => each.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !each.closest('[inert]') && !each.matches(':disabled, [aria-disabled="true"]') && each.getBoundingClientRect().width && each.getBoundingClientRect().height)
    const read = controls.map(element => {
      const rect = element.getBoundingClientRect(), middle = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      if (rect.width >= 24 && rect.height >= 24 && owner(document.elementFromPoint(middle.x, middle.y)) === element) return { element, rect, middle, small: false, seen: true }
      // The largest square, in steps of 2px, every point of which answers for this control.
      const left = Math.max(0, rect.x - 26), top = Math.max(0, rect.y - 26)
      const steps = (from: number, to: number) => Math.max(0, Math.min(80, Math.floor((to - from) / 2)))
      const columns = steps(left, Math.min(innerWidth - 1, rect.right + 26)), rows = steps(top, Math.min(innerHeight - 1, rect.bottom + 26))
      let above: number[] = new Array(columns).fill(0), square = 0, seen = false
      const reach = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
      for (let row = 0; row < rows; row++) {
        const line: number[] = new Array(columns).fill(0)
        for (let column = 0; column < columns; column++) {
          const x = left + column * 2, y = top + row * 2
          if (owner(document.elementFromPoint(x, y)) !== element) continue
          seen = true
          line[column] = 1 + Math.min(above[column]!, column ? line[column - 1]! : 0, column ? above[column - 1]! : 0)
          square = Math.max(square, line[column]!)
          reach.left = Math.min(reach.left, x); reach.right = Math.max(reach.right, x); reach.top = Math.min(reach.top, y); reach.bottom = Math.max(reach.bottom, y)
        }
        above = line
      }
      return { element, rect, middle: seen ? { x: (reach.left + reach.right) / 2, y: (reach.top + reach.bottom) / 2 } : middle, small: square * 2 < 24, seen }
    })
    const found = read.filter(({ small, seen }) => small && seen).flatMap(target => {
      const { element, middle } = target
      if (getComputedStyle(element).display === 'inline' && [...element.parentElement?.childNodes ?? []].some(node => node.nodeType === 3 && node.textContent!.trim())) return []
      const beside = read.find(other => {
        if (other === target || !other.seen || element.contains(other.element) || other.element.contains(element)) return false
        if (other.small) return Math.hypot(other.middle.x - middle.x, other.middle.y - middle.y) < 24
        return Math.hypot(Math.max(other.rect.x - middle.x, 0, middle.x - other.rect.right), Math.max(other.rect.y - middle.y, 0, middle.y - other.rect.bottom)) < 12
      })
      return beside ? [{ what: element.classList[0] ? `.${element.classList[0]}` : element.localName, detail: `${Math.round(target.rect.width)} by ${Math.round(target.rect.height)}px beside ${beside.element.classList[0] ?? beside.element.localName}` }] : []
    })
    return { count: controls.length, found }
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  return read
}

/**
 * 2.1.1, 2.1.2 and 2.4.7 with real keys: Tab through the page, and at every stop compare a picture of the control
 * with focus and without it. A stop with no change of 3:1 on it is found, and so is a page the key cannot leave.
 */
export async function focusWalk(page: Page): Promise<{ stops: number, found: Finding[] }> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  const found: Finding[] = []
  const limit = await page.evaluate(() => Math.min(60, document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]').length + 25))
  let first = '', last = '', same = 0, stops = 0
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press('Tab')
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element || element === document.body) return null
      element.dataset.stop ??= String(document.querySelectorAll('[data-stop]').length)
      // A preview may show a dialog without a press, by its open attribute. On a page it is modal, and nothing under it takes focus.
      const own = element.getBoundingClientRect()
      const cover = document.elementFromPoint(own.x + own.width / 2, own.y + own.height / 2)?.closest('.dialog[open]')
      const under = !!cover && !cover.contains(element) && !cover.matches(':modal')
      // The focus of a small part is often drawn on what holds it: a field's group, a label, a table's row.
      const holders: Element[] = []
      for (let at = element.parentElement; at; at = at.parentElement) if (at.matches('.rating, .choice, .chip, .segmented, .input-group, .combobox, .stepper, .composer, .switch, .tags, .otp, .swatch, .card, .list-row, .chart, .seat, .poll-option, .vote, .reaction, .scale, .dropzone, .snippet, .carousel, tr, label') && at.getBoundingClientRect().height < 500) holders.push(at)
      const boxes = [element, ...holders].map(each => each.getBoundingClientRect())
      const x = Math.max(0, Math.min(...boxes.map(box => box.x)) - 10), y = Math.max(0, Math.min(...boxes.map(box => box.y)) - 10)
      return {
        id: element.dataset.stop, under, what: element.classList[0] ? `.${element.classList[0]}` : element.localName, name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 30),
        clip: { x, y, width: Math.min(innerWidth, Math.max(...boxes.map(box => box.right)) + 10) - x, height: Math.min(innerHeight, Math.max(...boxes.map(box => box.bottom)) + 10) - y },
      }
    })
    if (!stop || stop.id === first) break
    first ||= stop.id
    // A date or a time field holds the key for each of its own parts.
    same = stop.id === last ? same + 1 : 0
    if (same > 8) { found.push({ what: stop.what, detail: `Tab does not leave "${stop.name}"` }); break }
    if (same) continue
    last = stop.id
    stops++
    if (stop.under || stop.clip.width <= 1 || stop.clip.height <= 1) continue
    await page.waitForTimeout(40)
    const on = (await page.screenshot({ clip: stop.clip, caret: 'hide' })).toString('base64')
    await page.evaluate(() => { const element = document.activeElement as HTMLElement; (window as any).held = element; element.addEventListener('blur', event => event.stopImmediatePropagation(), { once: true, capture: true }); element.blur() })
    await page.waitForTimeout(40)
    const off = (await page.screenshot({ clip: stop.clip, caret: 'hide' })).toString('base64')
    const best = await page.evaluate(async ({ on, off }) => {
      (window as any).held.focus({ focusVisible: true, preventScroll: true })
      const read = async (source: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${source}`
        await image.decode()
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      const [first, second] = [await read(on), await read(off)]
      const linear = (value: number) => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
      const light = (data: Uint8ClampedArray, at: number) => .2126 * linear(data[at]!) + .7152 * linear(data[at + 1]!) + .0722 * linear(data[at + 2]!)
      const ratios: number[] = []
      for (let at = 0; at < Math.min(first.length, second.length); at += 4) {
        if (Math.abs(first[at]! - second[at]!) + Math.abs(first[at + 1]! - second[at + 1]!) + Math.abs(first[at + 2]! - second[at + 2]!) < 6) continue
        const [high, low] = [light(first, at), light(second, at)].sort((one, other) => other - one)
        ratios.push((high! + .05) / (low! + .05))
      }
      // A dozen pixels of it, so one that shifted does not stand for a ring.
      return ratios.sort((one, other) => other - one)[11] ?? 1
    }, { on, off })
    if (best < 3) found.push({ what: stop.what, detail: `focus changes "${stop.name}" by ${best.toFixed(2)}:1` })
  }
  await session.detach()
  return { stops, found }
}

/**
 * 2.4.11: Tab to the end and back, and find each stop none of which can be seen where it stands. What a reader opened,
 * a popover or a dialog, may stand over the page, since Escape puts it away (the criterion's own note).
 */
export async function hiddenFocus(page: Page): Promise<Finding[]> {
  const found: Finding[] = []
  const look = () => page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null
    if (!element || element === document.body) return null
    const own = element.getBoundingClientRect(), rect = own.width > 3 ? own : (element.closest('label') ?? element).getBoundingClientRect()
    const shares = [.02, .25, .5, .75, .98]
    // What takes no pointer is never what a point hits, though it is there to be seen.
    const passes = getComputedStyle(element).pointerEvents === 'none'
    if (passes) element.style.pointerEvents = 'auto'
    const seen = shares.some(across => shares.some(down => {
      const at = document.elementFromPoint(rect.x + rect.width * across, rect.y + rect.height * down)
      return at && (at === element || element.contains(at) || at.closest('label')?.contains(element) || at.closest(':popover-open, dialog[open]')?.contains(element) === false)
    }))
    if (passes) element.style.pointerEvents = ''
    return { seen, what: element.classList[0] ? `.${element.classList[0]}` : element.localName, name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 30) }
  })
  for (const key of ['Tab', 'Shift+Tab']) for (let step = 0; step < 70; step++) {
    await page.keyboard.press(key)
    let stop = await look()
    if (!stop) break
    // A bar that leaves once what it stands for is in view takes a moment to.
    if (!stop.seen) { await page.waitForTimeout(400); stop = await look() }
    if (stop && !stop.seen) found.push({ what: stop.what, detail: `${key}: "${stop.name}" is covered` })
  }
  return found
}

/**
 * 1.4.11: how far a control's own edge stands from the surface around it. On a line through the middle of each side,
 * from 5px outside to 5px inside, it is the most any pixel differs from the surface; the reading is the weakest side.
 */
export async function edge(page: Page, selector: string): Promise<number> {
  const box = (await page.locator(selector).first().boundingBox())!
  const clip = { x: Math.floor(box.x) - 6, y: Math.floor(box.y) - 6, width: Math.ceil(box.width) + 12, height: Math.ceil(box.height) + 12 }
  const picture = (await page.screenshot({ clip, caret: 'hide' })).toString('base64')
  return page.evaluate(async ({ picture, width, height }) => {
    const image = new Image()
    image.src = `data:image/png;base64,${picture}`
    await image.decode()
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })!
    context.drawImage(image, 0, 0)
    const linear = (value: number) => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
    const light = (x: number, y: number) => { const [red, green, blue] = context.getImageData(x, y, 1, 1).data; return .2126 * linear(red!) + .7152 * linear(green!) + .0722 * linear(blue!) }
    const scale = image.width / width, reach = Math.round(11 * scale), middle = { x: Math.round(image.width / 2), y: Math.round(image.height / 2) }
    const along = (at: (step: number) => [number, number]) => {
      const ground = light(...at(0))
      return Math.max(...Array.from({ length: reach }, (_, step) => { const [high, low] = [light(...at(step)), ground].sort((first, second) => second - first); return (high! + .05) / (low! + .05) }))
    }
    return Math.min(along(step => [step, middle.y]), along(step => [image.width - 1 - step, middle.y]), along(step => [middle.x, step]), along(step => [middle.x, image.height - 1 - step]))
  }, { picture, width: clip.width, height: clip.height })
}

/** 3.2.1: focus on each stop opens no layer, goes nowhere and stays where it was put. */
export async function focusChanges(page: Page): Promise<{ stops: number, found: Finding[] }> {
  const address = page.url()
  const { stops, found } = await page.evaluate(async () => {
    const found: Finding[] = []
    const named = (element: Element) => `${element.tagName.toLowerCase()}${element.classList[0] ? `.${element.classList[0]}` : ''}`
    const layers = () => [...document.querySelectorAll(':modal, :popover-open')]
    let stops = 0
    for (const element of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex="0"]')) {
      if (element.tabIndex < 0) continue
      const before = layers()
      element.focus({ preventScroll: true })
      if (document.activeElement !== element) continue // not to be focused now: disabled, inert or not drawn
      stops++
      await new Promise(resolve => setTimeout(resolve))
      if (document.activeElement !== element) found.push({ what: named(element), detail: 'focus left it' })
      for (const layer of layers()) if (!before.includes(layer)) found.push({ what: named(element), detail: `opened ${named(layer)}` })
    }
    return { stops, found }
  })
  if (page.url() !== address) found.push({ what: 'page', detail: `went to ${page.url()}` })
  return { stops, found }
}
