/**
 * Pictures from words, in rounds of four. A round shows its places at once and fills them as the pictures arrive;
 * choosing one makes the next round start from it, and every round stays in the list. An earlier round can be looked
 * at while the next one is drawn. No model is behind this page: a new round shows pictures of the site, and a
 * refined one closer cuts of the picture it started from.
 * Returns the function that stops it.
 */
import { closer, rounds, standIns } from './pictures.js'

const count = 4

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const composer = one('composer')
  const field = composer.elements.namedItem('words')
  const [cardPart, roundPart] = [one('pictures').querySelector('li').cloneNode(true), one('rounds').querySelector('li').cloneNode(true)]
  // A copy starts without a picture, or it would show the one it was copied from until its own has loaded.
  for (const part of [cardPart, roundPart]) part.querySelector('img').removeAttribute('src')
  const waiting = one('waiting').content.firstElementChild
  /** The row of each round. A row stays the same element, so the focus on it is not lost when a picture arrives. */
  const items = new Map()
  const urls = []
  const suggestion = field.value
  let shown = rounds[0]
  /** The round that is being drawn, and what stops it. */
  let work = null

  const chosen = () => shown.pictures[shown.chosen]
  const pictures = (number) => number === 1 ? '1 picture' : `${number} pictures`
  const say = (words) => { one('status').textContent = words }
  const now = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

  function place(index) {
    const picture = shown.pictures[index]
    if (!picture) {
      const item = waiting.cloneNode(true)
      item.querySelector('[data-waiting-name]').textContent = `Picture ${index + 1}: `
      return item
    }
    const item = cardPart.cloneNode(true)
    const [image, radio, link] = [item.querySelector('img'), item.querySelector('input'), item.querySelector('a')]
    image.src = link.href = picture.src
    image.alt = picture.alt
    image.id = `image-generation-${index + 1}`
    // The number says which one, and the picture itself says what is on it.
    for (const each of [radio, link]) each.setAttribute('aria-describedby', image.id)
    radio.value = index
    radio.checked = index === shown.chosen
    radio.setAttribute('aria-label', `Choose picture ${index + 1}`)
    link.download = `${shown.name}-${index + 1}.webp`
    link.setAttribute('aria-label', `Download picture ${index + 1}`)
    return item
  }

  function compose() {
    const from = chosen()
    one('none').checked = !from
    one('from').hidden = !from
    if (from) {
      one('from-picture').src = from.src
      one('from-label').textContent = `From picture ${shown.chosen + 1}`
    }
    field.placeholder = from ? 'What should change?' : 'Describe a picture'
    field.setAttribute('aria-label', field.placeholder)
    one('go').textContent = work ? 'Stop' : from ? `Refine picture ${shown.chosen + 1}` : `Create ${count} pictures`
  }

  function row(round) {
    const item = roundPart.cloneNode(true)
    item.firstElementChild.addEventListener('click', () => {
      // The words offered at the start are about the round that opens the page.
      if (field.value === suggestion && round !== shown) field.value = ''
      show(round)
    }, { signal })
    return item
  }

  function list() {
    for (const round of rounds) {
      if (!items.has(round)) items.set(round, row(round))
      const button = items.get(round).firstElementChild
      const cover = round.pictures[round.chosen ?? 0]
      const image = button.querySelector('img')
      if (cover) image.src = cover.src
      // Until its first picture is there, a round has an empty thumbnail of the same size.
      image.hidden = !cover
      button.querySelector('[data-empty]').hidden = Boolean(cover)
      const amount = work?.round === round ? `${round.pictures.length} of ${count} pictures` : pictures(round.pictures.length)
      button.querySelector('.list-title').textContent = round.words
      button.querySelector('.list-description').textContent = `${round.time} · ${amount}${round.from ? ` from picture ${round.from}` : ''}`
      if (round === shown) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    }
    const order = rounds.map(round => items.get(round))
    if (order.some((item, index) => item !== one('rounds').children[index]) || order.length !== one('rounds').children.length) one('rounds').replaceChildren(...order)
  }

  function show(round) {
    shown = round
    const busy = work?.round === round
    one('words').textContent = round.words
    one('pictures').replaceChildren(...Array.from({ length: busy ? count : round.pictures.length }, (_, index) => place(index)))
    one('pictures').ariaBusy = String(busy)
    say(busy ? round.pictures.length ? `${round.pictures.length} of ${count} pictures. The others are on their way.` : `Drawing ${count} pictures.` : `${round.note ?? `${pictures(round.pictures.length)}.`} Choose one to go on from it.`)
    list()
    compose()
  }

  const pause = (time, stopped) => new Promise((resolve) => {
    const timer = setTimeout(resolve, time)
    stopped.addEventListener('abort', () => { clearTimeout(timer); resolve() }, { once: true })
  })

  /** A closer cut of a picture, as a file of its own, so that it can be downloaded and refined again. */
  async function cut(picture, [x, y, size]) {
    const image = new Image()
    image.src = picture.src
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 900
    canvas.getContext('2d').drawImage(image, image.naturalWidth * x, image.naturalHeight * y, image.naturalWidth * size, image.naturalHeight * size, 0, 0, 1200, 900)
    const url = URL.createObjectURL(await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .9)))
    urls.push(url)
    return { ...picture, src: url, alt: `Closer: ${picture.alt.charAt(0).toLowerCase()}${picture.alt.slice(1)}`, cuts: undefined }
  }

  async function draw(words) {
    const from = chosen()
    const round = { name: from ? 'refined' : 'picture', words, time: now(), pictures: [], from: from && shown.chosen + 1 }
    if (!from) round.note = 'No model is behind this page, so these four stand in for yours.'
    else if (words !== suggestion) round.note = 'No model is behind this page, so closer cuts stand in for your change.'
    rounds.unshift(round)
    const controller = new AbortController()
    work = { round, controller }
    field.value = ''
    show(round)
    for (let index = 0; index < count; index += 1) {
      await pause(index ? 700 : 1400, controller.signal)
      const picture = from ? await cut(from, (from.cuts ?? closer)[index]) : standIns[index]
      if (controller.signal.aborted) return
      round.pictures.push(picture)
      list()
      if (shown !== round) continue
      one('pictures').children[index].replaceWith(place(index))
      say(`${index + 1} of ${count} pictures`)
    }
    work = null
    list()
    compose()
    if (shown !== round) return say(`The ${count} pictures for “${words}” are ready.`)
    one('pictures').ariaBusy = 'false'
    say(`${round.note ?? `Your ${count} pictures are ready.`} Choose one to go on from it.`)
  }

  function stop() {
    const { round, controller } = work
    controller.abort()
    work = null
    // What has arrived stays. A round that has nothing yet leaves the list, and its words go back into the field.
    if (round.pictures.length) {
      show(shown)
      return say(`Stopped. ${round.pictures.length} of ${count} pictures ${round.pictures.length === 1 ? 'is' : 'are'} kept.`)
    }
    rounds.splice(rounds.indexOf(round), 1)
    items.delete(round)
    if (!field.value) field.value = round.words
    show(shown === round ? rounds[0] : shown)
    say(`Stopped before the first picture.${field.value === round.words ? ' Your words are back in the field.' : ''}`)
  }

  composer.addEventListener('submit', (event) => {
    event.preventDefault()
    if (work) return stop()
    const words = field.value.trim()
    if (!words) return field.focus()
    draw(words)
  }, { signal })

  // Enter sends and Shift+Enter starts a line, except while an input method is still choosing its characters.
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    if (!work) composer.requestSubmit()
  }, { signal })

  one('pictures').addEventListener('change', (event) => {
    shown.chosen = Number(event.target.value)
    list()
    compose()
  }, { signal })
  // The picture is a larger target for the same choice.
  one('pictures').addEventListener('click', (event) => {
    if (event.target.matches('img')) event.target.closest('li').querySelector('input').click()
  }, { signal })

  one('from-remove').addEventListener('click', () => {
    delete shown.chosen
    if (field.value === suggestion) field.value = ''
    list()
    compose()
    field.focus()
  }, { signal })

  show(shown)
  return () => {
    controller.abort()
    work?.controller.abort()
    for (const url of urls) URL.revokeObjectURL(url)
  }
}
