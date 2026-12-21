import assert from 'node:assert/strict'
import { test } from 'node:test'
import { downloadManifest, downloadPublicBytes, publishManifest, userAgent, verifyLiveIdentity, versionOrigin, waitForLiveIdentity } from './site-release-github.mjs'
import { identityPath, inventoryDigest, jsonBytes, manifestName, manifestUrl, sha256 } from './site-manifest.mjs'

const metadata = { repository: 'master-co/ui', revision: 'a'.repeat(40), releaseRevision: 'a'.repeat(40), version: '0.0.7', tag: 'v0.0.7',
  channel: 'main', worker: 'fixture', subdomain: 'fixture-account.workers.dev', origin: 'https://ui.master.co' }
const files = [{ path: '404.html', size: 12, sha256: 'e'.repeat(64) }, { path: '_headers', size: 13, sha256: 'c'.repeat(64) },
  { path: '_redirects', size: 17, sha256: 'd'.repeat(64) }, { path: 'index.html', size: 10, sha256: 'a'.repeat(64) },
  { path: identityPath, size: 20, sha256: 'b'.repeat(64) }]
const manifest = { schemaVersion: 2, ...metadata, files, buildDigest: inventoryDigest(files),
  registry: { url: 'https://registry.npmjs.org/', channel: 'latest', packages: [
    { name: '@master/ui', version: '0.0.7', integrity: 'sha512-YQ==', provenance: true }
  ] } }
const token = 'fixture-token', data = jsonBytes(manifest), assetName = manifestName(metadata)
const createdAt = '2026-11-05T00:00:00Z'
const identity = { schemaVersion: 2, ...metadata, payloadDigest: inventoryDigest(files.filter(file => file.path !== identityPath)) }
const json = (value, status = 200) => new Response(JSON.stringify(value), { status })

function releaseApi({ existing, conflict, race = false, immutable = false } = {}) {
  let remoteBytes = existing ? (conflict ?? data) : undefined
  const calls = []
  const asset = () => ({ id: 7, name: assetName, size: remoteBytes.length, digest: `sha256:${sha256(remoteBytes)}`,
    browser_download_url: manifestUrl(metadata), created_at: createdAt })
  const fetchApi = async (url, options = {}) => {
    calls.push({ url, method: options.method ?? 'GET' })
    if (url === manifestUrl(metadata)) {
      assert.ok(!options.headers?.Authorization, 'Never forward the workflow token to public asset storage')
      return new Response(remoteBytes)
    }
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.equal(options.redirect, 'error')
    if (url.includes('/releases/tags/')) return json({ id: 3, tag_name: metadata.tag, draft: false, prerelease: false, immutable })
    if (url.includes('/releases/3/assets?per_page=')) return json(remoteBytes ? [asset()] : [])
    if (url.startsWith('https://uploads.github.com/')) {
      assert.equal(options.method, 'POST')
      assert.equal(new URL(url).searchParams.get('name'), assetName)
      remoteBytes = race ? data : Buffer.from(options.body)
      return json(race ? {} : asset(), race ? 422 : 201)
    }
    throw new Error('Unexpected request')
  }
  return { fetchApi, calls }
}

test('a manifest is created once and the public downloaded bytes are checked before a version uploads', async () => {
  const server = releaseApi()
  const proof = await publishManifest(metadata, data, { token, fetchApi: server.fetchApi })
  assert.equal(proof.sha256, sha256(data))
  assert.equal(proof.createdAt, createdAt)
  assert.equal(server.calls.filter(call => call.method === 'POST').length, 1)
  await publishManifest(metadata, data, { token, fetchApi: server.fetchApi })
  assert.equal(server.calls.filter(call => call.method === 'POST').length, 1)
  assert.ok(server.calls.every(call => !['PATCH', 'PUT', 'DELETE'].includes(call.method)))
})

test('existing conflicting bytes are refused without replacing or deleting the release asset', async () => {
  const changedFiles = files.map(file => file.path === 'index.html' ? { ...file, sha256: 'e'.repeat(64) } : file)
  const changed = jsonBytes({ ...manifest, files: changedFiles, buildDigest: inventoryDigest(changedFiles) })
  const server = releaseApi({ existing: true, conflict: changed })
  await assert.rejects(publishManifest(metadata, data, { token, fetchApi: server.fetchApi }))
  assert.ok(server.calls.every(call => call.method === 'GET'))
})

test('a concurrent create is accepted only when its already-published bytes agree', async () => {
  const server = releaseApi({ race: true })
  await publishManifest(metadata, data, { token, fetchApi: server.fetchApi })
  assert.equal(server.calls.filter(call => call.method === 'POST').length, 1)
})

test('a platform-immutable GitHub release cannot receive a new asset after publication', async () => {
  const absent = releaseApi({ immutable: true })
  await assert.rejects(publishManifest(metadata, data, { token, fetchApi: absent.fetchApi }), /still draft/)
  assert.ok(absent.calls.every(call => call.method === 'GET'))
  const existing = releaseApi({ immutable: true, existing: true })
  await publishManifest(metadata, data, { token, fetchApi: existing.fetchApi })
})

test('public manifest transport follows only bounded official storage redirects without credentials', async () => {
  const calls = []
  const fetchApi = async (url, options) => {
    calls.push(url)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers, undefined)
    if (url === manifestUrl(metadata)) return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/fixture' } })
    return new Response(data)
  }
  assert.deepEqual((await downloadManifest(metadata, fetchApi)).manifest, manifest)
  assert.equal(calls.length, 2)
  await assert.rejects(downloadPublicBytes('https://untrusted.example/evidence', fetchApi), /Unexpected/)
  await assert.rejects(downloadPublicBytes(manifestUrl(metadata), async () => new Response(null, { status: 302,
    headers: { location: 'https://untrusted.example/evidence' } })), /Unexpected/)
  await assert.rejects(downloadManifest(metadata, async () => json({ ...manifest, revision: 'f'.repeat(40) })))
})

function pointerApi({ initial = 'b'.repeat(40), reject = false, concurrent = false } = {}) {
  let current = initial, reads = 0
  const mutations = []
  return { mutations, fetchApi: async (url, options) => {
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    if (!options.method) {
      reads++
      if (!current) return json({}, 404)
      return json({ ref: `refs/heads/${metadata.deliveryBranch}`, object: { type: 'commit', sha: concurrent && reads > 1 ? 'f'.repeat(40) : current } })
    }
    const body = JSON.parse(options.body)
    mutations.push({ url, method: options.method, body })
    if (reject) return json({}, 422)
    current = body.sha
    return json({}, options.method === 'POST' ? 201 : 200)
  } }
}

test('a version answers at its Version URL, and only there or at the canonical origin is a delivery read', async () => {
  const id = '12345678-90ab-4cde-8f01-23456789abcd'
  const version = versionOrigin(metadata, id)
  assert.equal(version, `https://12345678-fixture.${metadata.subdomain}`)
  assert.throws(() => versionOrigin(metadata, 'not-a-version'))
  const calls = []
  const fetchApi = async (url, options) => {
    calls.push(url)
    assert.equal(options.headers['User-Agent'], userAgent, 'Name the client for the Browser Integrity Check')
    assert.ok(!options.headers.Authorization, 'Never send a credential to a public origin')
    return new Response(JSON.stringify(identity), { headers: { 'X-Robots-Tag': 'noindex' } })
  }
  await verifyLiveIdentity(version, metadata, manifest, fetchApi, { requireNoindex: true })
  assert.deepEqual(calls, [`${version}/${identityPath}`])
  for (const origin of [`https://12345678-other.${metadata.subdomain}`, `https://fixture.${metadata.subdomain}`, 'https://12345678.fixture-suffix.pages.dev', 'https://ui.master.co.example.com']) {
    await assert.rejects(verifyLiveIdentity(origin, metadata, manifest, fetchApi), /canonical origin or a Version URL/)
  }
  await verifyLiveIdentity(metadata.origin, metadata, manifest, async () => json(identity))
  await assert.rejects(verifyLiveIdentity(metadata.origin, metadata, manifest, async () => json({ ...identity, revision: 'f'.repeat(40) })))
  await assert.rejects(verifyLiveIdentity(metadata.origin, metadata, manifest, async () => json({ ...identity, schemaVersion: 1 })))
  await assert.rejects(verifyLiveIdentity(metadata.origin, metadata, manifest, async () => json({}, 404)))
})

test('a Version URL requires its real noindex response header while canonical identity does not', async () => {
  const immutable = `https://12345678-fixture.${metadata.subdomain}`
  await assert.rejects(verifyLiveIdentity(immutable, metadata, manifest, async () => json(identity), { requireNoindex: true }), /X-Robots-Tag/)
  await assert.rejects(verifyLiveIdentity(immutable, metadata, manifest, async () => new Response(JSON.stringify(identity), {
    headers: { 'X-Robots-Tag': 'noarchive, notnoindex' }
  }), { requireNoindex: true }), /X-Robots-Tag/)
  await verifyLiveIdentity(immutable, metadata, manifest, async () => new Response(JSON.stringify(identity), {
    headers: { 'X-Robots-Tag': 'noarchive, NoINDEX, nofollow' }
  }), { requireNoindex: true })
  await verifyLiveIdentity(metadata.origin, metadata, manifest, async () => json(identity))
})

test('the canonical identity is polled until the custom domain serves the exact build', async () => {
  let calls = 0
  const waits = []
  await waitForLiveIdentity(metadata.origin, metadata, manifest, {
    fetchApi: async () => ++calls < 3 ? json({ ...identity, revision: 'f'.repeat(40) }) : json(identity),
    wait: async ms => { waits.push(ms) }
  })
  assert.equal(calls, 3)
  assert.deepEqual(waits, [15_000, 15_000])
  await assert.rejects(waitForLiveIdentity(metadata.origin, metadata, manifest, {
    fetchApi: async () => json({ ...identity, revision: 'f'.repeat(40) }), wait: async () => {}, timeout: 0
  }), /identity differs/)
  // A new Version URL can answer 404 before it serves; a Version URL needs its noindex header throughout.
  let polls = 0
  const version = `https://12345678-fixture.${metadata.subdomain}`
  await waitForLiveIdentity(version, metadata, manifest, { requireNoindex: true, wait: async () => {},
    fetchApi: async () => ++polls < 2 ? json({}, 404) : new Response(JSON.stringify(identity), { headers: { 'X-Robots-Tag': 'noindex' } }) })
  assert.equal(polls, 2)
  await assert.rejects(waitForLiveIdentity(version, metadata, manifest, { requireNoindex: true, wait: async () => {}, timeout: 0,
    fetchApi: async () => json(identity) }), /X-Robots-Tag/)
})
