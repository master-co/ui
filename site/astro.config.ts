import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import masterSite from '@master/internal-site/astro'
import { generateStaticSocialImages } from '@master/internal-site/build/static-social.ts'
import { locales } from '@master/internal-site/common/locales.js'
import site from './site.config'
import { stabilizeIslandIdsIn } from './scripts/stable-island-ids.mjs'
import { sharePreviewAssetsIn } from './scripts/preview-assets.mjs'
import { compactCodeMarkupIn } from './scripts/code-markup.mjs'
import { deliverCodeIn } from './scripts/code-delivery.mjs'
import { addSpeculationRulesIn } from './scripts/speculation-rules.mjs'
import { writeSeoIn } from './scripts/seo.mjs'

const outDir = './out'

Object.assign(process.env, {
  PUBLIC_PROJECT: 'Master UI',
  PUBLIC_URL: site.origin,
  PUBLIC_IMAGE_TRANSFORMATIONS: 'false'
})

export default defineConfig({
  outDir,
  vite: { resolve: { alias: { '../../public/brand/v2/logo/mark/master-mark-small-on-dark.svg': fileURLToPath(new URL('./assets/brand/master-mark-small-on-dark.svg', import.meta.url)) } } },
  server: { port: 3300 },
  devToolbar: { enabled: false },
  integrations: [
    // Deliver the previews' shared stylesheet and large scripts as files, once, instead of inside every preview.
    // It comes before the shell, whose own pass over the built site holds every page in memory at once: with the
    // behaviors bundle still inside each preview's `srcdoc` and `props`, the pages came to 2 GB and the build ran
    // out of heap. The two passes touch different parts of a page, so their order changes no byte of the output.
    { name: 'ui-preview-assets', hooks: { 'astro:build:done': ({ dir }) => sharePreviewAssetsIn(fileURLToPath(dir)) } },
    // Drop the editor marks Master CSS's highlighter writes around every class in a code block; no page reads them.
    // It comes before the code is delivered, so the highlighting a page loads later is compacted as well.
    { name: 'ui-code-markup', hooks: { 'astro:build:done': ({ dir }) => compactCodeMarkupIn(fileURLToPath(dir)) } },
    // Deliver the framework editions of a component's code, and all of a page's, as text that its highlighting
    // replaces once a reader shows it, so a page of large previews stays under the HTML crawl budget.
    { name: 'ui-code-delivery', hooks: { 'astro:build:done': ({ dir }) => deliverCodeIn(fileURLToPath(dir)) } },
    masterSite(site),
    {
      name: 'ui-preview-output',
      hooks: {
        'astro:config:setup': ({ config, updateConfig }) => {
          const id = 'virtual:master-ui/preview-output'
          updateConfig({ vite: { plugins: [{
            name: 'ui-preview-output',
            resolveId: source => source === id ? '\0' + id : undefined,
            load: source => source === '\0' + id ? `export default ${JSON.stringify(config.outDir.href)}` : undefined
          }] } })
        }
      }
    },
    { name: 'ui-speculation-rules', hooks: { 'astro:build:done': ({ dir }) => addSpeculationRulesIn(fileURLToPath(dir)) } },
    // Draw each page's social card into `/og/` in place of the shell's `/api/og-image` link, which a static site cannot
    // answer; then complete the Open Graph tags and write the sitemap and the robots.txt that names it.
    { name: 'ui-seo', hooks: { 'astro:build:done': async ({ dir }) => {
      const outDir = fileURLToPath(dir)
      await generateStaticSocialImages({
        siteDir: fileURLToPath(new URL('.', import.meta.url)),
        outDir,
        origin: site.origin,
        logo: new URL('./assets/brand/logo/master-ui/master-ui-horizontal-on-light.png', import.meta.url),
        locales
      })
      await writeSeoIn(outDir, site.origin)
    } } },
    // The delivered site is rebuilt by Cloudflare Pages in another directory and must match the verified build byte for byte.
    { name: 'ui-stable-island-ids', hooks: { 'astro:build:done': ({ dir }) => stabilizeIslandIdsIn(fileURLToPath(dir)) } }
  ]
})
