/**
 * A public profile that answers its two controls in place. Follow says its state in its word, "Follow" or
 * "Following", so it has no `aria-pressed` that would say it a second time, and the number of followers moves by
 * the one who pressed. A bookmark keeps its name and has `aria-pressed`; it moves the work's own count and fills
 * its icon. Each change is said once in the status line. Nothing leaves the page: in an application the change is
 * sent, and put back with the reason when it is refused.
 * Returns the function that stops it and puts the markup back.
 */
const read = element => Number(element.textContent.replaceAll(',', ''))
const write = (element, value) => { element.textContent = value.toLocaleString('en') }

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const status = root.querySelector('[data-profile-status]')
  const follow = root.querySelector('[data-profile-follow]')
  const followers = root.querySelector('[data-profile-followers]')
  const name = root.querySelector('h1').textContent
  const pressed = button => button.getAttribute('aria-pressed') === 'true'

  let following = false
  const setFollow = (on) => {
    if (on === following) return
    following = on
    follow.querySelector('[data-profile-word]').textContent = on ? 'Following' : 'Follow'
    follow.querySelector('[data-profile-check]').toggleAttribute('hidden', !on)
    follow.classList.toggle('btn-primary', !on)
    write(followers, read(followers) + (on ? 1 : -1))
  }
  follow.addEventListener('click', () => {
    setFollow(!following)
    status.textContent = `${following ? 'You follow' : 'You no longer follow'} ${name}. ${followers.textContent} followers.`
  }, { signal })

  const saves = [...root.querySelectorAll('[data-profile-save]')]
  const setSave = (button, on) => {
    if (on === pressed(button)) return
    button.setAttribute('aria-pressed', String(on))
    button.querySelector('.icon').setAttribute('fill', on ? 'currentColor' : 'none')
    const count = button.closest('.card').querySelector('[data-profile-saved]')
    write(count, read(count) + (on ? 1 : -1))
  }
  for (const button of saves) {
    button.addEventListener('click', () => {
      setSave(button, !pressed(button))
      const work = button.closest('.card').querySelector('h3').textContent
      status.textContent = pressed(button) ? `${work} is in your saved works.` : `${work} is no longer saved.`
    }, { signal })
  }

  return () => {
    controller.abort()
    setFollow(false)
    for (const button of saves) setSave(button, false)
    status.textContent = ''
  }
}
