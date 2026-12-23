import { uploads } from './uploads.js'

/** Uploads as the page sees them: the files that arrive, the names that are taken, the drop on the whole region and the one toast. */
export function receive(app) {
  const { root, signal, page, view, the, store, draw, template, later, pictures, main, title, state, nodes } = app

  /** One toast for the uploads that are running: busy until they end, then it says how they ended, once. */
  let report
  function reporting() {
    const running = [...queue.all.values()].filter((upload) => upload.state === 'running').length
    if (!report?.isConnected || !report.open) {
      report = template('pending').firstElementChild.cloneNode(true)
      const heading = report.querySelector('.toast-title')
      heading.id = `files-toast-${++app.toasts}`
      report.setAttribute('aria-labelledby', heading.id)
      the('toasts').append(report)
    }
    if (report.hasAttribute('aria-busy')) {
      report.querySelector('.toast-title').textContent = `Uploading ${app.count(running, 'file')}`
      report.querySelector('.toast-description').textContent = 'Each one shows how far it is in the list.'
    }
  }
  const forget = (id) => { for (const form of ['row', 'tile']) nodes[form].delete(id); app.list() }

  const queue = uploads(view, {
    progress: (upload) => { for (const form of ['row', 'tile']) if (nodes[form].get(upload.id)?.isConnected) draw.progress(nodes[form].get(upload.id), upload) },
    failed: (upload) => { for (const form of ['row', 'tile']) if (nodes[form].get(upload.id)?.isConnected) draw.progress(nodes[form].get(upload.id), upload) },
    done(upload) {
      // The file that this one replaces leaves as the new one arrives, so the name is never missing from the list.
      if (upload.replaces) {
        const freed = [store.get(upload.replaces), ...store.inside(upload.replaces)].reduce((sum, item) => sum + (item?.size ?? 0), 0)
        state.used -= freed
        store.remove(upload.replaces)
      }
      const picture = upload.file.type?.startsWith('image/') ? view.URL.createObjectURL(upload.file) : undefined
      if (picture) pictures.add(picture)
      const item = store.add({ name: upload.name, parent: upload.folder, size: upload.size, ...(picture && { src: picture }) })
      state.used += upload.size
      const held = ['row', 'tile'].some((form) => nodes[form].get(upload.id)?.contains(page.activeElement))
      for (const form of ['row', 'tile']) nodes[form].delete(upload.id)
      app.render()
      if (held) app.nameOf(item.id)?.focus()
    },
    idle({ done, failed }) {
      const words = done ? `${app.count(done, 'file')} uploaded` : 'No file was uploaded'
      const more = failed ? `${app.count(failed, 'upload')} failed. Retry ${failed === 1 ? 'it' : 'them'} in the list.` : ''
      if (!report?.isConnected || !report.open) return app.notify({ title: words, description: more })
      // The same toast says how it ended: its icon, its words and its clock change, and it is no longer busy.
      const [check, warning] = report.querySelector('template').content.children
      report.querySelector('.toast-icon').replaceWith((failed ? warning : check).cloneNode(true))
      report.querySelector('.toast-title').textContent = words
      report.querySelector('.toast-description').textContent = more
      report.classList.add(failed ? 'toast-warning' : 'toast-success', 'toast-timed')
      report.removeAttribute('aria-busy')
      report = null
    },
  })

  /** Ask what to do with a file whose name is taken; the answer is the button that closed the dialog. */
  function asks(name, folder) {
    const dialog = the('taken')
    page.getElementById('files-taken-description').textContent = `${store.get(folder).name} already holds “${name}”. Replace puts the new file in its place, Keep both adds a number to the new one's name, and Skip leaves this file out.`
    return new Promise((resolve) => {
      let answer = 'skip'
      const answered = new AbortController()
      for (const button of dialog.querySelectorAll('button')) {
        button.addEventListener('click', () => {
          answer = button.value
          dialog.close()
        }, { signal: answered.signal })
      }
      // Esc closes an alert dialog as its safe answer does: the file is left out.
      dialog.addEventListener('close', () => {
        answered.abort()
        resolve(answer)
      }, { once: true })
      dialog.showModal()
    })
  }

  /** Take files into a folder, one question at a time for the names that are taken. Of two or more, the last fails once. */
  async function receive(files, folder) {
    const batch = []
    for (const file of files) {
      let { name } = file
      let replaces
      const taken = store.children(folder).find((item) => item.name.toLowerCase() === name.toLowerCase())
      if (taken) {
        const answer = await asks(name, folder)
        if (answer === 'skip') continue
        if (answer === 'replace') replaces = taken.id
        else name = store.free(name, folder)
      }
      batch.push({ file, name, replaces })
    }
    batch.forEach(({ file, name, replaces }, index) => queue.add(file, { name, folder, replaces, fails: batch.length > 1 && index === batch.length - 1 }))
    if (!batch.length) return
    reporting()
    app.list()
  }

  the('picker').addEventListener('change', (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    receive(files, app.target())
  }, { signal })

  // A folder arrives as its files, each with the path it had: the folders on the way are made first.
  the('folder-picker').addEventListener('change', async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    const made = new Map()
    for (const file of files) {
      let folder = app.target()
      const steps = (file.webkitRelativePath || file.name).split('/').slice(0, -1)
      for (const [index, name] of steps.entries()) {
        const key = steps.slice(0, index + 1).join('/')
        if (!made.has(key)) {
          const item = store.add({ name: store.free(name, folder), parent: folder, folder: true })
          app.plant(item)
          made.set(key, item.id)
        }
        folder = made.get(key)
      }
      queue.add(file, { folder })
    }
    if (!files.length) return
    reporting()
    app.render()
  }, { signal })

  // The drop state of the whole region: while files are dragged over it, the dropzone that lies over the
  // region shows, in the faces its page gives a zone that is dragged over. Enters and leaves are counted,
  // since each child sends its own. The files land in the zone's input, which says change as a picker does.
  const zone = the('drop')
  let depth = 0
  const withFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files')
  main.addEventListener('dragenter', (event) => {
    if (!withFiles(event)) return
    depth++
    zone.hidden = false
  }, { signal })
  main.addEventListener('dragleave', (event) => {
    if (!withFiles(event)) return
    depth = Math.max(0, depth - 1)
    if (!depth) zone.hidden = true
  }, { signal })
  for (const type of ['drop', 'dragend']) {
    main.addEventListener(type, () => {
      depth = 0
      later(() => { zone.hidden = true }, 0)
    }, { signal })
  }

  // A dialog gives focus back to what had it. A menu whose item opened the dialog gives it to the menu's opener;
  // a dialog that a key, the details or a wait opened has no menu to do that, and where a click focused no
  // button, as in WebKit, what had focus was the page or the region the press landed in. Focus then goes to the
  // control the reader pressed, or to the item, or to the heading.
  for (const dialog of root.querySelectorAll('dialog:not(.toast)')) {
    dialog.addEventListener('close', () => later(() => {
      if (!app.lost()) return
      ;(app.opener?.isConnected ? app.opener : app.nameOf(app.chosen[0]) ?? title).focus()
    }, 0), { signal })
  }

  Object.assign(app, { forget, queue, asks })
}
