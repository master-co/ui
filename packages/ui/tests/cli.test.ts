import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The command a project runs: it looks up contracts, checks markup and takes ownership of a component. */
const bin = fileURLToPath(new URL('../bin/master-ui.js', import.meta.url))
function project() {
  const cwd = mkdtempSync(join(tmpdir(), 'master-ui-'))
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' })
    return { status: result.status, out: result.stdout, err: result.stderr }
  }
  return { cwd, run, read: (file: string) => readFileSync(join(cwd, file), 'utf8'), write: (file: string, content: string) => writeFileSync(join(cwd, file), content), has: (file: string) => existsSync(join(cwd, file)), remove: () => rmSync(cwd, { recursive: true, force: true }) }
}

test('list and contract answer from the contracts', () => {
  const { run, remove } = project()
  try {
    assert.match(run('list').out, /^button\s+A raised control/m)
    assert.equal(JSON.parse(run('contract', 'btn-primary').out).name, 'button', 'a class name finds its contract')
    assert.equal(run('contract', 'nothing-like-this').status, 1)
    const help = run()
    assert.match(help.out, /master-ui own/)
    assert.doesNotMatch(help.out, /^import /m, 'help prints the header comment and nothing after it')
  } finally { remove() }
})

test('check reports what breaks a contract and fails the command', () => {
  const { run, write, remove } = project()
  try {
    write('good.html', '<button type="button" class="btn btn-primary">Save</button>')
    assert.equal(run('check', 'good.html').status, 0)
    write('bad.html', '<button class="btn-primary">Save</button>\n<div class="dialog"></div>')
    const bad = run('check', 'bad.html', '--json')
    assert.equal(bad.status, 1)
    assert.deepEqual(JSON.parse(bad.out).results[0].diagnostics.map((diagnostic: { code: string }) => diagnostic.code).sort(), ['element', 'label', 'missing-base'])
  } finally { remove() }
})

test('find answers a job with components and with the blocks and pages that have it ready', () => {
  const { run, remove } = project()
  try {
    const first = (...words: string[]) => run('find', ...words, '--limit=4').out.split('\n').map(line => line.split(' ')[0])
    assert.equal(first('snackbar')[0], 'toast', 'a name another library gives it')
    assert.equal(first('date', 'picker')[0], 'calendar')
    assert.equal(first('dropdown')[0], 'select')
    assert.ok(first('invite', 'a', 'teammate').includes('block/members'), 'a job that is a block')
    assert.ok(first('app', 'with', 'sidebar').includes('shell'))
    assert.equal(run('find', 'xylophone').status, 1)
    assert.match(run('find', 'phone', 'number', 'input').out, /^input .*Markup: example input phone\.$/m, 'an example that does the job is named')
    assert.equal(JSON.parse(run('find', 'snackbar', '--json').out)[0].name, 'toast')
  } finally { remove() }
})

test('read prints a contract as text, once for its name and a class of it, and names what else it is used for', () => {
  const { run, write, remove } = project()
  try {
    const table = run('read', 'table', 'table-grid-row').out
    assert.equal(table.match(/^# table: /gm)?.length, 1)
    assert.match(table, /^- table-stack \(with table-grid; one stack at a time\): /m)
    assert.match(table, /^Script: optional, @master\/ui\/behaviors\/table\.js$/m)
    assert.match(table, /master-ui example table <name>.*grid \(Table grid\)/)
    assert.match(run('read', 'alert').out, /<svg class="icon alert-icon" viewBox="0 0 16 16"/, 'markup to paste has its drawings')
    write('package.json', '{ "dependencies": { "react": "19" } }')
    const react = run('read', 'alert').out
    assert.match(react, /<svg class="icon alert-icon" data-icon="16\/alert-triangle" aria-hidden="true"><\/svg>/, 'a project that imports icons reads their names')
    assert.match(react, /@master\/icons-react\/native\/16\/soft\/plus/)
    assert.match(run('read', 'members').err, /master-ui example members/)
    const some = run('read', 'textarea', 'nothing-like-this', 'badge')
    assert.equal(some.status, 1)
    assert.match(some.out, /^# input: [\s\S]*^# badge: /m, 'one name that is not there does not keep the others from being read')
    assert.match(some.err, /"textarea" is in input[\s\S]*No contract is named "nothing-like-this"/)
  } finally { remove() }
})

test('read says what a script takes, and in a project with a framework what its component takes', () => {
  const { run, write, remove } = project()
  try {
    const chart = run('read', 'chart').out
    assert.match(chart, /^Its options, in chart\(element, options\):\n- type\?: ChartType/m)
    assert.match(chart, /^ChartSeries:\n- name: string/m)
    assert.match(chart, /written by the script or the component from its options.*chart-plot/)
    assert.ok(chart.length < 24_000, 'an agent is shown it whole')
    for (const [framework, version, said] of [['react', '19', /interface MenuProps[\s\S]*items: MenuItem\[\]/], ['svelte', '5', /type MenuItem =[\s\S]*context\?: HTMLElement \| null/], ['vue', '3', /defineProps<\{[\s\S]*items: MenuItem\[\][\s\S]*defineSlots/]] as const) {
      write('package.json', JSON.stringify({ dependencies: { [framework]: version } }))
      const menu = run('read', 'menu').out
      assert.match(menu, /"npx master-ui add menu" copies/)
      assert.match(menu, said, framework)
      assert.doesNotMatch(menu, /useEffect|\$props\(\)|watchEffect/, `${framework}: the source is not printed`)
    }
    const password = run('read', 'password').out
    assert.match(password, /^# input: /m, 'a component answers by its own name')
    assert.match(password, /"npx master-ui add password"/)
    assert.doesNotMatch(password, /"npx master-ui add field"/)
  } finally { remove() }
})

test('read prints the part of a contract a class belongs to, and shortens a long one until it is asked for whole', () => {
  const { run, remove } = project()
  try {
    const group = run('read', 'btn-group').out
    assert.match(group, /This is the part you named\. The contract also has .*btn/)
    assert.doesNotMatch(group, /^- btn-primary /m)
    assert.match(run('read', 'btn-group', 'button').out, /^- btn-primary /m)
    const whole = 'The nodes stay where they are in the document'
    assert.ok(run('read', 'table').out.includes(whole), 'read by itself, a contract is whole')
    const several = run('read', 'table', 'segmented', 'empty', 'skeleton').out
    assert.ok(!several.includes(whole))
    assert.match(several, /"master-ui read table --full" prints them whole/)
    assert.ok(run('read', 'table', 'segmented', 'empty', 'skeleton', '--full').out.includes(whole))
    const many = run('read', 'dialog', 'table', 'input', 'schedule', 'badge').out
    assert.ok(many.length < 30_000, 'an agent is shown all of it')
    assert.match(many, /Not printed, since the ones above are as much as is read at once: "master-ui read [a-z ]*badge"/)
  } finally { remove() }
})

test('example prints a block whole, lists the examples of a component and prints the one that is named', () => {
  const { run, remove } = project()
  try {
    const members = run('example', 'members')
    assert.equal(members.status, 0, members.err)
    assert.match(members.out, /<section class="container-inline/)
    assert.doesNotMatch(members.out, /data-icon=/, 'the drawings are back')
    assert.match(run('example', 'members', '--icons=names').out, /data-icon="16\/plus"/)
    const list = run('example', 'table')
    assert.equal(list.status, 0)
    assert.match(list.out, /^  grid  Table grid$/m)
    assert.match(list.out, /<table class="table"/, 'the first of them is there to copy')
    for (const named of [['table', 'stack-sm'], ['table-stack-sm']]) assert.match(run('example', ...named).out, /^<!-- table [\w-]+: .+ -->[\s\S]*table-stack-sm/m, 'a class it shows names an example')
    assert.match(run('example', 'table', 'grid').out, /class="table-grid/)
    assert.match(run('example', 'page/calendar').out, /^# Calendar/m)
    assert.match(run('example', 'table', 'nothing').err, /It has:/)
    assert.equal(run('example', 'nothing-like-this').status, 1)
    const chat = run('example', 'ai-chat', '--icons=names').out
    assert.ok(chat.length < 24_000)
    assert.match(chat, /Its scripts are left out for their length: ai-chat\/main\.js/)
    const scripts = run('example', 'ai-chat', '--files').out
    assert.match(scripts, /^\/\/ ai-chat\/main\.js$/m)
    assert.doesNotMatch(scripts, /<section/)
    assert.equal(run('example', 'members', '--files').status, 1)
  } finally { remove() }
})

test('a command answers --help with its own lines and does nothing else', () => {
  const { run, remove } = project()
  try {
    const help = run('check', '--help')
    assert.equal(help.status, 0)
    assert.match(help.out, /^master-ui check /)
    assert.doesNotMatch(help.out, /files checked|master-ui init/)
  } finally { remove() }
})

test('check reports a class that nothing defines and says how it is written', () => {
  const { cwd, run, write, remove } = project()
  try {
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(cwd, 'node_modules'), 'dir')
    write('package.json', '{ "dependencies": { "@master/css": "*" } }')
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';\n@theme { --color-lagoon: oklch(60% .1 200); }\n@utility glow { box-shadow: 0 0 1rem red; }\n.shelf { gap: 1rem; }')
    write('app.js', 'document.querySelector(".hook").classList.add("found")')
    write('good.html', '<div class="flex flex-col gap-md fg-lagoon glow shelf hook found js-tab fg-text-muted:hover@md (list-style:none)"></div>')
    const good = run('check', '--strict')
    assert.equal(good.status, 0, good.out)
    write('bad.html', '<div class="flex:col gap:md w(full) h(7rem) [--x:1px] size(2rem)"><p class="flex:col ghost btn-lg@md fg-text-muted:hovr">a</p></div>')
    const results = JSON.parse(run('check', 'bad.html', '--strict', '--json').out).results[0].diagnostics as { code: string, className: string, message: string, severity: string }[]
    const said = (name: string) => results.find(diagnostic => diagnostic.className === name)!
    assert.deepEqual([...new Set(results.map(diagnostic => diagnostic.code))], ['undefined-class'])
    for (const [name, instead] of Object.entries({ 'flex:col': 'flex-col', 'gap:md': 'gap-md', 'w(full)': 'w-full', 'h(7rem)': 'h(112)', '[--x:1px]': '(--x:1px)', 'size(2rem)': 'w(32) h(32)' })) {
      assert.match(said(name).message, new RegExp(`Write "${instead.replace(/[()]/g, '\\$&')}"`))
      assert.equal(said(name).severity, 'error')
    }
    assert.match(said('flex:col').message, /and 1 more in this file/)
    assert.match(said('btn-lg@md').message, /Only a utility takes a state or a condition/)
    assert.match(said('fg-text-muted:hovr').message, /no state CSS has/)
    assert.equal(said('ghost').severity, 'warning', 'a plain name may be a hook')
    assert.equal(run('check', 'bad.html').status, 0, 'warnings alone do not fail a project that is not strict')
  } finally { remove() }
})

test('check reports a utility that shows what is hidden, and an icon that was never drawn', () => {
  const { cwd, run, write, remove } = project()
  try {
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(cwd, 'node_modules'), 'dir')
    write('package.json', '{ "dependencies": { "@master/css": "*" } }')
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';')
    const said = (markup: string) => {
      write('page.html', markup)
      return (JSON.parse(run('check', 'page.html', '--strict', '--json').out).results as { diagnostics: { code: string, className: string, message: string }[] }[]).flatMap(({ diagnostics }) => diagnostics)
    }
    for (const [markup, instead] of [
      ['<div class="flex gap-md" hidden>a</div>', 'add "hidden\\[hidden\\]" beside it'],
      ['<div class="popover grid" id="a" popover>a</div>', 'write "grid:popover-open"'],
      ['<dialog class="dialog flex" aria-label="a">a</dialog>', 'write "flex:open"'],
      ['<div class="shell"><aside class="shell-sidebar flex">a</aside><main class="shell-main">b</main></div>', '"shell-sidebar" where its stylesheet takes it off the page'],
    ]) {
      const found = said(markup)
      assert.deepEqual(found.map(({ code }) => code), ['never-hidden'], markup)
      assert.match(found[0].message, new RegExp(instead))
    }
    for (const markup of [
      '<div class="flex hidden[hidden]" hidden>a</div>', '<div class="flex:not([hidden])" hidden>a</div>', '<div class="popover grid:popover-open" id="a" popover>a</div>',
      '<div class="flex@md" hidden>a</div>', '<div class="flex" hidden="until-found">a</div>', '<div class="flex">a</div>', '<p class="own" hidden>a</p><style>.own { color: red }</style>',
      '<style>[hidden] { display: none !important }</style><div class="flex" hidden>a</div>',
    ]) assert.deepEqual(said(markup).map(({ code }) => code), [], markup)
    const icon = said('<svg class="icon" data-icon="16/plus" aria-hidden="true"></svg>')
    assert.deepEqual(icon.map(({ code }) => code), ['undrawn-icon'])
    assert.match(icon[0].message, /@master\/icons\/icons\/16\/soft\/plus\.svg/)
    assert.deepEqual(said('<svg class="icon" data-icon="16/plus" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10"/></svg>'), [])
  } finally { remove() }
})

test('check says when no file of the project loads the library', () => {
  const { run, write, remove } = project()
  try {
    const codes = (...paths: string[]) => (JSON.parse(run('check', ...paths, '--json').out).results as { diagnostics: { code: string, severity: string }[] }[]).flatMap(({ diagnostics }) => diagnostics.map(({ code, severity }) => `${severity} ${code}`))
    write('page.html', '<button type="button" class="btn">Save</button>\n<button type="button" class="btn">Send</button>')
    write('app.css', '')
    write('app.js', 'import { menu } from \'@master/ui/behaviors/menu.js\'')
    assert.deepEqual(codes(), ['warning not-loaded'], 'once, and the behaviors load no stylesheet')
    assert.deepEqual(codes('page.html'), [], 'some of the files say nothing of the others')
    for (const [file, content] of [['app.css', '@import \'@master/ui\';'], ['layout.html', '<link rel="stylesheet" href="/vendor/standalone.css">'], ['vite.config.js', 'export default { css: [\'@master/ui\'] }']]) {
      write('app.css', '')
      write(file, content)
      assert.deepEqual(codes(), [], file)
      write(file, '')
    }
    write('page.html', '<p class="intro">a</p>')
    assert.deepEqual(codes(), [], 'a project without a class of the library needs nothing')
  } finally { remove() }
})

test('check leaves the library\'s own built stylesheet alone, wherever a project copies it', () => {
  const { cwd, run, write, remove } = project()
  try {
    mkdirSync(join(cwd, 'public/styles'), { recursive: true })
    write('page.html', '<link rel="stylesheet" href="/styles/master-ui.css">\n<button type="button" class="btn">Save</button>')
    write('public/styles/master-ui.css', readFileSync(new URL('../dist/standalone.css', import.meta.url), 'utf8'))
    const { out, status } = run('check', '--strict')
    assert.equal(status, 0, out.slice(0, 600))
    assert.match(out, /0 errors, 0 warnings/)
  } finally { remove() }
})

test('check says when the project\'s stylesheets do not compile, and what it left out', () => {
  const { cwd, run, write, remove } = project()
  try {
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(cwd, 'node_modules'), 'dir')
    write('package.json', '{ "dependencies": { "@master/css": "*" } }')
    write('page.html', '<div class="flex:col">a</div>')
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';\n@import \'./gone.css\';')
    const { out, err } = run('check', '--strict')
    assert.match(out, /0 errors/)
    assert.match(err, /stylesheets could not be compiled.*were not looked for/s)
    const json = run('check', '--json')
    assert.match(JSON.parse(json.out).skipped, /could not be compiled/, 'and stdout is still JSON alone')
    write('app.css', '@import \'@master/css/index.css\';\n@import \'@master/ui\';')
    assert.match(run('check', '--strict').err, /No \.css file has the line/, 'nor is one the compiler does not find')
    write('app.css', '@import \'@master/ui/standalone.css\';')
    assert.equal(run('check', '--strict').err, '', 'a project without Master CSS is told nothing of it')
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';')
    const whole = run('check', '--strict')
    assert.match(whole.out, /undefined-class.*flex-col/)
    assert.equal(whole.err, '')
  } finally { remove() }
})

test('check says the same of a file by itself as of the whole project', () => {
  const { cwd, run, write, remove } = project()
  try {
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(cwd, 'node_modules'), 'dir')
    write('package.json', '{ "dependencies": { "@master/css": "*" } }')
    mkdirSync(join(cwd, 'src/themes.css'), { recursive: true })
    symlinkSync(join(cwd, 'nowhere.css'), join(cwd, 'src/gone.css'))
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';')
    write('src/App.vue', '<script setup>document.querySelector(\'.hook-a\')</script>\n<template><Child /></template>\n<style>.app-title { color: red }\n[hidden] { display: none !important }</style>')
    write('src/Child.vue', '<template><p class="app-title hook-a">a</p><p class="flex" hidden>b</p></template>')
    for (const paths of [[], ['src/Child.vue']]) {
      const { status, out, err } = run('check', ...paths)
      assert.equal(status, 0, `${paths}: ${out}${err}`)
      assert.match(out, /0 errors, 0 warnings/)
    }
  } finally { remove() }
})

test('a contract of the project\'s that leaves fields out is found and read', () => {
  const { cwd, run, write, remove } = project()
  try {
    mkdirSync(join(cwd, 'ui'))
    write('package.json', JSON.stringify({ dependencies: { react: '^19' } }))
    write('ui/price-tag.json', JSON.stringify({ name: 'price-tag', title: 'Price tag', tier: 'component', keywords: 'cost', classes: [{ name: 'price-tag', kind: 'root' }] }))
    assert.match(run('find', 'price', 'tag').out, /price-tag/)
    assert.equal(run('find', 'dialog').status, 0)
    const { out, status } = run('read', 'price-tag')
    assert.equal(status, 0)
    assert.ok(!out.includes('undefined'), out)
    write('master-ui.json', JSON.stringify({ contracts: [null, 'ui'], material: { stylesheets: [], samples: ['ui'] } }))
    assert.equal(run('check').status, 0)
  } finally { remove() }
})

test('a stylesheet whose contract is not written yet is named, and keeps no other from being read', () => {
  const root = mkdtempSync(join(tmpdir(), 'master-ui-package-'))
  const source = fileURLToPath(new URL('..', import.meta.url))
  try {
    // The package as it stands, but for its own code, which finds the package by where it is itself, and one contract.
    for (const entry of readdirSync(source)) {
      if (entry === 'bin' || entry === 'check') cpSync(join(source, entry), join(root, entry), { recursive: true })
      else if (entry !== 'components') symlinkSync(join(source, entry), join(root, entry))
    }
    mkdirSync(join(root, 'components'))
    for (const file of readdirSync(join(source, 'components'))) if (file !== 'kbd.json') symlinkSync(join(source, 'components', file), join(root, 'components', file))
    const run = (...args: string[]) => {
      const result = spawnSync(process.execPath, [join(root, 'bin/master-ui.js'), ...args], { cwd: root, encoding: 'utf8' })
      return { status: result.status, out: result.stdout, err: result.stderr }
    }
    const read = run('read', 'badge', 'kbd')
    assert.match(read.out, /^# badge: /)
    assert.equal(read.err.trim(), '"kbd" has a stylesheet and no contract: components/kbd.json is not in the package.')
    assert.equal(run('example', 'badge').status, 0)
    assert.equal(run('list').status, 0)
    assert.deepEqual(run('own', 'kbd'), { status: 1, out: '', err: '"kbd" has a stylesheet and no contract: components/kbd.json is not in the package.\n' })
    assert.equal(existsSync(join(root, 'ui')), false, 'nothing is written')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('read prints each part of one contract that is named', () => {
  const { run, remove } = project()
  try {
    for (const [a, b] of [['well', 'tray'], ['ins', 'del']]) {
      const { out } = run('read', a, b)
      for (const name of [a, b]) assert.match(out, new RegExp(`^- ${name}[ (:]`, 'm'), `${a} ${b}: ${name}`)
    }
  } finally { remove() }
})

test('check reads a condition written as a comparison, in a static class and in an expression', () => {
  const { cwd, run, write, remove } = project()
  try {
    symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(cwd, 'node_modules'), 'dir')
    write('package.json', '{ "dependencies": { "@master/css": "*" } }')
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui\';')
    write('page.html', '<p class="hidden@container(>=720)">a</p><p class="flex@>=720">b</p><p class="hidden@container(sm) text-base font-normal">c</p>')
    write('page.tsx', 'export const Page = () => <p className={open ? \'hidden@container(>=45rem)\' : `gap-md ${label === \'a < b\' ? \'x\' : \'\'}`}>a</p>')
    const results = (JSON.parse(run('check', '--strict', '--json').out).results as { diagnostics: { code: string, className: string, message: string }[] }[]).flatMap(({ diagnostics }) => diagnostics)
    const instead = Object.fromEntries(results.map(({ className, message }) => [className, /Write "([^"]+)"/.exec(message)?.[1]]))
    assert.deepEqual(instead, {
      'hidden@container(>=720)': 'hidden@container(width>=720px)', 'flex@>=720': 'flex@media(width>=720px)', 'hidden@container(sm)': 'hidden@container(--sm)',
      'text-base': 'text-md', 'font-normal': 'font-regular', 'hidden@container(>=45rem)': 'hidden@container(width>=45rem)', x: undefined,
    })
  } finally { remove() }
})

test('check accepts absolute files and directories and reads each match once', () => {
  const { cwd, run, write, remove } = project()
  try {
    mkdirSync(join(cwd, 'views'))
    write('views/page.html', '<button class="btn-primary">Save</button>')
    const file = join(cwd, 'views', 'page.html')
    const absolute = run('check', file, join(cwd, 'views'), 'views/*.html', '--json')
    const relative = run('check', 'views/page.html', '--json')
    assert.equal(absolute.status, 1, absolute.err)
    assert.equal(absolute.out, relative.out)
    assert.equal(JSON.parse(absolute.out).files, 1)
  } finally { remove() }
})

test('check fails on a path or a glob that names no file, as on paths passed as one argument', () => {
  const { cwd, run, write, remove } = project()
  try {
    mkdirSync(join(cwd, 'views'))
    write('views/page.html', '<button type="button" class="btn">Save</button>')
    const missing = run('check', 'views/page.html', 'views/gone.html')
    assert.equal(missing.status, 1)
    assert.match(missing.err, /"views\/gone\.html" names no file/)
    const joined = run('check', 'views/page.html views/other.html')
    assert.equal(joined.status, 1, 'two paths in one argument are one path that is not there')
    assert.match(joined.err, /Pass each path as its own argument/)
    assert.equal(run('check', 'views/*.vue').status, 1, 'a glob that matches nothing')
    assert.equal(run('check', 'views').status, 0, 'a directory with nothing wrong in it passes')
    mkdirSync(join(cwd, 'empty'))
    assert.equal(run('check', 'empty').status, 0, 'and so does an empty one: the path is there')
  } finally { remove() }
})

test('check reports a stylesheet of the library that is loaded twice', () => {
  const { run, write, remove } = project()
  try {
    // One route: the whole library, with the example in a comment and the theme beside it left alone.
    write('app.css', '/* @import \'@master/ui/components/button.css\'; */\n@import \'@master/css\';\n@import \'@master/ui\' layer(components);\n@import \'@master/ui/themes/paper.css\';')
    write('page.html', '<button type="button" class="btn">Save</button>')
    assert.equal(run('check').status, 0)

    // The other route beside it: a module imports one stylesheet.
    write('field.ts', 'import \'@master/ui/components/input.css\'\n')
    const mixed = run('check', '--json')
    assert.equal(mixed.status, 1)
    assert.deepEqual(JSON.parse(mixed.out).results.map((result: { file: string, diagnostics: { code: string }[] }) => [result.file, ...result.diagnostics.map(diagnostic => diagnostic.code)]), [['field.ts', 'mixed-imports']])

    // A CSS @import of one stylesheet is reported with its file, and the module import to write instead.
    write('app.css', '@import \'@master/css\';\n@import \'@master/ui/theme.css\';\n@import \'@master/ui/components/button.css\';')
    const included = run('check')
    assert.equal(included.status, 1)
    assert.match(included.out, /^app\.css:3:1 error stylesheet-import .*import '@master\/ui\/components\/button\.css'\./m)
    assert.doesNotMatch(included.out, /mixed-imports/, 'with the whole library gone, the module import is the one route')
    assert.equal(run('check', 'page.html').status, 0, 'a path names what is read')
  } finally { remove() }
})

test('check leaves alone the entry init writes, and reports a module import beside it', () => {
  const { run, write, remove } = project()
  try {
    assert.equal(run('init').status, 0)
    write('app.css', '@import \'@master/css\';\n@import \'./ui/index.css\';')
    assert.equal(run('own', 'menu').status, 0)
    const clean = run('check')
    assert.equal(clean.status, 0, clean.out)
    write('field.ts', 'import \'@master/ui/components/input.css\'\n')
    assert.match(run('check').out, /^field\.ts:1:1 error mixed-imports .*ui\/index\.css imports all of Master UI/m)
  } finally { remove() }
})

test('check reports a project rule that redraws a component, and a surface painted by hand', () => {
  const { cwd, run, write, remove } = project()
  try {
    write('page.html', '<button type="button" class="btn action-outline">Save</button>')
    write('app.css', '@import \'@master/ui\';')
    write('site.css', '.action-outline { background: none; margin-inline: auto; }\n.btn { --btn-height: 2rem; }\n.panel-box { background: var(--color-surface-tray); border-radius: 1rem; }')
    const loose = run('check', '--json')
    assert.equal(loose.status, 0, 'both are warnings without a material')
    assert.deepEqual(JSON.parse(loose.out).results.flatMap((result: { file: string, diagnostics: { code: string, line: number }[] }) => result.diagnostics.map(diagnostic => `${result.file}:${diagnostic.line} ${diagnostic.code}`)), ['site.css:1 material-override', 'site.css:3 hand-made-material'])
    assert.equal(run('check', '--strict').status, 1, '--strict makes a redrawn component an error')
    // A component's own stylesheet beside its contract draws it; the project rule above still may not.
    mkdirSync(join(cwd, 'ui'))
    write('ui/badge.json', JSON.stringify({ name: 'badge', title: 'Badge', tier: 'component', category: 'Display', description: 'A badge.', use: 'A badge.', script: 'none', classes: [{ name: 'badge', kind: 'root', description: 'A badge' }], example: '<span class="badge">1</span>' }))
    write('ui/badge.css', '.badge { background: red; }')
    assert.doesNotMatch(run('check').out, /ui\/badge\.css/)
  } finally { remove() }
})

test('a material of the project\'s own: a component is adopted and shown before a page uses it', () => {
  const { cwd, run, write, remove } = project()
  try {
    write('master-ui.json', JSON.stringify({ material: { stylesheets: ['src/materials.css'], samples: ['src/Samples.astro'], adopted: ['button'] } }, null, 2))
    mkdirSync(join(cwd, 'src'))
    write('src/app.css', '@import \'@master/ui\';')
    write('src/Samples.astro', '---\nimport Badge from \'./Badge.svelte\'\n---\n<button type="button" class="btn btn-primary">Save</button>\n<span class="badge">new</span>')
    write('src/Badge.svelte', '<span class="badge"><slot /></span>')
    write('src/Page.svelte', '<button type="button" class="btn">Go</button>\n<span class="badge">2</span>')
    const first = run('check', '--json')
    assert.equal(first.status, 1)
    const found = JSON.parse(first.out).results.flatMap((result: { file: string, diagnostics: { code: string, contract: string }[] }) => result.diagnostics.map(diagnostic => `${result.file} ${diagnostic.code} ${diagnostic.contract}`))
    assert.deepEqual(found, ['src/Badge.svelte first-use badge', 'src/Page.svelte first-use badge'], 'the samples themselves are where a component is first used')
    assert.match(run('check').out, /src\/materials\.css.*src\/Samples\.astro/)

    write('master-ui.json', JSON.stringify({ material: { stylesheets: ['src/materials.css'], samples: ['src/Samples.astro'], adopted: ['button', 'badge', 'toast'] } }, null, 2))
    const unsampled = run('check', '--json')
    assert.deepEqual(JSON.parse(unsampled.out).results.flatMap((result: { file: string, diagnostics: { code: string, contract: string, line: number }[] }) => result.diagnostics.map(diagnostic => `${result.file}:${diagnostic.line} ${diagnostic.code} ${diagnostic.contract}`)), ['master-ui.json:12 unsampled toast'])

    write('master-ui.json', JSON.stringify({ material: { samples: ['src/Samples.astro'], adopted: ['button', 'badge'] } }, null, 2))
    assert.equal(run('check').status, 0)
    write('src/materials.css', '.btn { box-shadow: none; }')
    assert.match(run('check').out, /src\/materials\.css:1:8 warning material-override/, 'a material does not make a redrawn component an error by itself')
    assert.equal(run('check', '--strict').status, 1, 'a project that has cleared its overrides holds them with --strict')
  } finally { remove() }
})

test('a project contract is read, and one with a library name replaces it', () => {
  const { run, write, remove } = project()
  try {
    run('init')
    write('ui/price-tag.json', JSON.stringify({ name: 'price-tag', title: 'Price tag', tier: 'component', category: 'Display', description: 'A price.', use: 'A price.', script: 'none', classes: [{ name: 'price-tag', kind: 'root', description: 'The price' }, { name: 'price-tag-sale', kind: 'modifier', of: 'price-tag', description: 'On sale' }], example: '<span class="price-tag">$12</span>' }))
    assert.match(run('list').out, /^price-tag\s+A price\./m)
    write('page.html', '<span class="price-tag-sale">$9</span>')
    assert.match(run('check', 'page.html').out, /missing-base "price-tag-sale"/)
  } finally { remove() }
})

test('own copies a component with everything its behavior imports, and tracks upstream', () => {
  const { run, read, write, has, remove } = project()
  try {
    assert.equal(run('init').status, 0)
    assert.match(read('ui/index.css'), /@import '@master\/ui\/components\/menu\.css';/)
    assert.equal(run('own', 'menu').status, 0)
    for (const file of ['menu.css', 'menu.json', 'menu.js', '.base/menu.css']) assert.ok(has(`ui/${file}`), `ui/${file}`)
    for (const match of read('ui/menu.js').matchAll(/from\s+['"]\.\/([\w-]+\.js)['"]/g)) assert.ok(has(`ui/${match[1]}`), `ui/${match[1]}, which menu.js imports`)
    assert.match(read('ui/index.css'), /@import '\.\/menu\.css';/)
    assert.doesNotMatch(read('ui/index.css'), /@master\/ui\/components\/menu\.css/)
    assert.equal(JSON.parse(read('ui/menu.json')).name, 'menu')

    assert.match(run('status').out, /menu\s+upstream unchanged/)
    write('ui/menu.css', `${read('ui/menu.css')}\n/* ours */\n`)
    assert.match(run('status').out, /edited here: menu\.css/)

    // Upstream moves on: the recorded hash no longer matches what the package has.
    const config = JSON.parse(read('master-ui.json'))
    config.owned.menu.files['menu.css'] = 'changed'
    write('master-ui.json', JSON.stringify(config))
    write('ui/.base/menu.css', read('ui/.base/menu.css').replace('.menu', '.menu-before'))
    const status = run('status')
    assert.equal(status.status, 2)
    assert.match(status.out, /upstream changed: menu\.css/)
    assert.match(run('diff', 'menu').out, /^- .*menu-before/m)
    assert.equal(run('accept', 'menu').status, 0)
    assert.match(run('status').out, /upstream unchanged; edited here: menu\.css/)
    assert.match(read('ui/menu.css'), /\/\* ours \*\//, 'accept never touches the project\'s copy')
  } finally { remove() }
})

const manifest = JSON.parse(readFileSync(new URL('../frameworks/manifest.json', import.meta.url), 'utf8')) as { frameworks: Record<string, { package: string }>, components: Record<string, Record<string, string>> }

for (const framework of Object.keys(manifest.frameworks)) {
  test(`add copies a ${framework} component with what it imports from beside it, and tracks upstream`, () => {
    const { run, read, write, has, remove } = project()
    try {
      assert.equal(run('add', 'combobox').status, 1, 'the framework is asked for when the project names none')
      const added = run('add', 'combobox', 'dialog', `--framework=${framework}`)
      assert.equal(added.status, 0, added.err)
      assert.match(added.out, /Write master-ui\.json/, 'the file it writes is named')
      for (const name of ['combobox', 'dialog']) {
        const file = manifest.components[name][framework]
        assert.ok(has(`ui/${file}`), `ui/${file}`)
        assert.ok(has(`ui/.base/${file}`), 'the base copy')
        for (const match of read(`ui/${file}`).matchAll(/from\s+['"]\.\/([\w.-]+)['"]/g)) assert.ok([match[1], `${match[1]}.ts`, `${match[1]}.tsx`, match[1].replace(/\.js$/, '.ts')].some(candidate => has(`ui/${candidate}`)), `ui/${match[1]}, which ${file} imports`)
      }
      assert.match(read(`ui/${manifest.components.combobox[framework]}`), /@master\/ui\/behaviors\/combobox\.js/, 'the behavior stays in the package')
      const config = JSON.parse(read('master-ui.json'))
      assert.equal(config.framework, framework)
      assert.deepEqual(Object.keys(config.components), ['combobox', 'dialog'])

      assert.equal(run('add', 'tabs').status, 0, 'the framework is remembered')
      assert.match(run('add').out, new RegExp(`^combobox\\s+${manifest.components.combobox[framework].replace('.', '\\.')}$`, 'm'), 'without a name it lists the components')
      const button = run('add', 'button')
      assert.equal(button.status, 1)
      assert.match(button.err, /class on a native element/, 'a contract without a component is markup')
      const mixed = run('add', 'button', 'tooltip')
      assert.equal(mixed.status, 1)
      assert.ok(has(`ui/${manifest.components.tooltip[framework]}`), 'a contract without a component does not keep the others out')
      assert.ok(JSON.parse(read('master-ui.json')).components.tooltip)

      assert.match(run('status').out, /combobox\s+upstream unchanged/)
      const file = manifest.components.combobox[framework]
      write(`ui/${file}`, `${read(`ui/${file}`)}\n// ours\n`)
      assert.match(run('status').out, new RegExp(`edited here: ${file.replace('.', '\\.')}`))
      const kept = run('add', 'combobox')
      assert.match(kept.out, /kept ui\//, 'an edited copy is kept')
      assert.match(read(`ui/${file}`), /\/\/ ours/)
      assert.match(run('diff', 'combobox').out, /unchanged upstream/)
      assert.equal(run('accept', 'combobox').status, 0)
    } finally { remove() }
  })
}

test('add reads the framework from package.json, and imports a behavior the project owns from its copy', () => {
  const { run, read, write, remove } = project()
  try {
    write('package.json', JSON.stringify({ dependencies: { react: '^19.0.0' } }))
    assert.equal(run('own', 'combobox').status, 0)
    assert.equal(run('add', 'combobox').status, 0)
    assert.match(read('ui/combobox.tsx'), /from '\.\/combobox\.js'/)
    assert.doesNotMatch(read('ui/combobox.tsx'), /@master\/ui\/behaviors/)
    write('ui/internal.js', '// Support code from an older owned component.')
    assert.equal(run('add', 'popover').status, 0)
    assert.match(read('ui/popover.tsx'), /@master\/ui\/behaviors\/internal\.js/)
    assert.equal(run('add', 'combobox', '--framework=solid').status, 1)
  } finally { remove() }
})

test('add writes where --directory says, and remembers the place', () => {
  const { run, read, has, remove } = project()
  try {
    assert.equal(run('add', 'dialog', '--framework=svelte', '--directory=src/lib/ui').status, 0)
    assert.ok(has('src/lib/ui/Dialog.svelte'))
    assert.ok(!has('ui/Dialog.svelte'))
    assert.equal(JSON.parse(read('master-ui.json')).directory, 'src/lib/ui')
    assert.equal(run('add', 'tabs').status, 0)
    assert.ok(has('src/lib/ui/Tabs.svelte'), 'the next one goes to the same place')
    assert.ok(has('src/lib/ui/behavior.svelte.ts'))
  } finally { remove() }
})

test('an argument that is not understood stops the command, and help writes nothing', () => {
  const { run, has, remove } = project()
  try {
    assert.equal(run('toString').status, 1, 'a name every object has is no command')
    const typo = run('check', '--stict')
    assert.equal(typo.status, 1)
    assert.match(typo.err, /--stict is not an option of master-ui check\. It has: --strict, --json\./)
    const spaced = run('add', 'combobox', '--framework=react', '--directory', 'src/ui')
    assert.equal(spaced.status, 1)
    assert.match(spaced.err, /--directory=src\/ui/)
    for (const help of ['--help', '-h']) assert.match(run('init', help).out, /^master-ui init/)
    assert.ok(!has('ui') && !has('master-ui.json'), 'nothing was written')
  } finally { remove() }
})

test('a name that is not there stops add and own before the first file is written', () => {
  const { run, has, remove } = project()
  try {
    assert.equal(run('add', 'combobox', 'nope', '--framework=react').status, 1)
    assert.equal(run('own', 'menu', 'nope').status, 1)
    assert.ok(!has('ui') && !has('master-ui.json'))
  } finally { remove() }
})

test('a directory is one place however it is written', () => {
  for (const written of ['./src/ui/', 'src//ui', 'absolute']) {
    const { cwd, run, read, remove } = project()
    try {
      assert.equal(run('init', `--directory=${written === 'absolute' ? join(cwd, 'src/ui') : written}`).status, 0)
      const { directory, entry } = JSON.parse(read('master-ui.json'))
      assert.deepEqual([directory, entry], ['src/ui', 'src/ui/index.css'], written)
      assert.equal(run('own', 'menu').status, 0)
      const checked = run('check')
      assert.equal(checked.status, 0, checked.out)
      assert.match(checked.out, / 0 warnings/, 'the entry, the copy and its base are the project\'s own')
    } finally { remove() }
  }
})

test('the directory does not move from under what the project took', () => {
  const { run, has, remove } = project()
  try {
    assert.equal(run('own', 'menu').status, 0)
    const moved = run('add', 'dialog', '--framework=react', '--directory=lib/ui')
    assert.equal(moved.status, 1)
    assert.match(moved.err, /keeps menu in ui\//)
    assert.ok(!has('lib'))
    assert.equal(run('add', 'dialog', '--framework=react', '--directory=./ui').status, 0, 'the same place is no move')
  } finally { remove() }
})

test('init --force keeps the copies the project owns in the entry, and own knows they are there', () => {
  const { run, read, write, remove } = project()
  try {
    run('init')
    write('ui/index.css', read('ui/index.css').replaceAll("'", '"'))
    assert.match(run('own', 'menu').out, /now imports your copy/, 'a formatter turned the quotes')
    assert.equal(run('init', '--force').status, 0)
    assert.match(read('ui/index.css'), /@import '\.\/menu\.css';/)
    assert.doesNotMatch(read('ui/index.css'), /@master\/ui\/components\/menu\.css/)
    assert.doesNotMatch(run('own', 'menu').out, /Replace the library/)
  } finally { remove() }
})

test('own and add keep the base of a copy they keep, so what changed upstream is still told', () => {
  for (const [command, file, ...args] of [['own', 'menu.css', 'menu'], ['add', 'dialog.tsx', 'dialog', '--framework=react']]) {
    const { run, read, write, remove } = project()
    try {
      assert.equal(run(command, ...args).status, 0)
      const now = read(`ui/${file}`)
      // The copy and its base are from an older version, and the copy was edited.
      write(`ui/.base/${file}`, '/* older */\n')
      write(`ui/${file}`, '/* older */\n/* ours */\n')
      assert.match(run(command, ...args).out, /kept ui\//)
      assert.equal(read(`ui/.base/${file}`), '/* older */\n')
      const status = run('status')
      assert.equal(status.status, 2)
      assert.match(status.out, /upstream changed: .*edited here: /)
      assert.equal(run('status', '--json').status, 2, 'as JSON too')
      assert.equal(run(command, ...args, '--force').status, 0)
      assert.equal(read(`ui/${file}`), now)
      assert.equal(read(`ui/.base/${file}`), now)
    } finally { remove() }
  }
})

test('check reads the files a glob names and not its folders, and says what is wrong with the settings', () => {
  const { cwd, run, write, remove } = project()
  try {
    mkdirSync(join(cwd, 'src/parts'), { recursive: true })
    write('src/page.html', '<button class="btn-primary">Save</button>')
    const every = run('check', 'src/**', '--json')
    assert.equal(every.status, 1, every.err)
    assert.equal(JSON.parse(every.out).files, 1)
    write('master-ui.json', '{bad')
    const broken = run('check')
    assert.equal(broken.status, 1)
    assert.match(broken.err, /^master-ui\.json cannot be read as JSON/)
  } finally { remove() }
})

test('check reads a project that stands in a folder named as a build is', () => {
  const { cwd, write, remove } = project()
  try {
    const inside = join(cwd, 'out/site')
    mkdirSync(join(inside, 'views'), { recursive: true })
    write('out/site/views/page.html', '<button class="btn-primary">Save</button>')
    const result = spawnSync(process.execPath, [bin, 'check', join(inside, 'views/*.html')], { cwd: inside, encoding: 'utf8' })
    assert.match(result.stdout, /missing-base/, result.stderr)
  } finally { remove() }
})

test('check leaves alone the code of an MDX page, where a line keeps its number', () => {
  const { run, write, remove } = project()
  try {
    write('page.mdx', '# Buttons\n\n```html\n<button class="btn-primary">Save</button>\n```\n\nWrite `<ul class="nav">` first.\n\n<button className={`btn-primary ${size}`} type="button">Save</button>\n<button class="btn-primary">Save</button>\n')
    const { out } = run('check')
    assert.match(out, /^page\.mdx:10:1 error missing-base/m)
    assert.equal(out.match(/missing-base/g)?.length, 1)
  } finally { remove() }
})
