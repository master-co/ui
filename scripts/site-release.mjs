// Delivers the documentation site to a Cloudflare Worker, only for a completed release.
//
// In the Release workflow, after @master/ui is released and verified (or for a push that releases nothing):
//   plan        decides whether this push delivers the site, and with which release's version
//   preflight   requires the release tag and the version the registry serves
//   identity    writes site-release.json, the public identity of this exact build, into site/out
//   manifest    records every output file once the site checks pass
//   deliver     publishes the manifest as a release asset, uploads the verified output as a Worker version,
//               verifies it at its Version URL, sends the Worker's traffic to it and, in production mode,
//               waits for the canonical origin to serve it
//   canonical   proves later, from a retained manifest, that the canonical origin serves that build
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { channels, createManifest, jsonBytes, manifestName, manifestUrl, prepareIdentity, releaseMetadata, repository, sha256, validateManifest, validateRegistryEvidence, verifyOutput } from './site-manifest.mjs'
import { downloadManifest, publishManifest, verifyLiveIdentity, waitForLiveIdentity } from './site-release-github.mjs'
import { assertWorkerConfig, deployVersion, uploadVersion } from './site-release-worker.mjs'

const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 }).trim()
const remote = `https://github.com/${repository}.git`
const manifestFile = 'release-artifacts/site.manifest.json'

const tagPatterns = { main: /^v(\d+)\.(\d+)\.(\d+)$/ }
// The baselines versions are counted from, never published: v0.0.0 began the 0.x versions, and v1.2.0 began 2.0.0,
// since npm keeps 1.0.0 to 1.2.0 for the 2021 package of the same name and never lets them be published again.
export const baselines = new Set(['v0.0.0', 'v1.2.0'])
const isReleaseTag = (tag, channel) => Boolean(tagPatterns[channel]?.test(tag)) && !baselines.has(tag)

function tagTargets(refs) {
  const tags = new Map()
  for (const line of refs.trim().split('\n')) {
    const match = line.match(/^([a-f0-9]{40})\trefs\/tags\/(v[^\s]+?)(\^\{\})?$/)
    if (!match) continue
    const previous = tags.get(match[2]) ?? {}
    tags.set(match[2], { ...previous, [match[3] ? 'peeled' : 'object']: match[1] })
  }
  return new Map([...tags].map(([tag, target]) => [tag, target.peeled ?? target.object]))
}

/** The highest release tag of a channel, compared numerically. */
export function newestTag(tags, channel) {
  assert.ok(tagPatterns[channel], 'Only main can deliver the site')
  const parts = tag => tag.match(tagPatterns[channel]).slice(1).map(Number)
  return tags.filter(tag => isReleaseTag(tag, channel)).sort((a, b) => {
    const [x, y] = [parts(a), parts(b)]
    return x.map((value, index) => y[index] - value).find(Boolean) ?? 0
  })[0]
}

/**
 * Decides whether a push delivers the site. A release delivers with its own version, and so
 * does a rerun on the release commit. Every other push delivers with the newest release,
 * whatever files it changed: the commit policy gives each shipped behavior change a releasing
 * type, so commits that release nothing leave what users install unchanged. Only a pending
 * release, whose commits are not yet published, holds the site until it ships, so the site
 * never documents behavior users cannot install. Until the Worker's repository variables exist,
 * nothing is delivered.
 */
export function planDelivery({ configured, released, version, channel, reachableTags, pendingRelease, tagAtHead }) {
  if (!configured) {
    return { deliver: false, reason: 'The Worker delivery is not configured: set the CLOUDFLARE_WORKER, CLOUDFLARE_WORKERS_SUBDOMAIN, CLOUDFLARE_DELIVERY_MODE and CLOUDFLARE_ACCOUNT_ID repository variables.' }
  }
  if (released) {
    assert.match(version ?? '', /^\d+\.\d+\.\d+$/, 'A release delivers with its actual version')
    return { deliver: true, kind: 'release', version }
  }
  const tag = newestTag(reachableTags, channel)
  if (!tag) return { deliver: false, reason: `No ${channel} release precedes this commit.` }
  if (tagAtHead?.(tag)) return { deliver: true, kind: 'release', version: tag.slice(1) }
  // aronrepo reports a release type, or `false` when the commits release nothing.
  const pending = pendingRelease(tag)
  if (pending) {
    return { deliver: false, reason: `A ${pending} release is pending since ${tag} and not yet published; the site deploys with it.` }
  }
  return { deliver: true, kind: 'site', version: tag.slice(1) }
}

export function ciMetadata(env = process.env, runGit = git) {
  assert.equal(env.GITHUB_REPOSITORY, repository)
  assert.ok(['push', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME), 'Site delivery belongs to a push or a rerun of main')
  assert.equal(runGit(['rev-parse', 'HEAD']), env.GITHUB_SHA, 'Checkout differs from the site source')
  assert.ok(['release', 'site'].includes(env.SITE_DELIVERY), 'Plan the delivery before building the site')
  const channel = env.GITHUB_REF_NAME
  const tag = `v${env.PUBLIC_VERSION}`
  const releaseRevision = runGit(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`])
  const metadata = releaseMetadata({ repository, revision: env.GITHUB_SHA, releaseRevision, version: env.PUBLIC_VERSION,
    tag, channel, worker: env.WORKER, subdomain: env.WORKERS_SUBDOMAIN, origin: env.PUBLIC_URL })
  assert.ok(['bootstrap', 'production'].includes(env.DELIVERY_MODE), 'Choose an explicit bootstrap or production delivery mode')
  if (env.SITE_DELIVERY === 'release') assert.equal(releaseRevision, metadata.revision, 'Actual release tag differs from this source')
  else assert.notEqual(releaseRevision, metadata.revision, 'A tagged release commit delivers through its release')
  return metadata
}

/** The public packages of the workspace, which the documented release published together. */
async function publicPackages(root = '.') {
  const names = []
  for (const directory of await readdir(path.join(root, 'packages'), { withFileTypes: true })) {
    if (!directory.isDirectory()) continue
    let pkg
    try { pkg = JSON.parse(await readFile(path.join(root, 'packages', directory.name, 'package.json'), 'utf8')) } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    if (!pkg.private) names.push(pkg.name)
  }
  return names.sort()
}

export async function verifyPublicRegistry(registry, metadata, fetchApi = fetch) {
  validateRegistryEvidence(registry, metadata)
  for (const pkg of registry.packages) {
    const response = await fetchApi(`${registry.url}${encodeURIComponent(pkg.name)}/${encodeURIComponent(pkg.version)}`, {
      headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15_000)
    })
    assert.equal(response.status, 200, `Published registry version is unavailable: ${pkg.name}`)
    const value = await response.json()
    assert.equal(value.name, pkg.name)
    assert.equal(value.version, metadata.version)
    assert.equal(value.gitHead, metadata.releaseRevision, `Published package source differs: ${pkg.name}`)
    assert.equal(value.dist?.integrity, pkg.integrity, `Published archive differs: ${pkg.name}`)
    if (pkg.provenance) assert.ok(value.dist?.attestations?.url, `Published provenance is missing: ${pkg.name}`)
  }
}

/**
 * Registry evidence read from npm itself: every public package of the documented release,
 * built from its tagged source and still the latest dist-tag. The release job has already
 * installed that version and compared it with the source (scripts/verify-package.mjs).
 */
export async function registryFromNpm(metadata, names, fetchApi = fetch) {
  const url = 'https://registry.npmjs.org/'
  const channel = 'latest'
  const read = async address => {
    const response = await fetchApi(address, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15_000) })
    assert.equal(response.status, 200, `Published registry metadata is unavailable: ${address}`)
    return response.json()
  }
  const packages = []
  for (const name of names) {
    const tags = await read(`${url}-/package/${encodeURIComponent(name)}/dist-tags`)
    assert.equal(tags[channel], metadata.version, `The ${channel} dist-tag moved past the documented release: ${name}`)
    const value = await read(`${url}${encodeURIComponent(name)}/${encodeURIComponent(metadata.version)}`)
    assert.equal(value.gitHead, metadata.releaseRevision, `Published package source differs: ${name}`)
    packages.push({ name, version: metadata.version, integrity: value.dist?.integrity, provenance: Boolean(value.dist?.attestations?.url) })
  }
  const registry = { url, channel, packages: packages.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0) }
  validateRegistryEvidence(registry, metadata)
  assert.deepEqual(registry.packages.map(pkg => pkg.name), names, 'The site release must cover every public package')
  return registry
}

async function ciRegistry(metadata) {
  const registry = await registryFromNpm(metadata, await publicPackages())
  await verifyPublicRegistry(registry, metadata)
  return registry
}

async function writeGitHubFile(name, lines) {
  const file = process.env[name]
  assert.ok(file, `${name} is required`)
  await writeFile(file, lines.map(line => `${line}\n`).join(''), { flag: 'a' })
}

async function plan() {
  const channel = process.env.GITHUB_REF_NAME
  assert.ok(Object.hasOwn(channels, channel), 'Only main can deliver the site')
  // aronrepo is a dependency of the workflow alone; keep the other commands free of it.
  const { explainRange, getVersionTags } = await import('aronrepo/node')
  const cwd = process.cwd()
  const reachableTags = getVersionTags(cwd, 'HEAD')
  // The same release policy as the release job decides whether those commits still await a release.
  const tag = newestTag(reachableTags, channel)
  const pending = tag ? (await explainRange(cwd, tag, 'HEAD')).release : undefined
  const head = git(['rev-parse', 'HEAD'])
  const result = planDelivery({
    configured: ['WORKER', 'WORKERS_SUBDOMAIN', 'DELIVERY_MODE'].some(name => process.env[name]),
    released: process.env.RELEASED === 'true', version: process.env.RELEASE_VERSION, channel, reachableTags,
    pendingRelease: () => pending, tagAtHead: name => git(['rev-parse', '--verify', `refs/tags/${name}^{commit}`]) === head
  })
  await writeGitHubFile('GITHUB_OUTPUT', [`deliver=${result.deliver}`])
  if (!result.deliver) {
    console.log(`::notice title=Site delivery deferred::${result.reason}`)
    return
  }
  await writeGitHubFile('GITHUB_ENV', [`PUBLIC_VERSION=${result.version}`, `SITE_DELIVERY=${result.kind}`])
  console.log(`Delivering the site with ${result.kind === 'release' ? 'its release' : 'the unchanged package of'} v${result.version}.`)
}

async function deliver(metadata) {
  const file = 'release-artifacts/site-delivery.json'
  let receipt = { schemaVersion: 3, attempts: [] }
  try { receipt = JSON.parse(await readFile(file, 'utf8')) } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  assert.equal(receipt.schemaVersion, 3, 'Preserve and reconcile an unfamiliar delivery receipt before retrying')
  assert.ok(Array.isArray(receipt.attempts))
  const attempt = { sequence: receipt.attempts.length + 1, ...metadata, mode: process.env.DELIVERY_MODE,
    runId: process.env.GITHUB_RUN_ID ?? null, runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
    startedAt: new Date().toISOString(), status: 'running', phase: 'intent',
    versionVerified: false, canonicalVerified: false, writes: [], events: [] }
  receipt.attempts.push(attempt)
  const save = async (phase, values = {}) => {
    Object.assign(attempt, values, { phase, updatedAt: new Date().toISOString() })
    attempt.events.push({ phase, at: attempt.updatedAt })
    await mkdir(path.dirname(file), { recursive: true })
    const temporary = `${file}.${process.pid}.tmp`
    await writeFile(temporary, jsonBytes(receipt))
    await rename(temporary, file)
  }
  const onWrite = async ({ operation, stage, httpStatus }) => {
    assert.ok(['create-manifest', 'upload-version', 'deploy-version'].includes(operation))
    if (stage === 'before') attempt.writes.push({ operation, outcome: 'unknown', startedAt: new Date().toISOString() })
    else {
      const write = attempt.writes.at(-1)
      assert.equal(write?.operation, operation)
      Object.assign(write, { respondedAt: new Date().toISOString(), ...(httpStatus === undefined ? { outcome: 'acknowledged' } : { httpStatus,
        outcome: httpStatus >= 200 && httpStatus < 300 ? 'acknowledged'
          : [400, 401, 403, 404, 409, 422].includes(httpStatus) ? 'rejected' : 'unknown' }) })
    }
    await save(`${operation}-${stage}`)
  }
  // A Wrangler command that fails leaves its write unknown: the version may exist, or may already serve.
  const write = async (operation, run) => {
    await onWrite({ operation, stage: 'before' })
    const result = await run()
    await onWrite({ operation, stage: 'after' })
    return result
  }
  await save('intent')
  try {
    await save('verify-input')
    assertWorkerConfig(JSON.parse(await readFile('wrangler.jsonc', 'utf8')), metadata)
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
    await verifyOutput('site/out', manifest, metadata)
    await verifyPublicRegistry(manifest.registry, metadata)
    await save('publish-manifest', { manifestSha256: sha256(jsonBytes(manifest)),
      asset: { name: manifestName(metadata), url: manifestUrl(metadata), verified: false } })
    const asset = await publishManifest(metadata, jsonBytes(manifest), { token: process.env.GITHUB_TOKEN, onWrite })
    await save('upload-version', { asset: { ...asset, verified: true } })
    // The receipt's `version` is the release's; the Worker's own version is `workerVersion`.
    const workerVersion = await write('upload-version', () => uploadVersion(metadata))
    await save('verify-version', { workerVersion })
    // Fixtures shorten the windows; a delivery waits up to ten minutes for each origin.
    const timeout = process.env.SITE_LIVE_TIMEOUT_MS ? Number(process.env.SITE_LIVE_TIMEOUT_MS) : undefined
    await waitForLiveIdentity(workerVersion.url, metadata, manifest, { timeout, requireNoindex: true })
    await save('deploy-version', { versionVerified: true })
    const deployment = await write('deploy-version', () => deployVersion(metadata, workerVersion.versionId))
    await save('version-deployed', { deployment })
    if (attempt.mode === 'production') {
      await save('verify-canonical')
      await waitForLiveIdentity(metadata.origin, metadata, manifest, { timeout })
      await save('canonical-verified', { canonicalVerified: true })
    }
    await save('complete', { status: 'success' })
    console.log(JSON.stringify(attempt))
  } catch (error) {
    // Never serialize Error messages, response bodies, request headers or token values into the receipt.
    // Unknown write outcomes stay unknown until a later read proves them. Only this script's own
    // assertions are printed, for the log: they name what differed, never a credential.
    if (error?.code === 'ERR_ASSERTION') console.error(error.message)
    const phase = attempt.phase
    await save(phase, { status: 'failed', failure: { phase, code: 'SITE_DELIVERY_NOT_VERIFIED' } })
    throw new Error(`Site delivery failed during ${phase}; inspect ${file} before retrying`)
  }
}

async function main(command, argument) {
  if (command === 'canonical') {
    assert.ok(argument, 'The retained exact public release manifest is required')
    const localBytes = await readFile(argument)
    const manifest = JSON.parse(localBytes)
    const metadata = validateManifest(manifest)
    assert.equal(tagTargets(git(['ls-remote', '--tags', remote, 'v*'])).get(metadata.tag), metadata.releaseRevision, 'The documented release tag moved')
    const downloaded = await downloadManifest(metadata)
    assert.ok(downloaded.bytes.equals(localBytes), 'Retained manifest differs from its public release asset')
    await verifyPublicRegistry(manifest.registry, metadata)
    await verifyLiveIdentity(metadata.origin, metadata, manifest)
    const proof = { revision: metadata.revision, version: metadata.version, origin: metadata.origin,
      canonicalVerified: true, manifestSha256: sha256(localBytes), checkedAt: new Date().toISOString() }
    await mkdir('release-artifacts', { recursive: true })
    await writeFile('release-artifacts/site-canonical.json', jsonBytes(proof))
    console.log(JSON.stringify(proof))
    return
  }
  if (command === 'plan') return plan()
  const metadata = ciMetadata()
  if (command === 'preflight') await ciRegistry(metadata)
  else if (command === 'identity') await prepareIdentity('site/out', metadata)
  else if (command === 'manifest') {
    const manifest = await createManifest('site/out', metadata, await ciRegistry(metadata))
    await mkdir(path.dirname(manifestFile), { recursive: true })
    await writeFile(manifestFile, jsonBytes(manifest))
    console.log(`Verified ${manifest.files.length} exact output files for ${metadata.tag} at ${metadata.revision}.`)
  } else if (command === 'deliver') await deliver(metadata)
  else throw new Error('Expected plan, preflight, identity, manifest, deliver or canonical')
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv[2], process.argv[3])
}
