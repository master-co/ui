import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { ciMetadata, newestTag, planDelivery, registryFromNpm, verifyPublicRegistry } from './site-release.mjs'
import { createManifest, jsonBytes, manifestName, manifestUrl, prepareIdentity, sha256 } from './site-manifest.mjs'

const revision = 'a'.repeat(40)
const metadata = { repository: 'master-co/ui', revision, releaseRevision: revision, version: '0.0.7', tag: 'v0.0.7', channel: 'main',
  worker: 'fixture', subdomain: 'fixture-account.workers.dev', origin: 'https://ui.master.co' }
const registry = { url: 'https://registry.npmjs.org/', channel: 'latest', packages: [
  { name: '@master/ui', version: metadata.version, integrity: 'sha512-YQ==', provenance: true }
] }
const ci = { GITHUB_REPOSITORY: metadata.repository, GITHUB_EVENT_NAME: 'push', GITHUB_SHA: revision,
  GITHUB_REF_NAME: 'main', PUBLIC_VERSION: '0.0.7', PUBLIC_URL: metadata.origin,
  WORKER: metadata.worker, WORKERS_SUBDOMAIN: metadata.subdomain, DELIVERY_MODE: 'bootstrap', SITE_DELIVERY: 'release' }
const runGit = () => revision
const output = { '404.html': '<p>Not found</p>', _headers: '/*\n  X-Content-Type-Options: nosniff\n', _redirects: '/guide /guide/introduction 302\n' }
const config = { name: metadata.worker, main: 'site/worker.js', compatibility_date: '2026-11-01',
  assets: { directory: 'site/out', binding: 'ASSETS' }, routes: [{ pattern: 'ui.master.co', custom_domain: true }], workers_dev: false, preview_urls: true }

test('CI binds the actual release source, tag and version and an explicit delivery mode', () => {
  assert.deepEqual(ciMetadata(ci, runGit), metadata)
  assert.deepEqual(ciMetadata({ ...ci, DELIVERY_MODE: 'production' }, runGit), metadata)
  assert.deepEqual(ciMetadata({ ...ci, GITHUB_EVENT_NAME: 'workflow_dispatch' }, runGit), metadata, 'A rerun of main delivers too')
  for (const wrong of [
    { GITHUB_REPOSITORY: 'fork/ui' }, { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_SHA: 'f'.repeat(40) },
    { GITHUB_REF_NAME: 'next' }, { PUBLIC_VERSION: '0.1.0-rc.1' }, { PUBLIC_VERSION: undefined }, { PUBLIC_URL: 'https://fixture.fixture-account.workers.dev' },
    { WORKER: undefined }, { WORKERS_SUBDOMAIN: 'fixture' }, { WORKERS_SUBDOMAIN: 'fixture-suffix.pages.dev' }, { DELIVERY_MODE: undefined }, { DELIVERY_MODE: 'maybe' }
  ]) assert.throws(() => ciMetadata({ ...ci, ...wrong }, runGit))
  assert.throws(() => ciMetadata(ci, args => args[0] === 'rev-parse' && args.includes('--verify') ? 'f'.repeat(40) : revision))
  assert.throws(() => ciMetadata({ ...ci, SITE_DELIVERY: undefined }, runGit), /Plan the delivery/)
})

test('CI binds a site-only commit to the unchanged package of the release it documents', () => {
  const site = 'c'.repeat(40)
  const git = args => args.includes('--verify') ? revision : site
  assert.deepEqual(ciMetadata({ ...ci, GITHUB_SHA: site, SITE_DELIVERY: 'site' }, git), { ...metadata, revision: site })
  assert.throws(() => ciMetadata({ ...ci, SITE_DELIVERY: 'site' }, runGit), /tagged release commit/)
  assert.throws(() => ciMetadata({ ...ci, GITHUB_SHA: site, SITE_DELIVERY: 'release' }, git), /release tag differs/)
})

test('every push delivers the site, with its own release or the newest one, unless a release is pending', () => {
  const tags = ['v0.0.0', 'v0.0.2', 'v0.0.10', 'v0.0.9', 'v0.1.0-rc.1']
  const plan = values => planDelivery({ configured: true, channel: 'main', reachableTags: tags, pendingRelease: () => false, tagAtHead: () => false, ...values })
  assert.equal(newestTag(tags, 'main'), 'v0.0.10')
  assert.throws(() => newestTag(tags, 'next'), /Only main/)
  assert.equal(newestTag(['v0.0.0'], 'main'), undefined, 'The unpublished baseline is never a release')
  assert.equal(newestTag(['v0.0.11', 'v1.2.0'], 'main'), 'v0.0.11', 'Neither is the baseline 2.0.0 is counted from')
  assert.equal(newestTag(['v0.0.11', 'v1.2.0', 'v2.0.0'], 'main'), 'v2.0.0')
  assert.deepEqual(plan({ released: true, version: '0.0.11' }), { deliver: true, kind: 'release', version: '0.0.11' })
  assert.throws(() => plan({ released: true, version: '' }))
  assert.throws(() => plan({ released: true, version: '0.0.11-rc.1' }))
  // Commits that release nothing, even ones under the package path such as a test, deliver at once.
  const unchanged = plan({ released: false, pendingRelease: tag => {
    assert.equal(tag, 'v0.0.10')
    return false
  } })
  assert.deepEqual(unchanged, { deliver: true, kind: 'site', version: '0.0.10' })
  // A rerun on the release commit itself, after the release job found nothing new to release.
  assert.deepEqual(plan({ released: false, tagAtHead: tag => tag === 'v0.0.10' }), { deliver: true, kind: 'release', version: '0.0.10' })
  const pending = plan({ released: false, pendingRelease: () => 'patch' })
  assert.equal(pending.deliver, false)
  assert.match(pending.reason, /A patch release is pending since v0\.0\.10/)
  assert.equal(plan({ released: false, reachableTags: ['v0.0.0'] }).deliver, false)
  const unconfigured = plan({ configured: false, released: true, version: '0.0.11' })
  assert.equal(unconfigured.deliver, false)
  assert.match(unconfigured.reason, /CLOUDFLARE_WORKER\b/)
})

test('public registry verification reads exact versions and rejects absent, wrong or unattested bytes', async () => {
  const published = { name: '@master/ui', version: '0.0.7', gitHead: revision, dist: { integrity: 'sha512-YQ==', attestations: { url: 'https://registry.npmjs.org/attestation' } } }
  const fetchApi = async (url, options) => {
    assert.equal(url, 'https://registry.npmjs.org/%40master%2Fui/0.0.7')
    assert.equal(options.method, undefined)
    assert.equal(options.redirect, 'error')
    assert.ok(!options.headers.Authorization)
    return new Response(JSON.stringify(published))
  }
  await verifyPublicRegistry(registry, metadata, fetchApi)
  for (const status of [404, 403, 500]) await assert.rejects(verifyPublicRegistry(registry, metadata, async () => new Response('{}', { status })))
  for (const wrong of [
    { ...published, version: '1.0.0' }, { ...published, name: '@other/ui' },
    { ...published, gitHead: undefined }, { ...published, gitHead: 'f'.repeat(40) },
    { ...published, dist: { ...published.dist, integrity: 'sha512-Yg==' } },
    { ...published, dist: { integrity: published.dist.integrity } }
  ]) await assert.rejects(verifyPublicRegistry(registry, metadata, async () => new Response(JSON.stringify(wrong))))
})

test('registry evidence comes from npm: the documented version, its tagged source and the current dist-tag', async () => {
  const site = { ...metadata, revision: 'c'.repeat(40) }
  const published = { name: '@master/ui', version: '0.0.7', gitHead: revision, dist: { integrity: 'sha512-YQ==', attestations: { url: 'https://registry.npmjs.org/attestation' } } }
  const npm = ({ tags = { latest: '0.0.7' }, version = published } = {}) => async (url, options) => {
    assert.equal(options.redirect, 'error')
    assert.ok(!options.headers.Authorization)
    if (url === 'https://registry.npmjs.org/-/package/%40master%2Fui/dist-tags') return new Response(JSON.stringify(tags))
    assert.equal(url, 'https://registry.npmjs.org/%40master%2Fui/0.0.7')
    return new Response(JSON.stringify(version))
  }
  assert.deepEqual(await registryFromNpm(site, ['@master/ui'], npm()), registry)
  assert.deepEqual(await registryFromNpm(metadata, ['@master/ui'], npm()), registry)
  await assert.rejects(registryFromNpm(site, ['@master/ui'], npm({ tags: { latest: '0.0.8' } })), /dist-tag moved/)
  await assert.rejects(registryFromNpm(site, ['@master/ui'], npm({ version: { ...published, gitHead: site.revision } })), /source differs/)
  await assert.rejects(registryFromNpm(site, ['@master/ui'], npm({ version: { ...published, dist: { integrity: 'bad' } } })))
  await assert.rejects(registryFromNpm(site, ['@master/ui'], async () => new Response('{}', { status: 404 })))
})

async function deliveryFixture(t, scenario) {
  const root = await mkdtemp(path.join(tmpdir(), 'master-ui-site-deliver-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ['scripts', 'tools', 'node_modules/.bin', 'site/out', 'release-artifacts']) await mkdir(path.join(root, name), { recursive: true })
  for (const name of ['site-release.mjs', 'site-manifest.mjs', 'site-release-github.mjs', 'site-release-worker.mjs']) {
    await copyFile(new URL(name, import.meta.url), path.join(root, 'scripts', name))
  }
  await writeFile(path.join(root, 'wrangler.jsonc'), JSON.stringify(config))
  await writeFile(path.join(root, 'tools/git'), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(revision)})\n`, { mode: 0o755 })
  await writeFile(path.join(root, 'site/out/index.html'), '<p>Exact release</p>')
  for (const [name, contents] of Object.entries(output)) await writeFile(path.join(root, 'site/out', name), contents)
  await prepareIdentity(path.join(root, 'site/out'), metadata)
  const identity = JSON.parse(await readFile(path.join(root, 'site/out/site-release.json'), 'utf8'))
  const manifest = await createManifest(path.join(root, 'site/out'), metadata, registry)
  const data = jsonBytes(manifest)
  await writeFile(path.join(root, 'release-artifacts/site.manifest.json'), data)
  await writeFile(path.join(root, 'fixture.json'), JSON.stringify({ metadata, identity, assetName: manifestName(metadata),
    url: manifestUrl(metadata), digest: sha256(data) }))
  await writeFile(path.join(root, 'remote.json'), JSON.stringify({ asset: scenario !== 'asset-response-lost', versions: [], deployed: null, mutations: [] }))
  // Wrangler, as the delivery runs it: its own output file, the Cloudflare credentials from the environment.
  await writeFile(path.join(root, 'node_modules/.bin/wrangler'), `#!/usr/bin/env node
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { metadata: m } = JSON.parse(fs.readFileSync('fixture.json'))
const scenario = process.env.SITE_FIXTURE_SCENARIO
assert.equal(process.env.CLOUDFLARE_API_TOKEN, 'fixture-cloudflare-token')
assert.equal(process.env.CLOUDFLARE_ACCOUNT_ID, 'PRIVATE_ACCOUNT')
const args = process.argv.slice(2)
const state = JSON.parse(fs.readFileSync('remote.json'))
const save = () => fs.writeFileSync('remote.json', JSON.stringify(state))
const intent = kind => {
  const attempt = JSON.parse(fs.readFileSync('release-artifacts/site-delivery.json')).attempts.at(-1)
  assert.equal(attempt.status, 'running')
  assert.equal(attempt.writes.at(-1).outcome, 'unknown', 'intent must exist before a mutation')
  assert.equal(attempt.writes.at(-1).operation, kind)
  state.mutations.push(kind)
}
const write = entry => fs.appendFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify({ ...entry, timestamp: new Date().toISOString() }) + '\\n')
if (args[0] === 'versions' && args[1] === 'upload') {
  assert.deepEqual(args.slice(2), ['--tag', m.tag, '--message', m.tag + ' ' + m.revision])
  intent('upload-version')
  const id = (state.versions.length + 1).toString(16).padStart(8, '0') + '-1234-4234-8234-123456789abc'
  state.versions.push(id); save()
  if (scenario === 'upload-response-lost') process.exit(1)
  write({ type: 'version-upload', version: 1, worker_name: m.worker, version_id: id, preview_url: 'https://' + id.slice(0, 8) + '-' + m.worker + '.' + m.subdomain })
} else if (args[0] === 'versions' && args[1] === 'deploy') {
  intent('deploy-version')
  assert.match(args[2], /@100%$/); assert.equal(args[3], '--yes')
  state.deployed = args[2].slice(0, -5); save()
  if (scenario === 'deploy-response-lost') process.exit(1)
  write({ type: 'version-deploy', version: 1, worker_name: m.worker, deployment_id: 'f0000000-1234-4234-8234-123456789abc', version_traffic: {} })
} else if (args.join(' ') === 'deployments status --json') {
  const versions = scenario === 'split-traffic' ? [{ version_id: state.deployed, percentage: 50 }, { version_id: 'e0000000-1234-4234-8234-123456789abc', percentage: 50 }]
    : [{ version_id: state.deployed, percentage: 100 }]
  console.log(JSON.stringify({ id: 'f0000000-1234-4234-8234-123456789abc', versions }, null, 2))
} else throw new Error('Unexpected wrangler command')
`, { mode: 0o755 })
  await writeFile(path.join(root, 'fetch.mjs'), `
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {metadata:m,identity,assetName,url,digest}=JSON.parse(fs.readFileSync('fixture.json'))
const data=fs.readFileSync('release-artifacts/site.manifest.json')
const scenario=process.env.SITE_FIXTURE_SCENARIO
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers})
const remote=()=>JSON.parse(fs.readFileSync('remote.json'))
globalThis.fetch=async(address,options={})=>{
  address=String(address)
  if(address===url){assert.equal(options.headers?.Authorization,undefined);return new Response(data)}
  if(address.startsWith('https://registry.npmjs.org/'))return json({name:'@master/ui',version:m.version,gitHead:m.revision,dist:{integrity:'sha512-YQ==',attestations:{url:'https://registry.npmjs.org/fixture'}}})
  if(address.startsWith('https://api.github.com/')||address.startsWith('https://uploads.github.com/'))assert.equal(options.headers.Authorization,'Bearer fixture-secret-token')
  else if(address.endsWith('/site-release.json')){
    assert.equal(options.headers?.Authorization,undefined)
    assert.match(options.headers['User-Agent'],/^Master-UI-Release\\//)
    if(address.startsWith(m.origin)){
      if(scenario==='canonical-failure')throw new Error('fixture-secret-token PRIVATE_ACCOUNT full-private-deployment-id')
      return json(identity)
    }
    const host=new URL(address).hostname
    assert.ok(remote().versions.some(id=>host===id.slice(0,8)+'-'+m.worker+'.'+m.subdomain),'Only an uploaded version answers at its Version URL')
    return json(identity,200,scenario==='version-failure'?{}:{'x-robots-tag':'noindex'})
  }else throw new Error('Blocked unmocked network request')
  if(address.includes('/releases/tags/'))return json({id:3,tag_name:m.tag,draft:false,prerelease:false,immutable:false})
  if(address.includes('/releases/3/assets?')&&!options.method)return json(remote().asset?[{name:assetName,size:data.length,digest:'sha256:'+digest,browser_download_url:url,created_at:new Date(Date.now()-10000).toISOString()}]:[])
  if(address.startsWith('https://uploads.github.com/')){
    assert.equal(options.method,'POST')
    const attempt=JSON.parse(fs.readFileSync('release-artifacts/site-delivery.json')).attempts.at(-1)
    assert.equal(attempt.writes.at(-1).outcome,'unknown','intent must exist before a mutation')
    const state=remote();state.asset=true;state.mutations.push('create-manifest');fs.writeFileSync('remote.json',JSON.stringify(state))
    throw new Error('fixture-secret-token PRIVATE_ACCOUNT full-private-deployment-id')
  }
  throw new Error('Blocked unmocked network request')
}
`)
  return { root, async run(nextScenario = scenario, mode = 'bootstrap') {
    const env = { PATH: `${path.join(root, 'tools')}${path.delimiter}${process.env.PATH}`, ...ci, GITHUB_TOKEN: 'fixture-secret-token', CLOUDFLARE_API_TOKEN: 'fixture-cloudflare-token',
      CLOUDFLARE_ACCOUNT_ID: 'PRIVATE_ACCOUNT', GITHUB_RUN_ID: '1234', GITHUB_RUN_ATTEMPT: '2', DELIVERY_MODE: mode,
      SITE_FIXTURE_SCENARIO: nextScenario, SITE_LIVE_TIMEOUT_MS: '0', NODE_OPTIONS: `--import=${pathToFileURL(path.join(root, 'fetch.mjs')).href}` }
    let output, code = 0
    try { output = execFileSync(process.execPath, ['scripts/site-release.mjs', 'deliver'], { cwd: root, env, encoding: 'utf8', stdio: 'pipe', timeout: 10000 }) }
    catch (error) { code = error.status; output = error.stdout.toString() + error.stderr.toString() }
    const bytes = await readFile(path.join(root, 'release-artifacts/site-delivery.json'), 'utf8')
    for (const secret of ['fixture-secret-token', 'fixture-cloudflare-token', 'PRIVATE_ACCOUNT', 'full-private-deployment-id']) {
      assert.ok(!bytes.includes(secret), secret); assert.ok(!output.includes(secret), secret)
    }
    return { code, output, receipt: JSON.parse(bytes), remote: JSON.parse(await readFile(path.join(root, 'remote.json'), 'utf8')) }
  } }
}

test('real delivery preserves source-bound failure receipts after acknowledged or uncertain writes', async t => {
  const phases = { 'asset-response-lost': 'create-manifest-before', 'upload-response-lost': 'upload-version-before', 'version-failure': 'verify-version',
    'deploy-response-lost': 'deploy-version-before', 'split-traffic': 'deploy-version-before', 'canonical-failure': 'verify-canonical' }
  for (const [scenario, phase] of Object.entries(phases)) {
    await t.test(scenario, async child => {
      const fixture = await deliveryFixture(child, scenario)
      const result = await fixture.run(scenario, scenario === 'canonical-failure' ? 'production' : 'bootstrap')
      assert.equal(result.code, 1)
      const attempt = result.receipt.attempts[0]
      for (const [key, value] of Object.entries(metadata)) assert.deepEqual(attempt[key], value)
      assert.equal(attempt.status, 'failed'); assert.equal(attempt.canonicalVerified, false)
      assert.equal(attempt.phase, phase); assert.equal(attempt.failure.code, 'SITE_DELIVERY_NOT_VERIFIED')
      assert.equal(attempt.versionVerified, ['deploy-response-lost', 'split-traffic', 'canonical-failure'].includes(scenario))
      assert.equal(attempt.runId, '1234'); assert.equal(attempt.runAttempt, '2')
      assert.equal(attempt.events[0].phase, 'intent')
      assert.equal(attempt.writes.at(-1).outcome, scenario.endsWith('response-lost') || scenario === 'split-traffic' ? 'unknown' : 'acknowledged')
      // Nothing serves before its Version URL proves it.
      if (['asset-response-lost', 'upload-response-lost', 'version-failure'].includes(scenario)) assert.equal(result.remote.deployed, null)
      if (scenario === 'asset-response-lost') assert.deepEqual(result.remote.mutations, ['create-manifest'])
      if (scenario === 'version-failure') assert.match(result.output, /X-Robots-Tag/, 'The failed assertion names what differed')
      if (scenario.endsWith('response-lost')) {
        const retry = await fixture.run('success')
        assert.equal(retry.code, 0); assert.equal(retry.receipt.attempts.length, 2)
        assert.deepEqual(retry.receipt.attempts[0], attempt, 'retry retains the exact previous uncertain attempt')
        assert.equal(retry.receipt.attempts[1].versionVerified, true)
        assert.equal(retry.remote.deployed, retry.receipt.attempts[1].workerVersion.versionId, 'the retry serves the version it verified')
      }
    })
  }
})

test('real successful delivery records bootstrap and production checks separately', async t => {
  for (const mode of ['bootstrap', 'production']) {
    const fixture = await deliveryFixture(t, 'success')
    const { code, receipt, remote } = await fixture.run('success', mode)
    assert.equal(code, 0)
    const attempt = receipt.attempts[0]
    assert.equal(attempt.status, 'success'); assert.equal(attempt.phase, 'complete')
    assert.equal(attempt.mode, mode); assert.equal(attempt.versionVerified, true)
    assert.equal(attempt.canonicalVerified, mode === 'production')
    assert.equal(attempt.asset.verified, true)
    assert.deepEqual(remote.mutations, ['upload-version', 'deploy-version'])
    assert.equal(remote.deployed, attempt.workerVersion.versionId)
    assert.equal(attempt.workerVersion.url, `https://${attempt.workerVersion.versionId.slice(0, 8)}-fixture.${metadata.subdomain}`)
    assert.equal(attempt.deployment.deploymentId, 'f0000000-1234-4234-8234-123456789abc')
    assert.deepEqual(attempt.writes.map(write => [write.operation, write.outcome]), [['upload-version', 'acknowledged'], ['deploy-version', 'acknowledged']])
    assert.equal(attempt.manifestSha256, attempt.asset.sha256)
  }
})

test('the delivery refuses a Wrangler configuration for another Worker or another output', async t => {
  for (const wrong of [{ name: 'other' }, { assets: { directory: 'site/dist', binding: 'ASSETS' } }, { main: 'site/public/_worker.js' }, { pages_build_output_dir: 'site/out' }]) {
    const fixture = await deliveryFixture(t, 'success')
    await writeFile(path.join(fixture.root, 'wrangler.jsonc'), JSON.stringify({ ...config, ...wrong }))
    const { code, receipt, remote } = await fixture.run('success')
    assert.equal(code, 1); assert.equal(receipt.attempts[0].phase, 'verify-input')
    assert.deepEqual(remote.mutations, [])
  }
})
