import { cropper } from '@master/ui/behaviors/cropper.js'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Stands in for the server: whose a handle is, or nothing when it is free. */
const TAKEN = { pohan: 'Po-han Chen', misaki: 'Misaki Sato', seoyeon: 'Seo-yeon Kim', kenta: 'Kenta Nakamura' }
async function askServer(handle) {
  await pause(200)
  return TAKEN[handle]
}
const LARGEST = 5 * 1024 * 1024

/**
 * Profile: a form whose every change is drawn beside it, where others will meet it.
 *
 * The markup is the profile as the server has it. The script keeps that as `saved` and what the fields hold as
 * `draft`, draws the draft into the card and the comment, and counts how the two differ: that count is what the
 * status says and what enables Save changes and Discard.
 *
 * A photo is chosen from the device, framed in a circle and cut in the page with a canvas. A handle is checked a
 * moment after the last key, or at once when somebody saves before that; an answer to an older question is dropped.
 *
 * `check` receives a handle and answers whose it is, or nothing when it is free. `save` receives the draft and rejects
 * when it was not kept. Nothing is sent anywhere here. Returns the function that stops the example and gives back
 * what it holds.
 */
export function mount(root, { check = askServer, save = () => pause(600) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-profile-${name}]`)
  const form = find('form')
  const { name, handle, about } = form.elements
  const status = find('status')
  const buttons = [find('save'), find('discard')]
  const file = find('file')
  const hint = find('photo-hint')
  const guidance = hint.textContent
  const advice = find('handle-hint').textContent
  const ideas = [...root.querySelectorAll('[data-profile-idea]')]
  const dialog = find('crop')
  const holder = find('cropper')
  const template = dialog.querySelector('template')
  const urls = new Set()

  const read = () => ({ photo, name: name.value.trim(), handle: handle.value.trim(), about: about.value.trim() })
  let photo = root.querySelector('.avatar-image').getAttribute('src')
  let saved = read()
  let asked = 0
  let waiting
  let open = false
  let crop

  const initials = (words) => words.split(/\s+/).filter(Boolean).map((word) => word[0]).filter((_, at, all) => !at || at === all.length - 1).join('').toUpperCase()

  /** What others see, and how far it is from what is saved. */
  function draw() {
    const draft = read()
    for (const avatar of root.querySelectorAll('[data-profile-avatar]')) {
      const image = avatar.querySelector('.avatar-image')
      const fallback = avatar.querySelector('.avatar-fallback')
      image.hidden = !draft.photo
      if (draft.photo) image.src = draft.photo
      fallback.hidden = Boolean(draft.photo)
      fallback.textContent = initials(draft.name || saved.name)
    }
    for (const place of root.querySelectorAll('[data-profile-name]')) place.textContent = draft.name || 'Your name'
    // A handle that is not theirs is not drawn as theirs: the card keeps the one that is saved.
    find('handle').textContent = draft.handle && handle.getAttribute('aria-invalid') !== 'true' ? draft.handle : saved.handle
    find('about').textContent = draft.about
    find('about').hidden = !draft.about
    find('count').textContent = about.value.length
    find('remove').hidden = !draft.photo
    find('choose').textContent = draft.photo ? 'Change photo' : 'Add a photo'
    const changed = Object.keys(saved).filter((key) => saved[key] !== draft[key]).length
    for (const button of buttons) button.disabled = !changed
    const words = changed ? `${changed} ${changed === 1 ? 'change' : 'changes'} not saved yet.` : 'Everything is saved.'
    if (status.textContent !== words) status.textContent = words
  }

  /** What stands under the photo: what a file may be, or what is wrong with the one that was chosen. */
  function note(words, wrong = false) {
    hint.className = wrong ? 'field-error' : 'field-hint'
    hint.textContent = words
  }

  /** What stands under the handle: nothing, or a problem, with two that are free. */
  function judge(problem = '', suggestions = []) {
    handle.setAttribute('aria-invalid', String(Boolean(problem)))
    find('handle-error').textContent = problem
    find('ideas').hidden = !suggestions.length
    ideas.forEach((button, at) => { button.textContent = suggestions[at] ?? '' })
    draw()
  }

  /** A key was pressed: the last answer goes, and the question is asked when the typing stops. */
  function look() {
    clearTimeout(waiting)
    asked++
    judge()
    find('handle-hint').textContent = advice
    find('answer').textContent = ''
    open = handle.value.trim() !== saved.handle
    find('checking').hidden = !open
    if (open) waiting = setTimeout(ask, 500)
  }

  /** Whose the handle is. Without an answer the question stays open, and saving asks it again. */
  async function ask() {
    clearTimeout(waiting)
    const value = handle.value.trim()
    const question = ++asked
    const fits = /^[a-z0-9][a-z0-9-]{1,18}[a-z0-9]$/.test(value)
    let owner
    let failed = false
    try { owner = fits && await check(value) } catch { failed = true }
    if (signal.aborted || question !== asked) return
    find('checking').hidden = true
    if (failed) return void (find('handle-hint').textContent = 'It could not be checked now. Saving checks it again.')
    open = false
    const [first, last = ''] = name.value.toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g, '').split(/\s+/)
    if (!fits) judge('Use 3 to 20 lowercase letters, digits or hyphens.')
    else if (owner) judge(`@${value} belongs to ${owner}.`, [`${first}-${last || 'atlas'}`, `${last || 'the'}-${first}`])
    else find('handle-hint').textContent = `@${value} is free. @${saved.handle} leads to it for 30 days after you save.`
    find('answer').textContent = find('handle-error').textContent || `@${value} is free.`
  }

  form.addEventListener('input', (event) => {
    if (event.target === handle) look()
    else draw()
  }, { signal })

  for (const button of ideas) button.addEventListener('click', () => {
    handle.value = button.textContent
    handle.focus()
    look()
  }, { signal })

  /* The photo: chosen, framed, cut. */
  find('choose').addEventListener('click', () => file.click(), { signal })
  find('remove').addEventListener('click', () => {
    photo = ''
    note('Your initials stand in until you add another.')
    draw()
    find('choose').focus()
  }, { signal })

  file.addEventListener('change', async () => {
    const [chosen] = file.files
    file.value = ''
    if (!chosen) return
    if (!file.accept.split(',').includes(chosen.type)) return note(`${chosen.name} is not a JPG, a PNG or a WebP.`, true)
    if (chosen.size > LARGEST) return note(`${chosen.name} is ${Math.ceil(chosen.size / 1048576)} MB. A photo can be up to 5 MB.`, true)
    const url = URL.createObjectURL(chosen)
    urls.add(url)
    holder.replaceChildren(template.content.firstElementChild.cloneNode(true))
    const image = holder.querySelector('.cropper-image')
    image.src = url
    try { await image.decode() } catch { return note(`${chosen.name} could not be read as a picture.`, true) }
    const { naturalWidth: width, naturalHeight: height } = image
    image.width = width
    image.height = height
    const side = Math.min(width, height)
    crop?.()
    dialog.showModal()
    crop = cropper(holder.firstElementChild, { ratio: 1 })
    crop.value = { x: (width - side) / 2, y: (height - side) / 2, width: side, height: side }
  }, { signal })

  find('use').addEventListener('click', () => {
    const image = holder.querySelector('.cropper-image')
    const { x, y, width, height } = crop.value
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 })
    canvas.getContext('2d').drawImage(image, x, y, width, height, 0, 0, 256, 256)
    canvas.toBlob((blob) => {
      photo = URL.createObjectURL(blob)
      urls.add(photo)
      note(guidance)
      draw()
      dialog.close()
    }, 'image/webp', .9)
  }, { signal })
  dialog.addEventListener('close', () => {
    crop?.()
    crop = undefined
    find('choose').focus()
  }, { signal })

  /* Kept, or put back. */
  find('discard').addEventListener('click', () => {
    photo = saved.photo
    name.value = saved.name
    handle.value = saved.handle
    about.value = saved.about
    note(guidance)
    look()
    name.focus()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = find('save')
    if (button.disabled || button.getAttribute('aria-busy') === 'true' || !form.reportValidity()) return
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      // Somebody quick saves before the pause is over: the handle is asked about first.
      if (open) await ask()
      if (signal.aborted) return
      if (open) throw new Error('The handle could not be checked.')
      if (handle.getAttribute('aria-invalid') === 'true') return handle.focus()
      const draft = read()
      await save(draft)
      if (signal.aborted) return
      saved = draft
      look()
      status.textContent = 'Saved. Others see it now.'
      name.focus()
    } catch {
      if (!signal.aborted) status.textContent = 'Not saved. Your changes are still here, so try again.'
    } finally {
      button.removeAttribute('aria-busy')
      spinner.remove()
    }
  }, { signal })

  draw()

  return () => {
    controller.abort()
    clearTimeout(waiting)
    crop?.()
    dialog.close()
    for (const url of urls) URL.revokeObjectURL(url)
  }
}
