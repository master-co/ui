/**
 * A question whose votes, comments and answers work on the page's own data. The package's behaviors take a vote back
 * and copy the code; this module adds a comment to the answer it stands under and a new answer after the last. What a
 * server decides, who may vote, the order and which answer is accepted, is the application's. Returns the function
 * that stops it.
 */
import { vote } from '@master/ui/behaviors/vote.js'
import { copy } from '@master/ui/behaviors/copy.js'

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('[data-list]')
  const form = root.querySelector('[data-answer]')
  const field = form.querySelector('textarea')
  const status = root.querySelector('[data-status]')
  const told = root.querySelector('[data-told]')
  const stops = [...root.querySelectorAll('.vote')].map(each => vote(each))
  stops.push(copy(root.querySelector('.copy')))

  /** Elements from a tag, its classes and its words. Words are set as text, never as markup. */
  const make = (tag, className, ...children) => {
    const element = document.createElement(tag)
    if (className) element.className = className
    element.append(...children)
    return element
  }

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    const comment = event.target.closest('[data-comment]')
    if (comment) return add(comment)
    const text = field.value.trim()
    if (!text) return field.focus()
    const answer = list.lastElementChild.cloneNode(true)
    answer.id = 'qa-answer-yours'
    answer.tabIndex = -1
    // Nobody votes on an answer of their own: the arrows stay, at rest, with the score between them.
    const votes = answer.querySelector('.vote')
    votes.disabled = true
    votes.setAttribute('aria-label', 'Votes on your answer')
    votes.style.setProperty('--votes', '0')
    for (const arrow of votes.querySelectorAll('input')) {
      arrow.checked = false
      arrow.name = 'qa-vote-yours'
    }
    const [by, body] = answer.lastElementChild.children
    body.replaceChildren(...text.split('\n').flatMap((line, index) => index ? [make('br'), line] : [line]))
    const photo = make('img', 'avatar-image')
    Object.assign(photo, { src: '/demo/people/yiching-lin.webp', width: 256, height: 256, alt: '' })
    by.querySelector('.avatar').replaceChildren(photo)
    by.querySelector('.avatar + span').textContent = 'You'
    by.querySelector('time').replaceWith('Just now')
    answer.querySelector('[data-comments]').remove()
    list.append(answer)
    root.querySelector('[data-answers]').textContent = String(list.children.length)
    // One answer from each person: the form has done its work.
    form.querySelector('.composer').hidden = true
    form.querySelector('label').hidden = true
    status.textContent = 'Your answer is posted. Rosa is told about it.'
    answer.focus()
  }, { signal })

  function add(comment) {
    const input = comment.querySelector('input')
    const text = input.value.trim()
    if (!text) return input.focus()
    const thread = comment.closest('[data-comments]')
    const comments = thread.querySelector('ul')
    comments.append(make('li', '', make('span', 'fg-text-strong', 'You'), ` ${text} `, make('span', 'text-xs fg-text-muted', 'Just now')))
    const count = `${comments.children.length} ${comments.children.length === 1 ? 'comment' : 'comments'}`
    thread.querySelector('[data-count]').textContent = count
    const summary = thread.querySelector('summary')
    summary.setAttribute('aria-label', summary.getAttribute('aria-label').replace(/^.*(?= on )/, count))
    input.value = ''
    told.textContent = `Your comment is added. ${count}.`
  }

  return () => {
    controller.abort()
    for (const stop of stops) stop()
  }
}
