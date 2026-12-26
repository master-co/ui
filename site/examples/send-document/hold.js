/**
 * Holds something that cannot be taken back once it is done, such as an email, for a few seconds. `tick` is given the
 * seconds that are left, `done` runs when they are over. Returns the function that stops it before that.
 *
 * An application holds the message on the server and stops it with a request, so a closed page still sends it.
 */
export function hold({ seconds, tick, done }) {
  const end = Date.now() + seconds * 1000
  tick(seconds)
  const timer = setInterval(() => {
    const left = Math.ceil((end - Date.now()) / 1000)
    if (left > 0) return tick(left)
    clearInterval(timer)
    done()
  }, 250)
  return () => clearInterval(timer)
}
