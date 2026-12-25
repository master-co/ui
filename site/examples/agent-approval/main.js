/**
 * One question of an assistant and what each answer leads to. Every answer adds a line to the trace above it, so the
 * record of the work also says who allowed what. A timer stands in for the deployment, and the rule that "always"
 * makes lives here for as long as the page does. Returns the function that stops the timer.
 */

/** An answer sooner than this after the question appeared was meant for what stood in its place. */
const tooSoon = 500

const make = (tag, className, ...children) => {
  const element = document.createElement(tag)
  element.className = className
  element.append(...children)
  return element
}

/**
 * The command, one element to a word, so a line ends between two of them and not inside a name. A character that
 * cannot be seen, or that turns the text around, is written as its code.
 */
const written = (command) => command.split(' ').flatMap((word) => {
  const pieces = word.split(/([\p{C}\p{Z}\p{Default_Ignorable_Code_Point}])/u)
  const code = (character) => `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`
  return [' ', make('span', 'inline-block (text-indent:0)', ...pieces.map((piece, index) => index % 2 ? make('mark', 'mark', code(piece)) : piece))]
}).slice(1)

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const status = one('status')
  const reason = root.querySelector('textarea')
  const title = root.querySelector('h2')
  const actions = [...root.querySelectorAll('[data-do]')]
  let asked = performance.now()
  let always = false
  let timer = 0
  let work

  /** A line of the record. Nothing that happened is taken out of it again. */
  function record(words, fact = '') {
    const step = make('div', 'trace-step', make('p', 'trace-summary', make('span', 'trace-marker'), words, make('span', 'trace-meta', fact)))
    one('trace').append(step)
    return step
  }

  /** What came of the answer, who gave it, and what can still be done. The focus moves only if what had it leaves. */
  function show(outcome, decided, ...names) {
    const held = root.contains(document.activeElement) && document.activeElement
    status.classList.remove('sr-only')
    status.textContent = outcome
    one('ask').hidden = true
    one('after').hidden = false
    one('decided').textContent = decided
    for (const action of actions) action.hidden = !(names.includes(action.dataset.do) || (always && action.dataset.do === 'rule'))
    if (held && !held.checkVisibility()) one('decided').focus()
  }

  function allow() {
    const decided = always ? 'Previews of Atlas website no longer ask you.' : 'You allowed this once.'
    work = record('Deploying a preview')
    work.setAttribute('aria-busy', 'true')
    show('Deploying a preview, about 40 seconds.', decided, 'stop')
    timer = setTimeout(() => {
      work.replaceWith(record('Deployed a preview', '41 s'))
      show('That was it. On a phone the page now shows in 1.3 seconds, from 4.1. The change is on the branch smaller-picture, ready to be reviewed.', one('decided').textContent, 'open', 'delete')
    }, 2400)
  }

  function ask() {
    always = false
    asked = performance.now()
    status.textContent = ''
    status.classList.add('sr-only')
    one('after').hidden = true
    one('refuse').hidden = true
    one('choose').hidden = false
    one('ask').hidden = false
    title.focus()
  }

  const does = {
    stop() {
      clearTimeout(timer)
      work.replaceWith(record('Stopped the deployment'))
      show('Stopped. No preview was made, and the smaller picture stays on the branch smaller-picture.', 'You stopped it.', 'again')
    },
    delete() {
      record('Deleted the preview')
      show('The preview is gone, and so is its address. The smaller picture stays on the branch smaller-picture.', 'You deleted it.', 'again')
    },
    rule() {
      always = false
      actions.find(action => action.dataset.do === 'rule').hidden = true
      one('decided').textContent = 'The next preview asks you first.'
      one('decided').focus()
    },
    again: ask
  }

  for (const [name, all] of [['once', false], ['always', true]]) {
    one(name).addEventListener('click', () => {
      if (performance.now() - asked < tooSoon) return
      always = all
      allow()
    }, { signal })
  }
  one('no').addEventListener('click', () => {
    one('choose').hidden = true
    one('refuse').hidden = false
    reason.focus()
  }, { signal })
  one('back').addEventListener('click', () => {
    one('refuse').hidden = true
    one('choose').hidden = false
    one('no').focus()
  }, { signal })
  one('refuse').addEventListener('submit', (event) => {
    event.preventDefault()
    const words = reason.value.trim()
    record('Did not deploy a preview')
    show(words ? `Not deployed. I go on with what you wrote instead: “${words}”` : 'Not deployed. The smaller picture stays on the branch smaller-picture, and nothing else has changed.', 'You said no.', 'again')
  }, { signal })
  one('after').addEventListener('click', (event) => {
    const name = event.target.dataset.do
    if (does[name]) does[name]()
  }, { signal })

  one('command').replaceChildren(...written(one('command').textContent))
  // Said without moving the focus: whoever is writing goes on writing.
  status.textContent = `The assistant asks: ${title.textContent}`

  return () => {
    controller.abort()
    clearTimeout(timer)
  }
}
