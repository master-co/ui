/** The document as it is opened. An engine reads it once; after that the document is the engine's. */
export const guide = `
<p>You can move a live site to Atlas without anyone noticing. The old site answers until the DNS changes, and by then the new one is already running. Plan an hour of work, spread over two days.</p>
<h2>The day before</h2>
<p>Lower the TTL of your DNS records to 300 seconds. The TTL says how long others remember a record, so the next change reaches them in five minutes and not in an hour.</p>
<ul>
  <li><p>Write down the two records you have now. They are your way back.</p></li>
  <li><p>Check that you can sign in at your registrar.</p></li>
  <li><p>Leave the mail records alone.</p></li>
</ul>
<h2>Deploy before you switch</h2>
<p>Deploy the site and open its preview address. Click through it as a customer would: the front page, a search, an order. What is broken here is broken for you alone.</p>
<h3>Old addresses</h3>
<p>If pages have moved, put the redirects in <code>atlas.json</code>. Send each old address to the page that replaced it, and not to the front page.</p>
<h2>Switch</h2>
<ol>
  <li><p>Point the A and CNAME records at Atlas.</p></li>
  <li><p>Open the site over HTTPS, in a private window.</p></li>
  <li><p>Wait an hour before you change anything else.</p></li>
</ol>
<p>For about five minutes some readers get the old site and some the new one. Both work, so nobody sees an error.</p>
<h2>If something goes wrong</h2>
<p>Put the old records back. Everyone is on the old site again within five minutes.</p>
<h2>A day later</h2>
<p>Set the TTL back to 3,600 seconds, and cancel the old host at the end of the month.</p>
`

/** What each comment is about, as the words it was left on. A server would send positions instead. */
export const quotes = {
  misaki: '300 seconds',
  pohan: 'Click through it as a customer would',
  kenta: 'cancel the old host at the end of the month',
}

/** Where Kenta's caret stands: after these words. */
export const caretAfter = 'If pages have moved,'
