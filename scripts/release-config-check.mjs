// Holds the release workflow to its contract: npm publishes through trusted publishing alone, and the
// site is delivered to its Worker only after a completed release, from the exact output it verified,
// with the Cloudflare token confined to the one step that uploads it. Run with `bun run check:release`.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { YAML } from 'bun'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const releaseWorkflow = YAML.parse(read('.github/workflows/release.yml'))
const ciWorkflow = YAML.parse(read('.github/workflows/ci.yml'))

assert.equal(releaseWorkflow.concurrency['cancel-in-progress'], false, 'Keep the release serialized while the site delivers')

const release = releaseWorkflow.jobs.release
assert.equal(release.permissions['id-token'], 'write', 'npm trusted publishing requires GitHub OIDC permission')
const install = release.steps.findIndex(step => /^npm install --global npm@/m.test(step.run ?? ''))
const publish = release.steps.findIndex(step => /bun x aronrepo release\b/.test(step.run ?? ''))
assert.ok(install >= 0 && publish > install, 'Install the OIDC publishing npm CLI before publication')
for (const env of [releaseWorkflow.env, release.env, ...release.steps.map(step => step.env)]) {
  for (const key of Object.keys(env ?? {})) {
    assert.doesNotMatch(key, /^npm_|^node_auth_token$/i, 'The release must not inject npm credentials or config')
  }
}

const site = releaseWorkflow.jobs['deploy-site']
assert.deepEqual(site.needs, ['release', 'verify-registry'], 'Site delivery follows the release and its registry check')
for (const condition of [`needs.release.result == 'success'`, `needs.verify-registry.result == 'success'`,
  `needs.release.outputs.released == 'false'`, `needs.verify-registry.result == 'skipped'`]) {
  assert.ok(site.if.includes(condition), `Site delivery is missing a release gate: ${condition}`)
}
assert.deepEqual(site.permissions, { contents: 'write' })
assert.deepEqual(site.environment, { name: 'site', url: 'https://ui.master.co' }, 'The Cloudflare token belongs to the site environment')
assert.equal(site.env.PUBLIC_VERSION, undefined, 'The delivery plan sets the documented version, with or without a release')
assert.equal(site.env.PUBLIC_URL, 'https://ui.master.co', 'Only the canonical site is delivered')
for (const [name, variable] of [['WORKER', 'CLOUDFLARE_WORKER'], ['WORKERS_SUBDOMAIN', 'CLOUDFLARE_WORKERS_SUBDOMAIN'], ['DELIVERY_MODE', 'CLOUDFLARE_DELIVERY_MODE']]) {
  assert.equal(site.env[name], `\${{ vars.${variable} }}`)
}
const planStep = site.steps.find(step => step.id === 'plan')
assert.equal(planStep?.run, 'node scripts/site-release.mjs plan')
assert.equal(planStep.env.RELEASED, '${{ needs.release.outputs.released }}')
assert.equal(planStep.env.RELEASE_VERSION, '${{ needs.release.outputs.version }}')
for (const step of site.steps.slice(site.steps.indexOf(planStep) + 1)) {
  assert.match(step.if ?? '', /steps\.plan\.outputs\.deliver == 'true'/, `Only a planned delivery may run: ${step.name}`)
}
// Only the delivery step holds the token, and only through the script that checks what it uploads.
assert.doesNotMatch(JSON.stringify(ciWorkflow), /CLOUDFLARE_API_TOKEN|wrangler (?:pages )?deploy|versions (?:upload|deploy)/, 'ci.yml: validation must not hold a Cloudflare token or deploy')
assert.doesNotMatch(read('.github/workflows/release.yml'), /wrangler|pages deploy/, 'release.yml: deploy only through scripts/site-release.mjs')
for (const [name, job] of Object.entries(releaseWorkflow.jobs)) {
  for (const env of [job.env, ...(job.steps ?? []).filter(step => step.run !== 'node scripts/site-release.mjs deliver').map(step => step.env)]) {
    assert.equal(env?.CLOUDFLARE_API_TOKEN, undefined, `${name}: only the delivery step holds the Cloudflare token`)
  }
}
const siteRuns = site.steps.map(step => step.run ?? '').join('\n')
let position = -1
for (const command of ['site-release.mjs plan', 'site-release.mjs preflight', 'bun run build', 'site-release.mjs identity',
  'bun run test:site-hosting', 'bun run test:site\n', 'site-release.mjs manifest', 'site-release.mjs deliver']) {
  const next = siteRuns.indexOf(command, position + 1)
  assert.ok(next > position, `Site release command must follow its prerequisites: ${command.trim()}`)
  position = next
}
const delivery = site.steps.find(step => step.run === 'node scripts/site-release.mjs deliver')
assert.equal(delivery.env.GITHUB_TOKEN, '${{ secrets.GITHUB_TOKEN }}')
assert.equal(delivery.env.CLOUDFLARE_API_TOKEN, '${{ secrets.CLOUDFLARE_API_TOKEN }}')
assert.equal(delivery.env.CLOUDFLARE_ACCOUNT_ID, '${{ vars.CLOUDFLARE_ACCOUNT_ID }}')
assert.equal(site.steps.filter(step => step.env?.GITHUB_TOKEN).length, 1, 'Do not expose the repository write token while building the site')
const receipt = site.steps.find(step => step.uses?.startsWith('actions/upload-artifact@') && step.with.path === 'release-artifacts/site-delivery.json')
assert.equal(receipt?.if, '${{ always() && steps.plan.outputs.deliver == \'true\' }}', 'Keep the receipt when a delivery step fails after an external write')
assert.equal(receipt.with.name, 'site-delivery-${{ github.sha }}-${{ github.run_attempt }}', 'Retain each workflow attempt independently')

const worker = JSON.parse(read('wrangler.jsonc'))
assert.equal(worker.assets?.directory, 'site/out', 'The Worker serves the verified output')
assert.deepEqual(worker.routes, [{ pattern: 'ui.master.co', custom_domain: true }], 'The Worker serves the canonical hostname')
assert.equal(worker.workers_dev, false, 'The canonical hostname is the only production host')
assert.equal(worker.preview_urls, true, 'Every version is verified at its Version URL before it serves')
assert.ok(!existsSync(new URL('../site/wrangler.jsonc', import.meta.url)), 'Keep one Wrangler configuration, at the repository root')
for (const file of ['_worker.js', '_routes.json']) assert.ok(!existsSync(new URL(`../site/public/${file}`, import.meta.url)), `A Worker would serve site/public/${file} as an asset`)

const validation = Object.values(ciWorkflow.jobs).flatMap(job => job.steps).map(step => step.run ?? '').join('\n') + '\n'
for (const command of ['aronrepo check', 'bun run skills:check\n', 'bun run check:release', 'bun run test:release', 'bun run test\n', 'bun run type-check\n', 'bun run build\n',
  'bun run test:site-hosting\n', 'node scripts/verify-package.mjs\n', 'bun run --cwd packages/ui test:browser\n', 'bun run test:site\n']) assert.ok(validation.includes(command), `CI must run ${command.trim()}`)

// A delivery may take the output CI verified, never another commit's or version's: both jobs plan the version with the
// same script, and the artifact's name carries it. Without that exact output the delivery builds its own.
const built = ciWorkflow.jobs.site
const planned = built.steps.findIndex(step => step.run === 'node scripts/site-release.mjs plan')
assert.ok(planned >= 0 && planned < built.steps.findIndex(step => step.run === 'bun run build'), 'CI plans the documented version before it builds the site')
assert.equal(built.steps[planned].env.RELEASED, undefined, 'CI runs before the release and cannot know its version')
assert.equal(built.env.PUBLIC_URL, site.env.PUBLIC_URL, 'CI builds the site for the origin it is delivered to')
assert.equal(built.steps.find(step => step.id === 'artifact')?.run, 'echo "name=site-${GITHUB_SHA}${PUBLIC_VERSION:+-v$PUBLIC_VERSION}" >> "$GITHUB_OUTPUT"')
const reuse = site.steps.find(step => step.id === 'reuse')
assert.equal(reuse?.with.name, 'site-${{ github.sha }}-v${{ env.PUBLIC_VERSION }}', 'Reuse only the output of this commit and version')
assert.ok(reuse.if.includes(`env.SITE_DELIVERY == 'site'`), 'A release builds the site with its own version')
assert.ok(site.steps.find(step => step.run?.includes('bun run build'))?.if.includes(`steps.reuse.outcome != 'success'`), 'Build the site when no verified output can be reused')

process.stdout.write('Validated OIDC-only npm publication and gated, exact-output Worker delivery with a confined Cloudflare token.\n')
