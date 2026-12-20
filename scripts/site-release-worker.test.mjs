import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { appendFileSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { assertWorkerConfig, deployVersion, runWrangler, uploadVersion } from './site-release-worker.mjs'

const metadata = { repository: 'master-co/ui', revision: 'a'.repeat(40), releaseRevision: 'a'.repeat(40), version: '0.0.7', tag: 'v0.0.7',
  channel: 'main', worker: 'fixture', subdomain: 'fixture-account.workers.dev', origin: 'https://ui.master.co' }
const env = { CLOUDFLARE_API_TOKEN: 'fixture-token', CLOUDFLARE_ACCOUNT_ID: 'fixture-account' }
const id = '12345678-90ab-4cde-8f01-23456789abcd'

/** A Wrangler that writes the given entries to its output file and the given text to its standard output. */
function wrangler(respond) {
  const calls = []
  const spawnProcess = (bin, args, options) => {
    calls.push({ bin, args, options })
    const child = new EventEmitter()
    child.stdout = options.stdio[1] === 'pipe' ? new PassThrough() : null
    queueMicrotask(() => {
      const { entries = [], stdout = '', code = 0 } = respond(args)
      for (const entry of entries) appendFileSync(options.env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify(entry) + '\n')
      child.stdout?.end(stdout)
      setImmediate(() => child.emit('exit', code))
    })
    return child
  }
  return { calls, spawnProcess }
}

test('the Worker configuration names this Worker, its script and the verified output', () => {
  const config = { name: 'fixture', main: 'site/worker.js', assets: { directory: 'site/out', binding: 'ASSETS' } }
  assertWorkerConfig(config, metadata)
  for (const wrong of [{ name: 'other' }, { main: 'site/public/_worker.js' }, { assets: { directory: 'site/dist', binding: 'ASSETS' } },
    { assets: { directory: 'site/out' } }, { pages_build_output_dir: 'site/out' }]) {
    assert.throws(() => assertWorkerConfig({ ...config, ...wrong }, metadata))
  }
})

test('Wrangler gets the Cloudflare credentials from the environment and an output file of its own', async () => {
  const fake = wrangler(() => ({ entries: [{ type: 'version-upload', worker_name: 'fixture', version_id: id, preview_url: `https://12345678-fixture.${metadata.subdomain}` }] }))
  assert.deepEqual(await uploadVersion(metadata, { env, spawnProcess: fake.spawnProcess }), { versionId: id, url: `https://12345678-fixture.${metadata.subdomain}` })
  const [{ bin, args, options }] = fake.calls
  assert.match(bin, /node_modules\/\.bin\/wrangler$/)
  assert.deepEqual(args, ['versions', 'upload', '--tag', 'v0.0.7', '--message', `v0.0.7 ${metadata.revision}`])
  assert.ok(!args.join(' ').includes('fixture-token'), 'The token never reaches the command line')
  assert.equal(options.env.CLOUDFLARE_API_TOKEN, 'fixture-token')
  assert.match(options.env.WRANGLER_OUTPUT_FILE_PATH, /master-ui-wrangler-/)
  for (const name of Object.keys(env)) {
    await assert.rejects(runWrangler(['whoami'], { env: { ...env, [name]: '' }, spawnProcess: fake.spawnProcess }), new RegExp(name))
  }
  await assert.rejects(runWrangler(['whoami'], { env, spawnProcess: wrangler(() => ({ code: 1 })).spawnProcess }), /failed \(exit 1\)/)
})

test('an upload proves its Worker, its version and a Version URL of the expected shape', async () => {
  const upload = entry => uploadVersion(metadata, { env, spawnProcess: wrangler(() => ({ entries: [{ type: 'version-upload', worker_name: 'fixture', version_id: id,
    preview_url: `https://12345678-fixture.${metadata.subdomain}`, ...entry }] })).spawnProcess })
  await upload({ preview_url: `https://12345678-fixture.${metadata.subdomain}/` })
  await assert.rejects(upload({ worker_name: 'other' }), /different Worker/)
  await assert.rejects(upload({ version_id: 'latest' }), /invalid version id/)
  await assert.rejects(upload({ preview_url: null }), /preview_urls/)
  await assert.rejects(upload({ preview_url: `https://12345678-other.${metadata.subdomain}` }), /preview_urls/)
  await assert.rejects(uploadVersion(metadata, { env, spawnProcess: wrangler(() => ({ entries: [] })).spawnProcess }), /no uploaded version/)
})

test('a deployment is read back: all traffic goes to the verified version', async () => {
  const deploy = versions => deployVersion(metadata, id, { env, spawnProcess: wrangler(args => args[0] === 'versions'
    ? { entries: [{ type: 'version-deploy', worker_name: 'fixture', deployment_id: id, version_traffic: {} }] }
    : { stdout: JSON.stringify({ id: 'f0000000-1234-4234-8234-123456789abc', versions }) }).spawnProcess })
  assert.deepEqual(await deploy([{ version_id: id, percentage: 100 }]), { deploymentId: 'f0000000-1234-4234-8234-123456789abc' })
  await assert.rejects(deploy([{ version_id: id, percentage: 90 }, { version_id: 'f0000000-1234-4234-8234-123456789abc', percentage: 10 }]), /all traffic/)
  await assert.rejects(deploy([{ version_id: 'f0000000-1234-4234-8234-123456789abc', percentage: 100 }]), /all traffic/)
  await assert.rejects(deployVersion(metadata, 'latest', { env }), /match/)
})
