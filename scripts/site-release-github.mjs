import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { identityPath, inventoryDigest, manifestName, manifestUrl, releaseMetadata, repository, sha256, validateManifest } from './site-manifest.mjs'

const api = `https://api.github.com/repos/${repository}`
const maximumBytes = 32 * 1024 ** 2
// Cloudflare's Browser Integrity Check refuses some library defaults with error 1010; name the client.
export const userAgent = 'Master-UI-Release/1.0 (+https://github.com/master-co/ui)'

async function bytes(response) {
  let size = 0
  const chunks = []
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    assert.ok(size <= maximumBytes, 'Release evidence exceeds its download bound')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

export async function downloadPublicBytes(url, fetchApi = fetch) {
  for (let redirects = 0; redirects < 5; redirects++) {
    const target = new URL(url)
    assert.equal(target.protocol, 'https:')
    assert.ok(!target.username && !target.password && !target.port)
    assert.ok(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(target.hostname), 'Unexpected public release asset host')
    const response = await fetchApi(target.href, { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      url = new URL(response.headers.get('location'), target).href
      continue
    }
    assert.equal(response.status, 200, `Public release evidence download failed (HTTP ${response.status})`)
    return bytes(response)
  }
  throw new Error('Too many public release asset redirects')
}

export async function downloadManifest(metadata, fetchApi = fetch) {
  releaseMetadata(metadata)
  const data = await downloadPublicBytes(manifestUrl(metadata), fetchApi)
  const manifest = JSON.parse(data)
  validateManifest(manifest, metadata)
  return { bytes: data, manifest }
}

function apiClient(token, fetchApi) {
  assert.ok(token, 'The workflow repository token is required')
  return async (route, options = {}) => {
    const url = route.startsWith('https://uploads.github.com/') ? route : api + route
    assert.ok(url.startsWith(api + '/') || url.startsWith(`https://uploads.github.com/repos/${repository}/releases/`))
    const response = await fetchApi(url, { ...options, headers: {
      Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      ...options.headers
    }, redirect: 'error', signal: AbortSignal.timeout(30_000) })
    return { status: response.status, value: JSON.parse((await bytes(response)).toString() || '{}') }
  }
}

async function writeRequest(request, route, options, operation, onWrite) {
  // Persist the intent before sending anything. A lost response must remain
  // unknown even if the server actually applied the requested mutation.
  await onWrite?.({ operation, stage: 'before' })
  const response = await request(route, options)
  await onWrite?.({ operation, stage: 'after', httpStatus: response.status })
  return response
}

/** Create an asset once. An existing name must contain exactly the same bytes. */
export async function publishManifest(metadata, data, { token, fetchApi = fetch, onWrite } = {}) {
  validateManifest(JSON.parse(data), metadata)
  const request = apiClient(token, fetchApi)
  const release = await request(`/releases/tags/${encodeURIComponent(metadata.tag)}`)
  assert.equal(release.status, 200, 'The actual published GitHub release is required')
  assert.equal(release.value.tag_name, metadata.tag)
  assert.equal(release.value.draft, false)
  assert.equal(release.value.prerelease, false, 'The site documents a published release, not a prerelease')
  assert.ok(Number.isSafeInteger(release.value.id) && release.value.id > 0)
  const name = manifestName(metadata)
  const list = async () => {
    const assets = []
    for (let page = 1; page <= 10; page++) {
      const batch = await request(`/releases/${release.value.id}/assets?per_page=100&page=${page}`)
      assert.equal(batch.status, 200)
      assert.ok(Array.isArray(batch.value))
      assets.push(...batch.value)
      if (batch.value.length < 100) return assets
    }
    throw new Error('Too many release assets')
  }
  let matches = (await list()).filter(asset => asset.name === name)
  assert.ok(matches.length <= 1, 'Duplicate site manifest release assets')
  if (!matches.length) {
    assert.notEqual(release.value.immutable, true, 'GitHub platform-immutable releases must receive every asset while still draft; do not change that policy or work around it')
    const upload = await writeRequest(request, `https://uploads.github.com/repos/${repository}/releases/${release.value.id}/assets?name=${encodeURIComponent(name)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data
    }, 'create-manifest', onWrite)
    // A concurrent create may win. Re-read and compare; never replace/delete it.
    assert.ok([201, 422].includes(upload.status), `Site manifest creation failed (HTTP ${upload.status})`)
    matches = (await list()).filter(asset => asset.name === name)
  }
  assert.equal(matches.length, 1, 'Require exactly one published site manifest')
  const asset = matches[0]
  assert.equal(asset.browser_download_url, manifestUrl(metadata))
  assert.equal(asset.size, data.length)
  if (asset.digest) assert.equal(asset.digest, `sha256:${sha256(data)}`)
  const downloaded = await downloadPublicBytes(asset.browser_download_url, fetchApi)
  assert.ok(downloaded.equals(data), 'Existing site manifest bytes differ; never clobber a release asset')
  assert.ok(Number.isFinite(Date.parse(asset.created_at)), 'Published asset creation time is required')
  return { name, sha256: sha256(data), url: asset.browser_download_url, createdAt: asset.created_at }
}

/** The Version URL Cloudflare gives an uploaded version: its id's first eight digits, before the Worker's name. */
export function versionOrigin(metadata, versionId) {
  releaseMetadata(metadata)
  assert.match(versionId ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/, 'A Worker version id is required')
  return `https://${versionId.slice(0, 8)}-${metadata.worker}.${metadata.subdomain}`
}

export async function verifyLiveIdentity(origin, metadata, manifest, fetchApi = fetch, { requireNoindex = false } = {}) {
  validateManifest(manifest, metadata)
  const url = new URL(origin)
  assert.equal(url.protocol, 'https:')
  assert.ok(!url.username && !url.password && !url.port && url.pathname === '/' && !url.search && !url.hash)
  const version = new RegExp(`^https://[a-f0-9]{8}-${metadata.worker}\\.${metadata.subdomain.replaceAll('.', '\\.')}$`)
  assert.ok(url.origin === metadata.origin || version.test(url.origin), 'Only the canonical origin or a Version URL of the Worker serves a delivery')
  const response = await fetchApi(`${url.origin}/${identityPath}`, { headers: { 'User-Agent': userAgent }, redirect: 'error', signal: AbortSignal.timeout(30_000) })
  assert.equal(response.status, 200, 'The public site must expose its release identity')
  if (requireNoindex) assert.ok((response.headers.get('x-robots-tag') ?? '').toLowerCase().split(/[\s,]+/).includes('noindex'), 'A Version URL must return X-Robots-Tag: noindex')
  assert.deepEqual(JSON.parse(await bytes(response)), { schemaVersion: 2, ...metadata,
    payloadDigest: inventoryDigest(manifest.files.filter(file => file.path !== identityPath)) }, 'The deployed identity differs')
}

/**
 * A new Version URL and the custom domain after a deployment can answer with the previous build,
 * or not at all, for a short while, so the identity is polled within a bounded window.
 * Only the exact identity passes; the last mismatch is rethrown when the window closes.
 */
export async function waitForLiveIdentity(origin, metadata, manifest, { fetchApi = fetch, wait = delay, timeout = 10 * 60_000, interval = 15_000, requireNoindex = false } = {}) {
  const deadline = performance.now() + timeout
  for (;;) {
    try {
      return await verifyLiveIdentity(origin, metadata, manifest, fetchApi, { requireNoindex })
    } catch (error) {
      if (performance.now() >= deadline) throw error
    }
    await wait(Math.min(interval, Math.max(0, deadline - performance.now())))
  }
}
