import { copy } from '@master/ui/behaviors/copy.js'

/**
 * What is left for a script on an order's confirmation, which is a page a server writes: the order number's
 * copy button, a Print button, and the summary closed on a phone.
 *
 * The summary arrives open, so a reader without the script sees the items and the sums. It is closed once, the
 * first time the block is narrow, on arrival or when its window is made so: the number, what happens next and
 * the buttons come first there, and the summary's own line still says the total. After that, or once the reader
 * has opened or closed it, it is the reader's.
 *
 * Returns the function that stops it.
 */
export function mount(root) {
  const view = root.ownerDocument.defaultView
  const controller = new AbortController()
  const summary = root.querySelector('[data-oc="summary"]')
  const print = root.querySelector('[data-oc="print"]')
  const stop = copy(root.querySelector('.copy'), { refused: 'Not copied. The number is selected: copy it with the keyboard.' })

  // 56rem is where the summary moves beside the rest: below it the block is one column, and the summary is closed.
  const rem = parseFloat(view.getComputedStyle(root.ownerDocument.documentElement).fontSize)
  const width = new view.ResizeObserver(() => {
    if (root.getBoundingClientRect().width >= 56 * rem) return
    summary.open = false
    width.disconnect()
  })
  width.observe(root)
  summary.querySelector('summary').addEventListener('click', () => width.disconnect(), { signal: controller.signal })

  // Print is the browser's own command, so the button is there only where the script is.
  print.hidden = false
  print.addEventListener('click', () => view.print(), { signal: controller.signal })

  return () => {
    controller.abort()
    width.disconnect()
    stop()
    print.hidden = true
    summary.open = true
  }
}
