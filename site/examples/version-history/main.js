import { compare, paragraphs } from './diff.js'
import { said, size, versions, when } from './versions.js'

/**
 * Version history: one version at a time, read against the current one.
 *
 * What is drawn is what has happened to the text since the version that is open: words struck were in it and are
 * gone, words underlined have come. Bringing a version back writes its text as a new version on top, so nothing in
 * the list is ever lost, and Undo takes that one version away again.
 *
 * Returns the function that stops it and puts the history back as it arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const days = $('[data-days]')
  const arrived = days.innerHTML
  let all = [...versions]
  let open = all[2]
  let from
  let made = 0

  const say = (message) => { $('[data-status]').textContent = message }
  const row = (version) => $(`[data-version="${version.id}"]`)

  function piece({ kind, text }, i, pieces) {
    if (kind === 'same') return [text]
    // A struck word before a full stop has no space of its own, and the one that took its place follows it.
    const tail = /\s*$/.exec(text)[0] || (kind === 'gone' && pieces[i + 1]?.kind === 'new' ? ' ' : '')
    const element = document.createElement(kind === 'gone' ? 'del' : 'ins')
    element.className = kind === 'gone' ? 'del' : 'ins'
    element.textContent = text.trimEnd()
    return [element, tail]
  }

  function show(version) {
    open = version
    const at = all.indexOf(version)
    const runs = compare(version.text, all[0].text)
    $('[data-text]').replaceChildren(...paragraphs(runs).map((pieces) => {
      const paragraph = document.createElement('p')
      paragraph.className = 'm(0)'
      paragraph.append(...pieces.flatMap(piece))
      return paragraph
    }))
    const since = said(runs)
    const differs = version.text !== all[0].text
    $('[data-heading]').textContent = at ? `Version of ${when(version)}` : 'Current version'
    $('[data-since]').textContent = at ? differs ? `${since.join(' and ') || 'Only punctuation changed'} since` : 'Reads the same as the current one' : `By ${version.who}, ${when(version)}`
    $('[data-restore-room]').hidden = !differs
    for (const each of all) {
      if (each === version) row(each).setAttribute('aria-current', 'true')
      else row(each).removeAttribute('aria-current')
    }
    for (const button of root.querySelectorAll('[data-step]')) {
      const there = Boolean(all[at + Number(button.dataset.step)])
      button.setAttribute('aria-disabled', String(!there))
    }
    say(`${$('[data-heading]').textContent}. ${$('[data-since]').textContent}.`)
  }

  $('[data-days]').addEventListener('click', (event) => {
    const button = event.target.closest('[data-version]')
    if (!button) return
    show(all.find((version) => version.id === button.dataset.version))
    // Where the list stands under the text, the text has to come into view for the choice to show.
    const text = $('#versions-text')
    if (text.getBoundingClientRect().bottom < 80 || text.getBoundingClientRect().top < -80) text.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, { signal })

  root.addEventListener('click', (event) => {
    const step = event.target.closest('[data-step]')
    const next = step && all[all.indexOf(open) + Number(step.dataset.step)]
    if (next) show(next)
  }, { signal })

  $('[data-restore]').addEventListener('click', () => {
    from = open
    const version = { ...from, id: `restored-${++made}`, now: true, day: 'Today', time: 'Just now', who: 'Yi-ching Lin', face: 'yiching-lin', at: new Date().toISOString() }
    const runs = compare(all[0].text, version.text)
    const item = row(all[0]).closest('li').cloneNode(true)
    const button = item.querySelector('button')
    button.dataset.version = version.id
    button.querySelector('time').dateTime = version.at
    button.querySelector('time').textContent = version.time
    button.querySelector('.list-title').textContent = version.who
    button.querySelector('img').src = `/demo/people/${version.face}.webp`
    const change = button.querySelector('[data-size]')
    change.firstElementChild.textContent = size(runs)
    change.lastElementChild.textContent = said(runs).join(', ')
    row(all[0]).querySelector('[data-now]').textContent = ''
    row(all[0]).closest('ol').prepend(item)
    all = [version, ...all]
    show(version)
    $('[data-restored-words]').textContent = `The version of ${when(from)} is current again. The one it replaced is still in the list.`
    $('[data-restored]').hidden = false
    $('[data-undo]').focus()
    say($('[data-restored-words]').textContent)
  }, { signal })

  function undo() {
    row(all[0]).closest('li').remove()
    all = all.slice(1)
    row(all[0]).querySelector('[data-now]').textContent = ', current'
    $('[data-restored]').hidden = true
  }
  $('[data-undo]').addEventListener('click', () => {
    undo()
    show(from)
    $('[data-restore]').focus()
    say(`Undone. The version of ${when(all[0])} is current.`)
  }, { signal })

  show(open)
  say('')
  return () => {
    controller.abort()
    all = [...versions]
    days.innerHTML = arrived
    $('[data-restored]').hidden = true
    show(versions[2])
    say('')
  }
}
