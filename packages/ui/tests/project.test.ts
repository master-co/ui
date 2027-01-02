import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkProject, readContracts, readUtilities } from '../check/project.js'
import { suggest } from '../check/utilities.js'

/** The checker over a project's files, asked as the command line and an editor's server ask it, in one project with Master CSS. */
const root = mkdtempSync(join(tmpdir(), 'master-ui-project-'))
after(() => rmSync(root, { recursive: true, force: true }))
symlinkSync(fileURLToPath(new URL('../../../node_modules', import.meta.url)), join(root, 'node_modules'), 'dir')
writeFileSync(join(root, 'package.json'), '{ "dependencies": { "@master/css": "*" } }')
const styles = '@import \'@master/css\';\n@import \'@master/ui\';'
writeFileSync(join(root, 'app.css'), styles)
const utilities = (await readUtilities(root))!
const contracts = readContracts(root)
/** What is said of some files, beside the stylesheet that loads the library. */
const said = (files: Record<string, string>, strict = true, { hides } = utilities) => checkProject([{ path: 'app.css', content: styles }, ...Object.entries(files).map(([path, content]) => ({ path, content }))], contracts, { root, ...utilities, hides, strict })
  .flatMap(({ diagnostics }) => diagnostics.map(({ code, className }) => `${code} ${className}`))
/** The same in a project whose Master CSS lets a display utility show an element that is `hidden`, as it did before 2.3.2. */
const saidBefore = (files: Record<string, string>) => said(files, true, { hides: false })

test('a utility on a component is no mistake where the component never leaves the page', () => {
  assert.deepEqual(said({ 'page.html': `
    <a class="btn flex" href="/">Go</a> <button type="button" class="btn btn-primary inline-flex">Save</button>
    <svg class="icon block" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10"/></svg> <kbd class="kbd inline-block">K</kbd>
    <span class="spinner block" role="status" aria-label="Loading"></span> <p class="field-hint block">Up to 20 letters</p>` }), [])
  assert.deepEqual(said({ 'page.html': '<div class="shell"><div class="shell-main"><button type="button" class="btn shell-toggle flex">Menu</button></div></div>' }), ['never-hidden flex'])
})

test('what a rule asks of the element, around it and in it has to be there', () => {
  const field = (inside: string) => `<div class="field"><label for="a">Name</label><input class="input" id="a">${inside}</div>`
  const player = (inside: string, more = '') => `<div class="player${more}">${inside}</div>`
  for (const markup of [
    field('<p class="field-hint flex">Up to 20</p>'),
    '<div class="marquee"><ul class="marquee-track flex"><li>a</li></ul></div>',
    player('<div class="player-captions flex">a</div>', ' player-video'),
    '<div class="snippet"><div class="snippet-command flex">a</div></div>',
    '<div class="progress-label"><progress class="progress" value="4" max="9" aria-label="Copied"></progress><span class="progress-marker flex">a</span></div>',
    '<div class="progress-label"><progress class="progress" value="4" max="9" aria-label="Copied"></progress><span class="progress-marker flex" hidden>a</span></div>',
    '<nav class="navbar navbar-wide" aria-label="Main"><div class="navbar-nav flex@md">a</div></nav>',
  ]) assert.deepEqual(said({ 'page.html': markup }).filter(each => each.startsWith('never-hidden')), [], markup)
  for (const markup of [
    field('<p class="field-error flex">Write a name</p>'),
    field('<p class="field-hint flex">Up to 20</p><p class="field-error">Write a name</p>'),
    '<div class="marquee"><ul class="marquee-track flex" aria-hidden="true"><li>a</li></ul></div>',
    player('<div class="player-captions flex">a</div>'),
    '<div class="snippet"><div class="segmented" role="group" aria-label="a"></div><div class="snippet-command flex">a</div></div>',
    '<section class="panel"><button type="button" class="btn panel-minimize" aria-pressed="false">Minimize</button><div class="panel-body flex">a</div></section>',
    // Hidden itself, and a part its stylesheet takes off the page as well.
    field('<p class="field-error flex" hidden>Write a name</p>'),
    // The hidden of another element, which a script may set.
    '<div class="tabs"><button type="button" class="tabs-item">a</button><button type="button" class="tabs-close flex" aria-label="Close a"></button></div>',
  ]) assert.deepEqual(said({ 'page.html': markup }).filter(each => each.startsWith('never-hidden')), ['never-hidden flex'], markup)
})

test('the hidden attribute wins over a utility from Master CSS 2.3.2, and nothing else that hides does', () => {
  assert.equal(utilities.hides, true)
  for (const markup of [
    '<div class="flex gap-md" hidden>a</div>', '<div class="grid-cols(2)" hidden>a</div>', '<button type="button" class="btn inline-flex" hidden>a</button>',
    '<table class="table"><tbody><tr><td class="table-cell" hidden>a</td></tr></tbody></table>', '<div class="table-caption hidden" hidden>a</div>', '<div class="flex hidden[hidden]" hidden>a</div>',
  ]) assert.deepEqual(said({ 'a.html': markup }).filter(each => each.startsWith('never-hidden')), [], markup)
  for (const markup of ['<div class="popover flex" id="a" popover>a</div>', '<div class="popover flex" id="a" popover hidden>a</div>', '<dialog class="dialog flex" aria-label="a">a</dialog>']) assert.deepEqual(said({ 'a.html': markup }), ['never-hidden flex'], markup)
})

test('whether the hidden attribute wins is read from what the project loads, not from a version', async () => {
  const other = mkdtempSync(join(tmpdir(), 'master-ui-hides-'))
  try {
    // The same packages, with a Master CSS of the project's own, whose base can be made what it was before 2.3.2.
    const modules = realpathSync(join(root, 'node_modules'))
    mkdirSync(join(other, 'node_modules/@master'), { recursive: true })
    const linked = (from: string, except: string[]) => {
      for (const name of readdirSync(join(modules, from))) if (!except.includes(name)) symlinkSync(realpathSync(join(modules, from, name)), join(other, 'node_modules', from, name))
    }
    linked('.', ['@master', '.bin', '.cache'])
    linked('@master', ['css', 'css-preset'])
    for (const name of ['css', 'css-preset']) cpSync(join(modules, '@master', name), join(other, 'node_modules/@master', name), { recursive: true, dereference: true, filter: path => !path.includes(`${name}${sep}node_modules`) })
    writeFileSync(join(other, 'package.json'), '{ "dependencies": { "@master/css": "*" } }')
    writeFileSync(join(other, 'app.css'), styles)
    const read = async () => {
      const { complete, hides, reason } = (await readUtilities(other))!
      assert.equal(complete, true, reason)
      return hides
    }
    assert.equal(await read(), true)
    const base = join(other, 'node_modules/@master/css-preset/src/base.css')
    const text = readFileSync(base, 'utf8')
    const before = text.slice(0, text.lastIndexOf('@layer utilities'))
    assert.match(before, /\[hidden\]/)
    writeFileSync(base, before.slice(0, before.lastIndexOf('/*')))
    assert.equal(await read(), false)
  } finally { rmSync(other, { recursive: true, force: true }) }
})

test('a utility that brings the display it needs shows what is hidden as well', () => {
  for (const name of ['grid-cols(2)', 'grid-rows(2)', 'clamp-lines(2)']) {
    assert.deepEqual(saidBefore({ 'a.html': `<div class="gap-md ${name}" hidden>a</div>` }), [`never-hidden ${name}`])
    assert.deepEqual(saidBefore({ 'a.html': `<div class="${name} hidden" hidden>a</div><div class="${name}@md" hidden>a</div><div class="${name}:popover-open" popover>a</div>` }), [])
  }
})

test('hidden beside a utility that shows wins over it, but over none of a table\'s', () => {
  assert.deepEqual(saidBefore({ 'a.html': '<div class="flex hidden" hidden>a</div>', 'b.jsx': '<div className={cn(\'grid\', !open && \'hidden\')} hidden={!open}>a</div>' }), [])
  assert.deepEqual(saidBefore({ 'a.html': '<div class="table-caption hidden" hidden>a</div>' }), ['never-hidden table-caption'])
  assert.deepEqual(saidBefore({ 'a.html': '<style>[hidden] { display: none !important }</style><div class="flex" hidden>a</div>' }), [])
  const [{ diagnostics: [{ message }] }] = checkProject([{ path: 'app.css', content: styles }, { path: 'a.html', content: '<div class="flex" hidden>a</div>' }], contracts, { root, ...utilities, hides: false })
  assert.match(message, /add "hidden\[hidden\]" beside it/)
})

test('a utility an expression gives at times is the way to write it, and one that is always there is not', () => {
  for (const [path, content] of [
    ['a.svelte', '<div class:flex={open} hidden={!open}>a</div>'],
    ['b.svelte', '<div class={[\'gap-md\', open && \'flex\']} hidden={!open}>a</div>'],
    ['c.svelte', '<div class={{ flex: open, \'grid\': wide }} hidden={!open}>a</div>'],
    ['d.svelte', '<div class="gap-md {open ? \'flex\' : \'\'}" hidden={!open}>a</div>'],
    ['e.jsx', '<div className={open ? \'flex\' : \'\'} hidden={!open}>a</div>'],
    ['f.jsx', '<div className={cn(\'gap-md\', open && \'flex\')} hidden={!open}>a</div>'],
    ['g.jsx', '<div className={cn(\'gap-md\', { flex: open }, [\'flex\', \'grid\'][mode])} hidden={!open}>a</div>'],
    ['h.vue', '<template><div :class="{ \'flex\': open }" :hidden="!open">a</div></template>'],
    ['i.php', '<div class="gap-md @if ($open) flex @endif" hidden>a</div>'],
    ['k.jsx', '<div className={toggle(\'flex\', open)} hidden={!open}>a</div>'],
    ['l.jsx', '<div className={[\'flex\', \'grid\'].at(mode)} hidden={!open}>a</div>'],
    ['m.hbs', '<div class="gap-md {{#if open}} flex {{/if}}" hidden>a</div>'],
    ['n.njk', '<div class="flex {% if open %}{% else %}hidden{% endif %}" {% if not open %}hidden{% endif %}>a</div>'],
    ['o.hbs', '<div class="flex {{#if shut}}hidden{{/if}}" {{#if shut}}hidden{{/if}}>a</div>'],
    ['p.html', '<div class="flex <% if (shut) { %>hidden<% } %>" hidden>a</div>'],
    ['q.php', '<div class="flex <?php if ($shut): ?>hidden<?php endif ?>" hidden>a</div>'],
    ['r.php', '<div class="flex @if ($size == "lg") hidden @endif" hidden>a</div>'],
    ['j.njk', '<div class="gap-md {% if open %} flex {% endif %}" hidden>a</div>'],
  ]) assert.deepEqual(saidBefore({ [path]: content }), [], content)
  for (const [path, content] of [
    ['a.svelte', '<div class="flex {tone}" hidden={!open}>a</div>'],
    ['b.jsx', '<div className={cn(\'flex gap-md\', open && \'p-md\')} hidden={!open}>a</div>'],
    ['c.jsx', '<div className={`flex ${tone}`} hidden={!open}>a</div>'],
    ['d.svelte', '<div class={[\'flex\', open && \'p-md\'].join(\' \')} hidden={!open}>a</div>'],
    ['e.php', '<div class="flex @if ($open) p-md @endif" hidden>a</div>'],
    ['f.jsx', '<div className={[\'flex\', open && \'p-md\'].filter(Boolean).join(\' \')} hidden={!open}>a</div>'],
    ['g.jsx', '<div className={tw.merge(\'flex\', className)} hidden={!open}>a</div>'],
  ]) assert.deepEqual(saidBefore({ [path]: content }), ['never-hidden flex'], content)
})

test('a color that is always on a control wins over its states', () => {
  for (const [markup, name] of [
    ['<button type="button" class="btn btn-quiet fg-text-muted" aria-pressed="true">a</button>', 'fg-text-muted'],
    ['<button type="button" class="btn bg-blue-60">a</button>', 'bg-blue-60'],
    ['<a class="btn (box-shadow:0_1px_2px_black)" href="/">a</a>', '(box-shadow:0_1px_2px_black)'],
    ['<input class="input bg-surface-base" aria-label="a">', 'bg-surface-base'],
  ]) assert.deepEqual(said({ 'a.html': markup }), [`lost-state ${name}`], markup)
  assert.deepEqual(said({ 'a.jsx': '<Link className="btn bg-blue-60" to="/">a</Link>', 'b.jsx': '<button type="button" className={cn(\'btn bg-blue-60\', open && \'p-md\')}>a</button>' }), ['lost-state bg-blue-60', 'lost-state bg-blue-60'])
})

test('a color is no mistake where no state changes it, or where the page says how the element answers', () => {
  for (const markup of [
    // A link says its states with its line, and a title, a cell or a sheet has none.
    '<a class="link link-quiet fg-text-muted" href="/">a</a>', '<h2 class="heading fg-text-muted">a</h2>', '<div class="sheet bg-blue-60">a</div>',
    '<table class="table"><tbody><tr class="table-row bg-blue-60"><td class="table-cell fg-text-muted">a</td></tr></tbody></table>',
    // A face that is taken off, one for a state or a width, and one whose states are written beside it.
    '<button type="button" class="btn (background:none)">a</button>', '<button type="button" class="btn bg-blue-60:hover bg-blue-60@md">a</button>',
    '<button type="button" class="btn btn-quiet fg-text-muted fg-text-strong:hover">a</button>',
    // Where it stands and how much room it takes are the page's.
    '<button type="button" class="btn w-full mt-md px-xs justify-start self-end">a</button>',
  ]) assert.deepEqual(said({ 'a.html': markup }), [], markup)
  assert.deepEqual(said({ 'a.jsx': '<button type="button" className={cn(\'btn\', on && \'bg-blue-60\')}>a</button>', 'b.svelte': '<button type="button" class="btn" class:bg-blue-60={on}>a</button>' }), [])
})

/** What is said of one piece of markup, in words. */
const told = (content: string) => checkProject([{ path: 'app.css', content: styles }, { path: 'a.html', content }], contracts, { root, ...utilities }).flatMap(({ diagnostics }) => diagnostics.map(({ message }) => message)).join('\n')

test('a lost state names the states and what has the look with them', () => {
  const quiet = told('<button type="button" class="btn btn-quiet fg-text-muted">a</button>')
  assert.match(quiet, /its color no longer changes with :hover, :active, \[aria-pressed="true"\]/)
  assert.match(quiet, /btn-primary, btn-brand, btn-danger/)
  // A plain button changes its ink only when it is disabled: the hover of a quiet one is not said of it.
  assert.match(told('<button type="button" class="btn fg-text-muted">a</button>'), /its color no longer changes with :disabled\./)
})

test('a corner that others are measured from is set by its property', () => {
  for (const [markup, name, instead] of [
    ['<article class="card r-sm">a</article>', 'r-sm', 'Write "(--card-radius:var(--radius-sm))".'],
    ['<article class="card r(8)">a</article>', 'r(8)', 'Write "(--card-radius:8px)".'],
    ['<div class="sheet r-lg">a</div>', 'r-lg', 'Write "(--radius-surface:var(--radius-lg))".'],
    ['<div class="tray r-lg">a</div>', 'r-lg', 'Set --radius-surface on the element instead.'],
    ['<button type="button" class="btn pill">a</button>', 'pill', 'Write "btn-pill".'],
  ]) {
    assert.deepEqual(said({ 'a.html': markup }), [`lost-corner ${name}`], markup)
    assert.ok(told(markup).endsWith(instead), told(markup))
  }
  // One corner of it, a corner for a width, the property itself and a component nothing is measured from.
  for (const markup of [
    '<div class="sheet (border-end-end-radius:0)">a</div>', '<div class="sheet r-lg@md">a</div>', '<article class="card (--card-radius:8px)">a</article>', '<div class="r-lg">a</div>', '<kbd class="kbd r-lg">K</kbd>',
  ]) assert.deepEqual(said({ 'a.html': markup }), [], markup)
})

test('the inset of a tray is the sheet\'s it holds', () => {
  const tray = (name: string, inside = '<div class="sheet">a</div>') => said({ 'a.html': `<div class="tray ${name}">${inside}</div>` })
  for (const name of ['p-lg', 'p(0)', 'px-md', 'pt(8)']) assert.deepEqual(tray(name), [`lost-inset ${name}`])
  assert.deepEqual(tray('p-md', '<article class="card">a</article>'), ['lost-inset p-md'])
  for (const name of ['p(4)', 'p-3xs', 'gap-md', 'p-lg@md']) assert.deepEqual(tray(name), [], name)
  // A tray that holds no sheet, or holds it in an element of the page's own, has the room it needs.
  for (const inside of ['<nav class="nav" aria-label="a"></nav>', '<div class="p-md"><div class="sheet">a</div></div>']) assert.deepEqual(tray('p(12)', inside), [])
})

test('a utility is held against the library\'s own stylesheet, and only where it is known what a utility writes', () => {
  const markup = '<article class="card r-sm">a</article><button type="button" class="btn bg-blue-60">a</button><div class="tray p-lg"><div class="sheet">a</div></div>'
  const files = [{ path: 'app.css', content: styles }, { path: 'a.html', content: markup }]
  const codes = (contracts_: typeof contracts, options: object) => checkProject(files, contracts_, { root, ...utilities, ...options }).flatMap(({ diagnostics }) => diagnostics.map(({ code }) => code))
  assert.deepEqual(codes(contracts, {}), ['lost-corner', 'lost-state', 'lost-inset'])
  assert.deepEqual(codes(contracts, { sets: undefined }), [])
  assert.deepEqual(codes(contracts, { complete: false }), [])
  assert.deepEqual(codes(contracts.map(contract => contract.name === 'button' ? { ...contract, source: 'ui/button.json' } : contract), {}), ['lost-corner', 'lost-inset'])
  // They say how something looks, so no build stops for them.
  assert.ok(checkProject(files, contracts, { root, ...utilities, strict: true }).every(({ diagnostics }) => diagnostics.every(({ severity }) => severity === 'warning')))
})

/**
 * Every preview of the site, every working example and the example of every contract: the markup people copy. The
 * library works from Master CSS 2.1.9, so none of it relies on the hidden attribute winning over a utility.
 */
test('no preview and no example has a utility that undoes a component', () => {
  const site = new URL('../../../site/', import.meta.url)
  const files = [
    ...globSync('content/**/content.mdx', { cwd: site }).flatMap(path => {
      const source = readFileSync(new URL(path, site), 'utf8')
      return [...source.matchAll(/(?:html=\{|export const \w+ = )`([\s\S]*?)`/g)].map(match => ({ path: `${path}:${source.slice(0, match.index).split('\n').length}.html`, content: match[1] }))
    }),
    ...globSync('examples/**/*.html', { cwd: site }).map(path => ({ path, content: readFileSync(new URL(path, site), 'utf8') })),
    ...contracts.map(contract => ({ path: `${contract.name}.html`, content: String(contract.example ?? '') })),
  ]
  assert.ok(files.length > 1000)
  const found = checkProject([{ path: 'app.css', content: styles }, ...files], contracts, { root, ...utilities, hides: false })
    .flatMap(({ file, diagnostics }) => diagnostics.filter(({ code }) => code === 'never-hidden' || code.startsWith('lost-')).map(({ line, message }) => `${file} ${line}: ${message}`))
  assert.deepEqual(found, [])
})

test('an icon whose drawing an expression brings is drawn', () => {
  for (const [path, inside] of [['a.svelte', '{@html plus}'], ['b.svelte', '{@render children()}'], ['c.jsx', '{icon}'], ['d.vue', '<slot />'], ['e.php', '{!! $icon !!}'], ['f.erb', '<%= icon %>']]) {
    assert.deepEqual(said({ [path]: `<svg class="icon" data-icon="16/plus" viewBox="0 0 16 16" aria-hidden="true">${inside}</svg>` }), [], inside)
  }
  assert.deepEqual(said({ 'a.svelte': '<svg class="icon" data-icon="16/plus" aria-hidden="true">\n</svg>' }), ['undrawn-icon icon'])
})

test('words that are no class of the element are not reported as one', () => {
  for (const [path, content] of [
    ['a.php', '<div class="flex @if ($open) p-md @elseif (count($b) > 1) p-xl @else p-lg @endif">a</div>'],
    ['g.php', '<div class="flex @if (count(array_filter(explode(\',\', $x))) > 1) p-md @endif">a</div>'],
    ['b.jsx', '<a className={buttonVariants({ variant: \'outline\', size: \'small\' })}>a</a>'],
    ['j.php', '<div class="p-md @role(\'admin\') p-lg @endrole @auth p-xl @elseguest p-lg @endauth">a</div>'],
    ['k.jsx', '<div className={is(\'btn\') ? \'p-md\' : \'p-lg\'}>a</div>'],
    ['l.jsx', '<div className={cn(\'p-md\', can(\'posts:edit\') && \'p-lg\', useMediaQuery(\'(min-width: 600px)\') && \'p-xl\')}>a</div>'],
    ['m.jsx', '<div className={[a, b].join(\':\') === active && \'p-lg\'}>a</div>'],
    ['n.njk', '<div class="toast-{% if ok %}success{% else %}danger{% endif %} {% if a %}p-md{% endif %}">a</div>'],
    ['h.jsx', '<div className={field({ type: \'input\' })}>a</div>'],
    ['i.jsx', '<div className={path.startsWith(\'page-settings\') ? \'p-md\' : \'p-lg\'}>a</div>'],
    ['c.jsx', '<a className={path.startsWith(\'/docs\') ? \'p-md\' : \'p-lg\'}>a</a>'],
    ['d.svelte', '<a class={tabs.has(\'active\') && \'p-md\'}>a</a>'],
    ['e.jsx', '<a className={\'side\' in slots ? \'p-md\' : \'p-lg\'}>a</a>'],
    ['f.html', '<pre><code class="language-js">a</code></pre>'],
    ['o.jsx', '<div className={\'cover-\' + kind}>a</div>'],
    ['p.svelte', '<div class={[\'p-md\', open && \'cover-\' + kind, side + \'-wide\', `cover-${kind}-` + side]}>a</div>'],
  ]) assert.deepEqual(said({ [path]: content }), [], content)
  for (const content of ['buttonVariants({ variant: \'outline\', className: \'flex:col\' })', 'tw.merge(\'flex:col\')', 'styled.as(\'flex:col\')']) assert.deepEqual(said({ 'a.jsx': `<a className={${content}}>a</a>` }), ['undefined-class flex:col'], content)
  assert.deepEqual(said({ 'a.jsx': '<a className={\'btn\' + (open ? \' btn-wide\' : \' inner\')}>a</a>' }), ['unknown-class btn-wide', 'undefined-class inner'], 'whole names joined by a plus are read')
  assert.deepEqual(said({ 'a.njk': '<a class="{% if a %}flex:col{% endif %} {% if b %}btn-wide{% endif %}">a</a>' }), ['unknown-class btn-wide', 'undefined-class flex:col'])
  // Only Blade's own words choose: any other after an @ is a condition that lost its utility.
  assert.deepEqual(said({ 'a.html': '<a class="btn-primary @lg" href="/">a</a>' }), ['missing-base btn-primary', 'undefined-class @lg'])
  // A string that is a class is read wherever it stands.
  for (const content of ['cn(\'ghost\', open && \'p-md\')', '{ small: \'ghost\', large: \'p-lg\' }[size]', 'open ? \'ghost\' : \'p-lg\'', '[\'ghost\'].join(\' \')']) assert.deepEqual(said({ 'a.jsx': `<a className={${content}}>a</a>` }), ['undefined-class ghost'], content)
})

test('a class is defined wherever a stylesheet of the project writes its rule', () => {
  const page = '<div class="inner looped suffix-wide col-3 indented">a</div>'
  assert.deepEqual(said({ 'page.html': page }), ['inner', 'looped', 'suffix-wide', 'col-3', 'indented'].map(name => `undefined-class ${name}`))
  assert.deepEqual(said({
    'page.html': page,
    'a.scss': '@include md { .inner { color: red } }\n@each $a in 1, 2 { .looped { top: 0 } }\n.suffix { &-wide { width: 1px } }\n@for $i from 1 through 3 { .col-#{$i} { width: 1px } }',
    'b.sass': '.indented\n  color: red',
  }), [])
  for (const [path, content] of [['a.php', '<style>.own { color: red }</style><p class="own">a</p>'], ['b.jsx', '<><style>{`.own { color: red }`}</style><p className="own">a</p></>']]) assert.deepEqual(said({ [path]: content }), [], path)
})

test('a name a preprocessor puts together is known by the part that is written, and is never a misspelled utility', () => {
  const styles = '.p#{$a} { top: 0 }\n.m#{$side}-#{$size} { top: 0 }\n.#{$ns}-inter { top: 0 }\n.md\\:big { top: 0 }\n.w-1\\/2 { top: 0 }'
  assert.deepEqual(said({ 'a.scss': styles, 'page.html': '<div class="p4 mt-4 app-inter md:big w-1/2">a</div>' }), [])
  assert.deepEqual(said({ 'a.scss': styles, 'page.html': '<div class="p:md flex:col mt4 inter">a</div>' }), ['undefined-class p:md', 'undefined-class flex:col', 'undefined-class mt4', 'undefined-class inter'])
})

test('a file is the same however its path is written', () => {
  const files = ['app.css', './app.css', join(root, 'app.css')]
  for (const path of files) assert.deepEqual(checkProject([{ path, content: styles }], contracts, { root, ...utilities, partial: true }), [], path)
})

test('what is suggested is a class that draws what was meant, or nothing is', () => {
  for (const [name, instead] of Object.entries({
    'gap-x-4': 'col-gap(16)', 'inset-x-0': '(inset-inline:0)', 'top-1/2': '(top:50%)', 'opacity-50': '(opacity:0.5)', '[opacity:50]': '(opacity:0.5)', 'leading-6': '(line-height:24px)',
    'ps-4': 'pxs(16)', 'p-4': 'p(16)', 'w-1/2': '(width:50%)', 'z-10': '(z-index:10)', 'vertical-align:text-bottom': '(vertical-align:text-bottom)', 'grid-area:main': '(grid-area:main)', 'cursor-wait': '(cursor:wait)',
    'scale(1.05)': '(scale:1.05)', 'scale-105': '(scale:1.05)', 'scale-1.05': '(scale:1.05)', 'grid-cols:[1fr_2fr]': '(grid-template-columns:1fr_2fr)', 'p:[8px]': 'p(8)', 'line-height:3': '(line-height:3)', 'first:mt-0': 'mt(0):first-child', 'mt(0):first': 'mt(0):first-child',
    'text-[#fff]': '(color:#fff)', 'text-[14px]': '(font-size:14px)', 'text-[var(--x)]': undefined, 'border-[#ccc]': '(border-color:#ccc)', 'border-[2px]': 'b(2)', 'translate-4': undefined, 'translate-1/2': undefined,
    'border-gray-200': undefined, 'transition-all': undefined, 'translate-x-1/2': undefined, 'space-y-4': undefined,
  })) assert.equal(suggest(name, utilities.knows), instead, name)
})

test('a long list of classes is answered in a time that grows with it', () => {
  const at = performance.now()
  for (let each = 0; each < 1500; each++) assert.ok(utilities.knows(`w(${each + 5000})`))
  // A template in a template, as deep as anyone sends one.
  const nested = (depth: number): string => depth ? `\`a \${${nested(depth - 1)}}\`` : '\'b\''
  said({ 'a.jsx': `<div className={${nested(40)}}>a</div>` })
  assert.equal(suggest(`text-${'a-'.repeat(20_000)}`, utilities.knows), undefined)
  said({ 'a.html': `<div class="field">${'<p class="field-hint flex">a</p>'.repeat(3000)}</div>` })
  assert.ok(performance.now() - at < 5000)
})

test('nothing a file holds stops the check', () => {
  for (const content of ['', '<', '<div class="', '<div class={', '<div class={cn(\'a\'', '<div className={`a ${b ? \'c\' : `${d}`}`}>', '<svg data-icon="16/plus">', '<div class="@if (((">', '<style>', '<div class={{ a: [ }}>', '\u0000']) {
    for (const extension of ['html', 'jsx', 'svelte', 'vue', 'astro', 'php', 'mdx']) assert.doesNotThrow(() => said({ [`a.${extension}`]: content }), `${extension}: ${content}`)
  }
})
