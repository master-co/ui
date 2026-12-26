import { late, poll as given } from './poll.js'
import { best, clock, day, names, verdict, who, word } from './slots.js'

const after = (time, value) => new Promise((resolve) => { setTimeout(resolve, time, value) })
const short = (moment, zone) => `${day(moment, zone).replace(/^(\w{3})\w*(\W\d+\W\w{3})\w*/, '$1$2')}, ${clock(moment, zone)}`

/**
 * A poll for the time of a meeting, seen by the person who asked for it.
 *
 * The sentence at the top is about the time that is chosen in the table, and until somebody chooses one, about the
 * best. It names everybody who has not said yes, so it can be checked against the row. The primary button is what
 * brings the poll further: a reminder while somebody who is needed has not answered, and then setting the time.
 *
 * `poll` has the people and the times, `zone` is the reader's own time zone, `answer` receives a time and the reader's
 * answer, `remind` receives a person and resolves to their answers once there are any, and `close` receives the time
 * that was chosen. `answer` and `close` reject when nothing arrived, and `close` with `{ taken: name }` when somebody
 * lost the time since. Returns the function that stops the example and puts the poll back as it arrived.
 */
export function mount(root, { poll = given, zone = 'Asia/Taipei', answer = () => after(200), remind = () => after(1600, late), close = () => after(300) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-${name}]`)
  const people = poll.people
  const slots = poll.slots.map((slot) => ({ ...slot, answers: { ...slot.answers } }))
  const rows = new Map(slots.map((slot) => [slot, root.querySelector(`[data-slot="${slot.id}"]`)]))
  const marks = Object.fromEntries([...find('marks').content.children].map((mark) => [mark.dataset.mark, mark.firstElementChild]))
  const dialog = root.querySelector('dialog')
  /** The time somebody pressed. Without one the best is chosen, and stays chosen as answers arrive. */
  let picked = null
  let closed = null
  const reminded = new Set()

  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }
  const say = (words) => { find('status').textContent = words }
  const chosen = () => closed ?? (picked && !picked.taken ? picked : best(slots, people))
  const until = (moment) => new Date(new Date(moment).getTime() + poll.minutes * 6e4)
  /** Somebody who is needed for a meeting and has not answered this time. */
  const waiting = (slot) => who(slot, people, '').find((person) => person.needed && person.id !== 'you')
  /** A clock beside the reader's, where somebody in the poll has another. */
  const elsewhere = (slot) => [...new Set(people.map((person) => person.zone))].filter((other) => clock(slot.start, other) !== clock(slot.start, zone)).map((other) => `${clock(slot.start, other)} in ${other.split('/').at(-1).replace('_', ' ')}`).join(', ')

  function drawRow(slot, top) {
    const row = rows.get(slot), when = row.querySelector('[data-when]'), text = short(slot.start, zone)
    if (slot.taken) {
      if (!when.querySelector('s')) when.replaceChildren(document.createElement('s'))
      put(when.firstElementChild, text)
      const mine = row.querySelector('[data-mine]')
      if (mine.querySelector('input')) {
        for (const cell of row.querySelectorAll('[data-of]')) cell.remove()
        mine.setAttribute('aria-colspan', people.length)
        mine.classList.replace('(--table-span:1)@container(--2xl)', '(--table-span:6)@container(--2xl)')
        mine.replaceChildren(Object.assign(document.createElement('span'), { className: 'fg-text-muted' }))
      }
      put(mine.firstElementChild, `Taken since. ${slot.taken} has another meeting now.`)
    } else {
      const link = when.querySelector('button')
      put(link, text)
      if (slot === chosen()) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
      link.disabled = Boolean(closed)
      row.querySelector('[data-best]').hidden = slot !== top || Boolean(closed)
      row.querySelector('[role=radiogroup]').setAttribute('aria-label', `Your answer for ${text}`)
      for (const radio of row.querySelectorAll('input')) {
        radio.checked = radio.value === slot.answers.you
        radio.disabled = Boolean(closed)
      }
    }
    put(row.querySelector('[data-there]'), elsewhere(slot))
    for (const cell of row.querySelectorAll('[data-of]')) {
      const mark = marks[slot.answers[cell.dataset.of] ?? '']
      if (!cell.firstElementChild.isEqualNode(mark)) cell.replaceChildren(mark.cloneNode(true))
    }
  }

  function draw() {
    const slot = chosen(), top = best(slots, people)
    for (const each of slots) drawRow(each, top)
    const wait = waiting(slot), asked = wait && reminded.has(wait)
    const { title, rest } = verdict(slot, people, zone)
    const maybe = who(slot, people, 'maybe').filter((person) => person.id !== 'you').map((person) => person.name)
    put(find('title'), closed ? `Set for ${day(slot.start, zone)} at ${clock(slot.start, zone)}.` : title)
    put(find('rest'), closed ? `The invitations are out.${maybe.length ? ` ${names(maybe)} ${maybe.length > 1 ? 'were' : 'was'} asked once more.` : ''}` : rest + (asked ? ' The reminder is out.' : ''))
    find('set').hidden = Boolean(closed)
    find('remind').hidden = Boolean(closed) || !wait || asked
    find('reopen').hidden = !closed
    if (wait) put(find('remind'), `Remind ${wait.name}`)
    find('set').classList.toggle('btn-primary', !wait || asked)
    find('zone').value = zone
    root.querySelector('table').classList.toggle('table-interactive', !closed)
    return closed ? `${find('title').textContent} ${find('rest').textContent}` : `${title} ${rest}`
  }

  /** Words that go before the ones about the time, until the next change. */
  function note(words) {
    const now = draw()
    put(find('rest'), `${words} ${find('rest').textContent}`)
    say(`${words} ${now}`)
  }

  /** What goes out when the chosen time is set, one line for each thing somebody will receive. */
  function drawOut() {
    const slot = chosen()
    const at = (where) => `${clock(slot.start, where)} to\u00a0${clock(until(slot.start), where)}`
    const zones = [...new Set(people.map((person) => person.zone))].sort((a, b) => (b === zone) - (a === zone))
    const other = slots.filter((each) => each !== slot && !each.taken).length
    const named = (list) => names(list.map((person) => person.id === 'you' ? 'you' : person.name).sort((a, b) => (b === 'you') - (a === 'you')))
    const lines = [[`An invitation for ${word(people.length)} calendars`, zones.map((where) => `${at(where)}${where === zone ? '' : ` in ${where.split('/').at(-1)}`} for ${named(people.filter((person) => person.zone === where))}`).join('\n')]]
    const to = (answer) => who(slot, people, answer).filter((person) => person.id !== 'you')
    if (to('maybe').length) lines.push([`A question to ${named(to('maybe'))}`, '“You said if need be. Can you come?”'])
    if (to('no').length) lines.push([`A note to ${named(to('no'))}`, '“We could not find a time for everybody. You will get the notes.”'])
    if (to('').length) lines.push([`A note to ${named(to(''))}`, '“The time is set. Please say whether you can come.”'])
    if (other) lines.push([`The other ${word(other)} ${other > 1 ? 'times are' : 'time is'} free again`, `${other > 1 ? 'They were' : 'It was'} held for those who said yes.`])
    put(find('ask'), `Set ${day(slot.start, zone)} at ${clock(slot.start, zone)}?`)
    find('out').replaceChildren(...lines.map(([title, text]) => {
      const line = find('line').content.querySelector('li').cloneNode(true)
      line.querySelector('.list-title').textContent = title
      line.querySelector('.list-description').textContent = text
      return line
    }))
  }

  root.addEventListener('click', async ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    if (button.matches('[data-pick]')) {
      picked = slots.find((slot) => rows.get(slot).contains(button))
      say(draw())
    } else if (button === find('remind')) {
      const person = waiting(chosen())
      reminded.add(person)
      draw()
      find('set').focus()
      say(`The reminder to ${person.name} is out.`)
      const answers = await remind(person).catch(() => null)
      if (signal.aborted || closed) return
      if (!answers) {
        reminded.delete(person)
        return note(`The reminder to ${person.name} did not go out. Try again.`)
      }
      for (const slot of slots) if (answers[slot.id]) slot.answers[person.id] = answers[slot.id]
      say(`${person.name} has answered. ${draw()}`)
    } else if (button === find('set')) {
      drawOut()
      dialog.showModal()
    } else if (button === find('send')) {
      const slot = chosen()
      closed = slot
      dialog.close()
      draw()
      find('title').focus()
      say(find('rest').textContent)
      const problem = await close(slot).then(() => null, (error) => error ?? {})
      if (signal.aborted || closed !== slot || !problem) return
      closed = null
      if (problem.taken) slot.taken = problem.taken
      note(problem.taken ? `${problem.taken} has another meeting at that time now.` : 'Nothing was sent. Check your connection and try again.')
    } else if (button === find('reopen')) {
      closed = null
      note('The invitations are taken back.')
      find('set').focus()
    }
  }, { signal })

  root.addEventListener('change', async ({ target }) => {
    if (target === find('zone')) {
      zone = target.value
      return draw()
    }
    if (!target.matches('.segmented-input')) return
    const slot = slots.find((each) => rows.get(each).contains(target)), before = slot.answers.you
    slot.answers.you = target.value
    say(draw())
    const sent = await answer(slot, target.value).then(() => true, () => false)
    if (sent || signal.aborted || slot.answers.you !== target.value) return
    slot.answers.you = before
    note('Your answer was not saved. Check your connection and try again.')
  }, { signal })

  draw()

  return () => {
    controller.abort()
    if (dialog.open) dialog.close()
    root.innerHTML = arrived
  }
}
