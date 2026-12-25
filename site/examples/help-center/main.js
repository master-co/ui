/**
 * The search of a help center, answered as the reader types from a short list this module holds. In a real
 * one the answers come from the server and this list goes; what the page does with them stays the same: they
 * take the place of the topics, their number is the heading, the words that matched are marked, and a search
 * that finds nothing leads to a person. An empty field brings the topics back.
 *
 * A question may be typed as it is asked. The words every question has are left out, the rest match the start
 * of a word whatever its ending, and the answers that hold the most of them are the ones shown.
 * Returns the function that stops it and puts the page back.
 */
const COMMON = new Set('a add an and are at be been by can could did do does find for from get got has have how i if in is it its me my need no not of on or our please should so that the their there they this to up us use want was we what when where which who why will with would you your'.split(' '))

const ANSWERS = [
  ['Builds and deployments', 'My build failed. Where do I look first?', 'The first line in red, and the step it belongs to. The lines after it are usually its echo.'],
  ['Builds and deployments', 'A build failed with “out of memory”', 'Raise the memory of the project, or find the step that asks for it in the trace.'],
  ['Builds and deployments', 'Build again without the cache', 'On a deployment, press Shift and R. The next build saves a new cache.'],
  ['Builds and deployments', 'Go back to an earlier deployment', 'Choose it and press Promote. Nothing is built again, so it takes a few seconds.'],
  ['Builds and deployments', 'Protect a preview with a password', 'For one address, or for every preview of a project.'],
  ['Domains', 'Point a domain at a project', 'Add one record where you bought the domain. It is seen within the hour, often sooner.'],
  ['Domains', 'My domain says “not secure”', 'The certificate is made once the record is seen. If it takes over a day, check for an old CAA record.'],
  ['Domains', 'Move a domain from another host', 'Keep the old record until the new address answers, and nobody notices the move.'],
  ['Teams and access', 'Invite someone to a team', 'Owners and admins can invite. A person who only views previews is free.'],
  ['Teams and access', 'What each role may do', 'Owners pay, admins manage people, members deploy, viewers read and comment.'],
  ['Teams and access', 'Sign in with your company’s account', 'Single sign-on (SSO) is part of Enterprise. Your administrator needs one address from us.'],
  ['Plans and invoices', 'Where are my invoices?', 'In the settings of the team, for its owners. Each can be sent to an accountant.'],
  ['Plans and invoices', 'Put a tax number on an invoice', 'Add it to the team once. It is on every invoice after that, and we can change an old one.'],
  ['Plans and invoices', 'What happens when I go over my plan', 'Nothing stops. We write to the owners, and the next month tells you what it would cost.'],
  ['Getting started', 'Connect a repository', 'Choose it from the list. The first deployment starts at once.'],
  ['Data and privacy', 'Where my data is kept', 'In the region you choose for the project. Copies for speed hold only what is public.'],
]

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = name => root.querySelector(`[data-help-${name}]`)
  const form = find('form')
  const query = form.elements.q
  const results = find('results')
  const browse = find('browse')
  const list = find('list')
  const none = find('none')
  const count = find('count')
  const status = find('status')
  const answer = find('answer')

  /** The words worth looking for, without the endings that differ between a question and its answer. */
  const wordsOf = term => (term.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])
    .filter(word => !COMMON.has(word))
    .map(word => word.replace(/^(.{4,}?)(?:ing|ed|ments?|s)$/u, '$1'))
  /** Finds every word of a text that begins with one of them. */
  const pattern = words => new RegExp(`(?<![\\p{L}\\p{N}])((?:${words.join('|')})[\\p{L}\\p{N}]*)`, 'giu')
  const holds = (text, word) => pattern([word]).test(text)

  /** The answers that hold the most of the words, a match in the title before one in the line or the topic. */
  const look = (words) => {
    const scored = ANSWERS.map((entry) => {
      const [topic, title, line] = entry
      const found = words.filter(word => holds(entry.join(' '), word))
      const weight = found.reduce((sum, word) => sum + (holds(title, word) ? 3 : holds(line, word) ? 2 : holds(topic, word) ? 1 : 0), 0)
      return { entry, found: found.length, weight }
    })
    const most = Math.max(...scored.map(({ found }) => found))
    return most ? scored.filter(({ found }) => found === most).sort((a, b) => b.weight - a.weight).map(({ entry }) => entry) : []
  }

  /** Writes a text with the words that matched marked. The text is set as text, never as markup. */
  const write = (element, text, words) => {
    element.replaceChildren(...text.split(pattern(words)).map((part, index) => {
      if (index % 2 === 0) return part
      const mark = document.createElement('mark')
      mark.className = 'mark'
      mark.textContent = part
      return mark
    }))
  }

  let pause
  const search = () => {
    const term = query.value.trim()
    const words = wordsOf(term)
    clearTimeout(pause)
    results.hidden = !words.length
    browse.hidden = words.length > 0
    if (!words.length) {
      status.textContent = ''
      return
    }
    const found = look(words)
    list.replaceChildren(...found.map((entry) => {
      const item = answer.content.cloneNode(true)
      for (const [index, part] of ['topic', 'title', 'line'].entries()) write(item.querySelector(`[data-${part}]`), entry[index], words)
      return item
    }))
    list.hidden = !found.length
    none.hidden = found.length > 0
    count.textContent = found.length ? `${found.length} ${found.length === 1 ? 'answer' : 'answers'} for “${term}”` : `Nothing yet for “${term}”`
    // The list follows every key; the number is said once, when the typing pauses.
    pause = setTimeout(() => { status.textContent = count.textContent }, 500)
  }

  query.addEventListener('input', search, { signal })

  // Enter goes to the first answer; the list is already there.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    list.querySelector('a')?.focus()
  }, { signal })

  for (const button of root.querySelectorAll('[data-help-try]')) {
    button.addEventListener('click', () => {
      query.value = button.textContent
      search()
      query.focus()
    }, { signal })
  }

  return () => {
    controller.abort()
    query.value = ''
    list.replaceChildren()
    search()
  }
}
