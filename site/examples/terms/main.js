/**
 * Terms are whole without this module: the clauses, their addresses, the contents and the switch that shows the
 * changes are markup and styles. The module adds what needs a script. It marks the section being read in the contents
 * where the browser does not do that by itself, shows the button that prints, and takes the answer of a reader who is
 * asked to agree again.
 *
 * `agree` receives true when the reader agrees and false when they take it back, and may be a promise. When it fails,
 * the page says that nothing was noted and stays as it was. Nothing leaves this page.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root, { agree = () => new Promise((resolve) => setTimeout(resolve, 500)) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-terms-${name}]`)

  /* ── The contents ───────────────────────────────────────────────────────────────────────────────────────────── */

  const links = [...root.querySelectorAll('.toc-link')]
  const headings = [...new Set(links.map(({ hash }) => hash))].map((hash) => root.querySelector(hash))
  const mark = (id) => {
    for (const link of links) {
      if (id && link.hash === `#${id}`) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    }
  }

  /** The section being read is the last one whose heading has come up under the bar: the first at the top, the last at the foot. */
  function follow() {
    const { scrollTop, clientHeight, scrollHeight } = document.documentElement
    const atFoot = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2
    const read = atFoot ? headings.at(-1) : headings.findLast((heading) => heading.getBoundingClientRect().top < 120) ?? headings[0]
    mark(read.id)
  }

  if (links.length && !CSS.supports('scroll-target-group', 'auto')) {
    addEventListener('scroll', follow, { passive: true, signal })
    follow()
  }

  /* ── On paper ───────────────────────────────────────────────────────────────────────────────────────────────── */

  const print = find('print')
  if (print) {
    print.hidden = false
    print.addEventListener('click', () => { window.print() }, { signal })
  }

  /* ── Agreeing again ─────────────────────────────────────────────────────────────────────────────────────────── */

  const ask = find('ask')
  const agreed = find('agreed')
  const status = find('status')

  /** One answer at a time: the button keeps its words and the focus while it waits. */
  async function answer(button, yes) {
    if (button.getAttribute('aria-busy')) return
    button.setAttribute('aria-busy', 'true')
    status.textContent = ''
    try {
      await agree(yes)
      if (signal.aborted) return
      ask.hidden = yes
      agreed.hidden = !yes
      if (!yes) status.textContent = 'Taken back. Nothing is agreed.'
      find(yes ? 'done' : 'agree').focus()
    } catch {
      if (!signal.aborted) status.textContent = yes ? 'That did not reach us, so nothing is agreed. Try again.' : 'That did not reach us, so you still agree. Try again.'
    } finally {
      // Stopped meanwhile, the markup is back already, and the button may belong to somebody else.
      if (!signal.aborted) button.removeAttribute('aria-busy')
    }
  }

  if (ask) {
    find('agree').addEventListener('click', ({ currentTarget }) => { answer(currentTarget, true) }, { signal })
    find('undo').addEventListener('click', ({ currentTarget }) => { answer(currentTarget, false) }, { signal })
  }

  return () => {
    controller.abort()
    mark()
    if (print) print.hidden = true
    if (ask) {
      for (const name of ['agree', 'undo']) find(name).removeAttribute('aria-busy')
      ask.hidden = false
      agreed.hidden = true
      status.textContent = ''
    }
  }
}
