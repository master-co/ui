// Preserve existing locale URLs for saved links and crawlers.
import { copyFile } from 'node:fs/promises'

const card = new URL('../public/brand/master-ui-og-dark.png', import.meta.url)
for (const locale of ['', '.tw', '.cn', '.ja', '.ko']) {
  await copyFile(card, new URL(`master-ui-og${locale}.png`, card))
}
