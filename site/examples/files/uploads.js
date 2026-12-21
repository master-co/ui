/**
 * Uploads as a page follows them: each file is waiting, on its way, failed or done. Nothing is sent here. A
 * timer stands where an application's requests are, and reports what the `progress`, `load` and `error`
 * events of an upload report, so the page that listens is the page an application keeps.
 */
export function uploads(view, { progress, done, failed, idle }) {
  /** @type {Map<string, any>} */
  const all = new Map()
  let made = 0
  /** What the batch that is running has finished and lost so far, said once when nothing is left running. */
  let batch = { done: 0, failed: 0 }

  const running = () => [...all.values()].some((upload) => upload.state === 'running')

  function settle() {
    if (running()) return
    const ended = batch
    batch = { done: 0, failed: 0 }
    if (ended.done || ended.failed) idle(ended)
  }

  function send(upload) {
    upload.state = 'running'
    // A file takes between one and five seconds, by its size, as it would on a quick connection.
    const each = upload.size / Math.min(50, Math.max(12, upload.size / 4e5))
    upload.timer = view.setInterval(() => {
      upload.loaded = Math.min(upload.size, upload.loaded + each)
      if (upload.fails && upload.loaded / upload.size > 0.62) {
        view.clearInterval(upload.timer)
        Object.assign(upload, { fails: false, state: 'failed', reason: 'The connection dropped' })
        batch.failed++
        failed(upload)
        return settle()
      }
      if (upload.loaded < upload.size) return progress(upload)
      view.clearInterval(upload.timer)
      all.delete(upload.id)
      batch.done++
      done(upload)
      settle()
    }, 100)
    progress(upload)
  }

  /** Start a file on its way to a folder. `fails` makes this one stop partway, once. */
  function add(file, fields) {
    const upload = { id: `upload-${++made}`, file, name: file.name, size: Math.max(1, file.size), loaded: 0, fails: false, ...fields }
    all.set(upload.id, upload)
    send(upload)
    return upload
  }

  /** Try a failed upload again, from where it stopped. */
  function retry(id) {
    const upload = all.get(id)
    if (upload?.state === 'failed') send(upload)
  }

  function cancel(id) {
    const upload = all.get(id)
    if (!upload) return
    view.clearInterval(upload.timer)
    all.delete(id)
    settle()
  }

  function stop() {
    for (const upload of all.values()) view.clearInterval(upload.timer)
    all.clear()
  }

  return { all, add, retry, cancel, stop, running }
}
