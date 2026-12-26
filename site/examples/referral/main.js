import { copy } from '@master/ui/behaviors/copy.js'

/**
 * A link of one's own, and where each friend who came with it stands. The page is complete as it arrives: the script
 * copies the link, and shows a button for the device's own share sheet where there is one.
 *
 * `share` receives `{ title, text, url }`, and is `navigator.share` unless another is given. Returns the function that
 * stops the example and puts the page back as it arrived.
 */
export function mount(root, { share = globalThis.navigator?.share?.bind(navigator) } = {}) {
  const controller = new AbortController()
  const link = root.querySelector('#referral-link')
  const button = root.querySelector('[data-referral-share]')
  const stopCopy = copy(root.querySelector('[data-referral-copy]'), { refused: 'Not copied. The link is selected: press Ctrl+C, or Command+C on a Mac.' })

  button.hidden = !share
  button.addEventListener('click', () => {
    // Closing the share sheet rejects too, and there is nothing to say about it.
    Promise.resolve(share({
      title: 'Cairn',
      text: 'With this link you get $20 off a first order of $80 or more at Cairn, and I get $20 when you have kept it for 30 days.',
      url: link.textContent
    })).catch(() => {})
  }, { signal: controller.signal })

  return () => {
    controller.abort()
    stopCopy?.()
    button.hidden = true
  }
}
