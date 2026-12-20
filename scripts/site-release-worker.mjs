import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { releaseMetadata } from './site-manifest.mjs'
import { versionOrigin } from './site-release-github.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const wranglerBin = path.join(root, 'node_modules/.bin/wrangler')
const versionId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/

/** The Worker the repository configures: its name and the verified output it serves. */
export function assertWorkerConfig(config, metadata) {
  releaseMetadata(metadata)
  assert.equal(config.name, metadata.worker, 'wrangler.jsonc names a different Worker')
  assert.equal(config.main, 'site/worker.js', 'The Worker runs the site worker')
  assert.equal(config.assets?.directory, 'site/out', 'The Worker serves the verified output directory')
  assert.equal(config.assets.binding, 'ASSETS', 'The site worker reads assets through ASSETS')
  assert.equal(config.pages_build_output_dir, undefined, 'A Worker configuration has no Pages output directory')
}

/**
 * Runs Wrangler with an output file of its own and returns that command's entries, with its standard output when
 * `capture` is set. Wrangler reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the environment; neither
 * is ever printed or recorded.
 */
export async function runWrangler(args, { spawnProcess = spawn, env = process.env, capture = false } = {}) {
  for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) assert.ok(env[name], `${name} is required to deliver the site`)
  const directory = await mkdtemp(path.join(tmpdir(), 'master-ui-wrangler-'))
  const output = path.join(directory, 'output.json')
  try {
    let stdout = ''
    const code = await new Promise((resolve, reject) => {
      const child = spawnProcess(wranglerBin, args, { cwd: root, stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
        env: { ...env, CI: 'true', WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: output } })
      child.stdout?.on('data', chunk => { stdout += chunk })
      child.once('error', reject)
      child.once('exit', resolve)
    })
    assert.equal(code, 0, `wrangler ${args.slice(0, 2).join(' ')} failed (exit ${code})`)
    let text = ''
    try { text = await readFile(output, 'utf8') } catch (error) { if (error.code !== 'ENOENT') throw error }
    return { entries: text.split('\n').filter(Boolean).map(line => JSON.parse(line)), stdout }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/**
 * Uploads the verified output as a new version of the Worker, without serving it: the version answers only at its
 * own Version URL until `deployVersion` sends traffic to it. Assets Cloudflare already holds are not sent again.
 */
export async function uploadVersion(metadata, options = {}) {
  releaseMetadata(metadata)
  const { entries } = await runWrangler(['versions', 'upload', '--tag', metadata.tag, '--message', `${metadata.tag} ${metadata.revision}`], options)
  const uploads = entries.filter(entry => entry.type === 'version-upload')
  assert.equal(uploads.length, 1, 'Wrangler reported no uploaded version')
  const [entry] = uploads
  assert.equal(entry.worker_name, metadata.worker, 'Wrangler uploaded a different Worker')
  assert.match(entry.version_id ?? '', versionId, 'Wrangler reported an invalid version id')
  const url = versionOrigin(metadata, entry.version_id)
  assert.equal(entry.preview_url?.replace(/\/$/, ''), url, 'The version has no Version URL of the expected shape; enable preview_urls')
  return { versionId: entry.version_id, url }
}

/** Sends all of the Worker's traffic to one verified version. The previous version keeps serving until it succeeds. */
export async function deployVersion(metadata, version, options = {}) {
  releaseMetadata(metadata)
  assert.match(version ?? '', versionId)
  const { entries } = await runWrangler(['versions', 'deploy', `${version}@100%`, '--yes', '--message', `${metadata.tag} ${metadata.revision}`], options)
  const deploys = entries.filter(entry => entry.type === 'version-deploy')
  assert.equal(deploys.length, 1, 'Wrangler reported no deployment')
  assert.equal(deploys[0].worker_name, metadata.worker, 'Wrangler deployed a different Worker')
  return verifyDeployment(metadata, version, options)
}

/** Reads the Worker's current deployment back: all of its traffic must go to the verified version. */
export async function verifyDeployment(metadata, version, options = {}) {
  const { stdout } = await runWrangler(['deployments', 'status', '--json'], { ...options, capture: true })
  const deployment = JSON.parse(stdout)
  assert.match(deployment.id ?? '', versionId, 'Cloudflare reported an invalid deployment id')
  assert.deepEqual(deployment.versions?.map(({ version_id, percentage }) => ({ version_id, percentage })), [{ version_id: version, percentage: 100 }],
    'The current deployment does not send all traffic to the verified version')
  return { deploymentId: deployment.id }
}
