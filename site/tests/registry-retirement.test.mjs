import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import worker from '../worker.js'

const site = fileURLToPath(new URL('../', import.meta.url))
const retired = '/r/layout-arrangements.json'

test('only the retired item bypasses assets, including HEAD and query variants', async () => {
    const env = { ASSETS: { fetch() { throw new Error('Retired item reached static assets') } } }
    for (const method of ['GET', 'HEAD']) for (const query of ['', '?client=registry']) {
        const response = await worker.fetch(new Request(`https://ui.master.co${retired}${query}`, { method }), env)
        assert.equal(response.status, 410)
        assert.equal(response.headers.get('cache-control'), 'no-store')
        assert.equal(response.headers.get('access-control-allow-origin'), '*')
        assert.equal(response.headers.get('x-robots-tag'), 'noindex')
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
        assert.equal(response.headers.get('location'), null)
        if (method === 'HEAD') assert.equal(await response.text(), '')
        else assert.deepEqual(await response.json(), { error: 'Gone', message: 'The layout-arrangements registry item has been removed.' })
    }
    for (const pathname of ['/r/layout-arrangements.json/extra', '/r/layout-arrangements.json/', '/r/layout-unknown.json', '/r/layout-dashboard.json', '/guide/design']) {
        const request = new Request(`https://ui.master.co${pathname}`)
        const response = new Response('asset response', { status: 404 })
        assert.equal(await worker.fetch(request, { ASSETS: { fetch(value) { assert.equal(value, request); return response } } }), response)
    }
    const config = JSON.parse(await readFile(path.join(site, '../wrangler.jsonc'), 'utf8'))
    assert.deepEqual(config.assets.run_worker_first, [retired], 'Only the retired item runs the Worker before the asset lookup')
})

test('the actual Workers dispatch retires a stale asset while preserving static redirects and content', { timeout: 90_000 }, async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'master-ui-retirement-'))
    let serverProcess
    let logs = ''
    try {
        const output = path.join(scratch, 'out')
        // Wrangler watches every file, and macOS cannot start a process from one that holds more than 10,240 open files:
        // leave out the folders no request below reads.
        const source = path.resolve(site, processEnvOutput())
        const unread = ['og', 'preview-styles'].map(name => path.join(source, name))
        await cp(source, output, { recursive: true, filter: file => !unread.includes(file) })
        for (const file of ['_worker.js', '_routes.json']) await assert.rejects(readFile(path.join(output, file)), `A Worker would serve ${file} as an asset`)
        // Reproduce the removed asset still existing in a serving layer: the worker must win.
        await writeFile(path.join(output, retired), JSON.stringify({ name: 'layout-arrangements', files: [{ content: 'stale' }] }))
        // The repository's Worker, serving this copy of the output. Wrangler 4.129's bundled local runtime supports
        // dates through 2026-09-10; this tests standard asset routing and Request/Response APIs, and production keeps its date.
        const config = JSON.parse(await readFile(path.join(site, '../wrangler.jsonc'), 'utf8'))
        const local = path.join(scratch, 'wrangler.json')
        await writeFile(local, JSON.stringify({ ...config, $schema: undefined, routes: undefined, main: path.join(site, 'worker.js'),
            compatibility_date: '2026-09-10', assets: { ...config.assets, directory: output } }))
        const port = await freePort()
        const origin = `http://127.0.0.1:${port}`
        serverProcess = spawn(path.join(site, '../node_modules/.bin/wrangler'), ['dev', '--config', local, '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0', '--persist-to', path.join(scratch, 'state')], {
            cwd: site, env: { ...globalThis.process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe']
        })
        serverProcess.stdout.on('data', chunk => { logs += chunk })
        serverProcess.stderr.on('data', chunk => { logs += chunk })
        let ready = false
        for (let attempt = 0; attempt < 200; attempt++) {
            if (serverProcess.exitCode !== null) throw new Error(`Wrangler exited: ${logs}`)
            try { if ((await fetch(origin + '/guide/design')).status === 200) { ready = true; break } } catch {}
            await new Promise(resolve => setTimeout(resolve, 100))
        }
        assert.ok(ready, `The Worker did not start: ${logs}`)
        for (const method of ['GET', 'HEAD']) {
            const response = await fetch(origin + retired, { method, redirect: 'manual' })
            assert.equal(response.status, 410)
            assert.equal(response.headers.get('cache-control'), 'no-store')
            assert.equal(response.headers.get('access-control-allow-origin'), '*')
            if (method === 'HEAD') assert.equal(await response.text(), '')
            else assert.equal((await response.json()).error, 'Gone')
        }
        for (const name of ['app-shell', 'auto-grid', 'centered', 'dashboard', 'docs', 'holy-grail', 'master-detail', 'page', 'settings']) {
            const response = await fetch(`${origin}/r/layout-${name}.json`, { redirect: 'manual' })
            assert.equal(response.status, 301, name)
            const target = await fetch(new URL(response.headers.get('location'), origin))
            assert.equal(target.status, 200, name)
            assert.ok((await target.json()).files.length > 0, name)
        }
        assert.equal((await fetch(origin + '/r/layout-does-not-exist.json', { redirect: 'manual' })).status, 404)
        // Each matching `_headers` rule adds its value: a second rule for the registry answered `*, *`, which a browser refuses.
        assert.equal((await fetch(origin + '/r/button.json')).headers.get('access-control-allow-origin'), '*')
        assert.equal((await fetch(origin + '/_astro/' + (await readdir(path.join(output, '_astro')))[0])).headers.get('cache-control'), 'public, max-age=31536000, immutable')
        const html = await fetch(origin + '/guide/design.html', { redirect: 'manual' })
        assert.ok([307, 308].includes(html.status), 'A page answers at its address without .html')
        assert.equal(new URL(html.headers.get('location'), origin).pathname, '/guide/design')
        for (const file of ['/_headers', '/_redirects']) assert.equal((await fetch(origin + file)).status, 404, `${file} configures the Worker and is not served`)
        assert.equal(await (await fetch(origin + '/guide/design.md')).text(), await readFile(path.join(output, 'guide/design.md'), 'utf8'))
        for (const [pathname, type] of [
            ['/robots.txt', 'text/plain'], ['/sitemap.xml', 'application/xml'],
            ['/llms.txt', 'text/plain'], ['/tw/llms.txt', 'text/plain'], ['/tw/components/button.md', 'text/markdown']
        ]) {
            for (const method of ['GET', 'HEAD']) {
                const response = await fetch(origin + pathname, { method, redirect: 'manual' })
                assert.equal(response.status, 200, pathname)
                assert.equal(response.headers.get('content-type')?.split(';')[0], type, pathname)
                if (pathname.endsWith('.md') || pathname.endsWith('llms.txt')) assert.equal(response.headers.get('access-control-allow-origin'), '*', pathname)
                if (method === 'GET') assert.equal(await response.text(), await readFile(path.join(output, pathname), 'utf8'))
            }
        }
        // A Markdown edition names its web page as the one to list; the sample pictures' credits have none.
        const header = async (pathname, name) => {
            const response = await fetch(origin + pathname)
            assert.equal(response.status, 200, pathname)
            await response.arrayBuffer()
            return response.headers.get(name)
        }
        assert.equal(await header('/guide/design.md', 'link'), '<https://ui.master.co/guide/design>; rel="canonical"')
        assert.equal(await header('/tw/components/button.md', 'link'), '<https://ui.master.co/tw/components/button>; rel="canonical"')
        assert.equal(await header('/demo/CREDITS.md', 'link'), null)
        for (const pathname of ['/llms.txt', '/tw/llms.txt', '/robots.txt']) assert.equal((await header(pathname, 'content-type')).toLowerCase(), 'text/plain; charset=utf-8', pathname)
        // A panel's highlighted code is part of a page and is not listed; pages and their documents are not held back.
        const [code] = await readdir(path.join(output, 'preview-code'))
        assert.equal(await header('/preview-code/' + code, 'x-robots-tag'), 'noindex')
        assert.equal(await header('/preview-code/' + code, 'cache-control'), 'public, max-age=31536000, immutable')
        for (const pathname of ['/guide/design', '/guide/design.md', '/llms.txt']) assert.equal(await header(pathname, 'x-robots-tag'), null, pathname)
        const guide = await fetch(origin + '/tw/guide', { redirect: 'manual' })
        assert.equal(guide.status, 302)
        assert.equal(new URL(guide.headers.get('location'), origin).pathname, '/tw/guide/introduction')
        const missing = await fetch(origin + '/tw/components/unknown-component')
        assert.equal(missing.status, 404)
        assert.match(await missing.text(), /<html lang="zh-TW"/)
    } finally {
        if (serverProcess && serverProcess.exitCode === null) {
            serverProcess.kill('SIGTERM')
            await new Promise(resolve => serverProcess.once('exit', resolve))
        }
        await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
})

function processEnvOutput() { return globalThis.process.env.MASTER_UI_SITE_OUTPUT || 'out' }
async function freePort() {
    const server = createServer()
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = server.address().port
    await new Promise(resolve => server.close(resolve))
    return port
}
