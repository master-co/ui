# Master UI documentation site

The site uses `@master/ui: workspace:*` because it documents and validates the package released from the same repository. Isolated previews, source panels and generated contracts/registry entries must all read that one source tree. Other Master repositories consume an exact published UI version; the UI site's own workspace dependency is the explicit exception.

`prepare-site` rejects a second UI instance resolved by the shared shell. For each new release, `scripts/verify-package.mjs @master/ui@<version>` installs the registry package, compares its complete authored source inventory and bytes with `packages/ui`, and verifies npm signatures and provenance. Generated `dist` and injected version metadata are checked through package installation rather than the source comparison. Deployment waits for registry verification; a site-only deployment keeps the released package sources unchanged.

The shared site and skill packages remain exact registry dependencies. Update them only after their versions are published and validated, then run the normal build and browser checks. Do not replace a dependency with a sibling checkout or an unpublished archive in a committed manifest.

Preview source listings use Cloudflare's [scoped `email_off` comments](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/) so example emails stay intact in server HTML and copied code. Keep these comments around the source renderer. Do not replace them with `Cache-Control: no-transform`, which also disables HTML compression. Hosted acceptance reports raw byte matches separately from responses where Cloudflare consumes exactly these two protocol comments; the latter must equal the artifact with only those comments removed. No other response rewriting is accepted.

## Delivery

The site is a [Cloudflare Worker with static assets](https://developers.cloudflare.com/workers/static-assets/), `master-ui`, configured by `wrangler.jsonc` at the repository root. The release workflow uploads the exact output it built and verified; Cloudflare builds nothing. The Worker's script, `site/worker.js`, answers one retired path; everything else is a static asset, with `site/public/_headers` and `_redirects` applied and the nearest `404.html` for a missing page.

1. After a push to `main` releases `@master/ui` and the registry serves it, or after a push that releases nothing, the `deploy-site` job of `.github/workflows/release.yml` plans the delivery (`node scripts/site-release.mjs plan`). A release delivers with its own version; any other push delivers with the newest release's version, so the header always shows a version users can install. A pending release that failed to publish holds the site until it ships.
2. The job requires the release tag and the version npm serves (`preflight`), takes the output CI built and verified for this commit and version, or builds the exact commit with `PUBLIC_VERSION` when there is none (a release always builds, since its version is new), writes `site-release.json`, the public identity of the build (`identity`), runs `test:site-hosting` (which serves the output with the Worker under `wrangler dev`) and `test:site` (Chromium) on those final bytes, and records the size and SHA-256 of every output file (`manifest`).
3. `deliver` attaches the manifest to the release as `site-main-<commit>.manifest.json`, never replacing an existing one. It uploads the output as a new version of the Worker (`wrangler versions upload`), which serves no traffic yet, and reads `site-release.json` from that version's own Version URL, `https://<version>-master-ui.<subdomain>`, which must answer `X-Robots-Tag: noindex`. Only then does it send all of the Worker's traffic to that version (`wrangler versions deploy`) and read the deployment back. In `production` mode it then waits for `https://ui.master.co` to serve the same identity. `release-artifacts/site-delivery.json`, kept as a workflow artifact, records every external write and its outcome; read it before retrying a failed delivery.

The Cloudflare token is the only credential the job holds, in the one step that uploads, and it lives in the `site` environment, which only `main` may deploy from.

| GitHub setting | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN`, a secret of the `site` environment | An account API token with Account › Workers Scripts › Edit and Account › Account Settings › Read, for this account only |
| `CLOUDFLARE_ACCOUNT_ID`, a repository variable | The account's id |
| `CLOUDFLARE_WORKER`, a repository variable | `master-ui`, the `name` in `wrangler.jsonc` |
| `CLOUDFLARE_WORKERS_SUBDOMAIN`, a repository variable | The account's actual `<name>.workers.dev` subdomain, without scheme or path |
| `CLOUDFLARE_DELIVERY_MODE`, a repository variable | `bootstrap` until ui.master.co is the Worker's custom domain, then `production` |

Until the variables exist, `deploy-site` delivers nothing and says so in a notice. `wrangler versions upload` cannot create a Worker: the first version is a `wrangler deploy` by an operator, and so is any change to the Worker's triggers. `routes` in `wrangler.jsonc` makes ui.master.co the Worker's custom domain when `wrangler deploy` or `wrangler triggers deploy` runs; outside a terminal, Wrangler replaces a DNS record that conflicts without asking, so run either only to change the domain on purpose. Version deliveries never touch the domain.

Start with `bootstrap`: the delivery is verified at its Version URL only. Once ui.master.co serves the Worker, prove it from the retained manifest with `node scripts/site-release.mjs canonical <site.manifest.json>` and switch the variable to `production`, after which every delivery also waits for the canonical origin.

Rerun the failed `deploy-site` job to retry: an existing manifest with the same bytes is verified, not written again, and the retry uploads and verifies a version of its own before it serves; until a version is deployed, the previous one keeps serving. Roll back with `wrangler rollback` or the dashboard's Deployments tab. Never replace a manifest, and never move a version tag to get a site deployed.

Until 2.5.0 the site was delivered through Cloudflare Pages' Git integration, which rebuilt the `pages-stable` branch; that build outgrew Pages' time limit. The `pages-stable` branch and the Pages project are no longer used.

## Crawling and portable documentation

The HTML canonical URLs are listed in `/sitemap.xml`. Each page identifies its language’s `llms.txt` with `rel="describedby"`. Documents also advertise the matching Markdown edition with `rel="alternate" type="text/markdown"`. The root index links to all language editions and to the contracts, schema, tokens and registry. An article link opens the HTML section when that section is only available in the web edition.

`scripts/seo.mjs` completes each built page's head after Astro writes it, and writes the sitemap and `robots.txt`:

- **Titles.** A library article's document title says what the page holds (`headTitlePhrases`: “Dialog UI component”, “Dashboard layout”); its heading, links and social card keep the bare name.
- **Descriptions.** A component, chart, block or page whose description leaves room in a search result has it completed in `<meta name="description">` with whole sentences of the page: a component's “Use it for” from its contract, otherwise the opening paragraph (`page-description.mjs`). To change what a result says, edit the description, the contract's `use` or that paragraph. Guides and overviews keep the description they were given, and so do two pages that would end up with the same one.
- **Other names.** What a page is also called ("modal" for the dialog) stands under its title, in `i18n/names/<locale>.json` for each language: at most four names a reader would type, not a translation of the English list. The same names are the page's `keywords` in its structured data and its Markdown edition, follow its entry in `llms.txt`, and find it in the site's search and in `master-ui find`. A contract's own `keywords` are searched and never shown.
- **Ways back up.** A component and a chart end with the blocks and pages that show most of it (`utils/uses.ts`), read from the Related sections those pages have, so nothing is listed twice by hand.
- **Overviews.** Each category of an overview says what it is for (`categories` in `components/catalog.ts`), and the overview's structured data lists its pages in reading order.
- **Structured data.** Each page has one JSON-LD graph (`structured-data.mjs`): the page, its breadcrumbs, the site, the package and its publisher, joined by `@id`. Unrelated products share the name Master UI, so the package, the repository and the npm page identify this one. Say in the graph only what the page, the package or the history says.
- **Dates.** `dateModified`, the sitemap's `lastmod` and a Markdown edition's `updated` are the same day, read from the Git history of the files that hold the page's words (`page-dates.mjs`), never the day of a build. A checkout without its full history, or a page not committed yet, has no date. CI and the release fetch the whole history (`fetch-depth: 0`).

Each Markdown edition starts with front matter (its title, description, web address, date and language index), so a copied or fetched document says where it came from. `public/_headers` names the web page as the canonical address of its Markdown edition and keeps `/preview-code/*`, the highlighted code a page loads by itself, out of search results.

The [comparison with shadcn/ui](https://ui.master.co/guide/comparison) reads its figures from [`benchmarks/shadcn-cost/results.json`](../benchmarks/shadcn-cost/results.json), as the home page does. Run the benchmark again before a claim about size is changed; the review ledger covers that file, so new figures ask for a new review of the guide's translations.

Clients fetching these resources from Cloudflare should identify their application in the HTTP `User-Agent` header, for example `Master-UI-Docs-Audit/1.0`. Python urllib’s default identifier returned HTTP 403 with Cloudflare error 1010 on the production domain. Both curl and a named application received HTTP 200. [Cloudflare documents the browser integrity check](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1010/).

Run `bun run test:site-hosting` against the production build to verify canonical routes, locale alternates, structured data, dates, portable links, response types and headers, and uncompressed HTML sizes. After release, Search Console’s sitemap and URL Inspection reports show Google’s crawl and indexing decisions.

## Documentation regressions

The removed `/r/layout-arrangements.json` registry item returns `410 Gone` with `no-store`. The Worker's script handles exactly that path before the asset lookup (`assets.run_worker_first`), preventing a stale registry item from surviving its removal; every other path stays on ordinary static serving, including the nine valid registry redirects. Run `bun run test:site-hosting` after building to verify the actual Workers dispatcher against a deliberately stale asset, GET/HEAD responses, redirects, headers and static content.

Run `bun run build`, then `bun run test:site`. Set `MASTER_UI_BROWSER=chromium|firefox|webkit` to choose the engine. CI runs all three against the exact output artifact from its validated build. `MASTER_UI_SITE_OUTPUT` can point to another preserved build; it never starts or rebuilds the site implicitly.

The suite measures framed contract tables against adjacent previews; compares Preview and Code panel edges within half a CSS pixel; checks concentric window insets; and keeps the iframe node, dimensions and native selection through switching. It also checks standard figure titles/stages/captions, static HTML and Markdown anchors without site JavaScript, and SSR dimensions/state with preview hydration deliberately delayed. It exercises native keyboard selection rather than dispatching synthetic component change events. Copy controls are checked at rest and keyboard focus for their inset contour; page previews exercise the four layout classes at Desktop, Tablet and Phone widths, and framework previews retain the application value through a source switch. Scaled page frames retain their true document viewport, work without JavaScript, and preserve the authored one-click scroll activation; the pointer checks cover 390/768/1280px hosts.

The regular matrix is light/dark × 390/768/1280 CSS pixels × DPR 1/2, with a coarse pointer below 768 pixels. Separate 320px cases double the root font size and inject long CJK prose and labels, with reduced motion or forced colors. Root font scaling is a text reflow stress test, not a claim about browser zoom or physical-device testing. Browser metrics cannot replace visual review or assistive-technology checks. The JavaScript-free cases cover server markup, native view radios and portable anchors; cross-browser horizontal arrow scrolling uses the shared document keyboard adapter when the native engine does not handle it. Do not treat the static checks as proof of every keyboard behavior without JavaScript.

Measurements and failure images are written to `site/.cache/documentation-tests/<engine>`; the ordinary DPR 1 cases also retain surface screenshots. Set `MASTER_UI_SITE_BASELINE` to a preserved pre-change output directory to capture the same widths, themes and surfaces before the change. Baseline defects are recorded as evidence, not accepted as expected behavior. `MASTER_UI_SITE_EVIDENCE` changes the report location.
