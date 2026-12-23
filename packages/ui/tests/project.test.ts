import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
const said = (files: Record<string, string>, strict = true) => checkProject([{ path: 'app.css', content: styles }, ...Object.entries(files).map(([path, content]) => ({ path, content }))], contracts, { root, ...utilities, strict })
  .flatMap(({ diagnostics }) => diagnostics.map(({ code, className }) => `${code} ${className}`))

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
    '<nav class="navbar navbar-wide" aria-label="Main"><div class="navbar-nav flex@md">a</div></nav>',
  ]) assert.deepEqual(said({ 'page.html': markup }).filter(each => each.startsWith('never-hidden')), [], markup)
  for (const markup of [
    field('<p class="field-error flex">Write a name</p>'),
    field('<p class="field-hint flex">Up to 20</p><p class="field-error">Write a name</p>'),
    '<div class="marquee"><ul class="marquee-track flex" aria-hidden="true"><li>a</li></ul></div>',
    player('<div class="player-captions flex">a</div>'),
    '<div class="snippet"><div class="segmented" role="group" aria-label="a"></div><div class="snippet-command flex">a</div></div>',
    '<section class="panel"><button type="button" class="btn panel-minimize" aria-pressed="false">Minimize</button><div class="panel-body flex">a</div></section>',    // Its own hidden, and that of another element which a script may hide.
    '<div class="progress-label"><progress class="progress" value="4" max="9" aria-label="Copied"></progress><span class="progress-marker flex" hidden>a</span></div>',
    '<div class="tabs"><button type="button" class="tabs-item">a</button><button type="button" class="tabs-close flex" aria-label="Close a"></button></div>',
  ]) assert.deepEqual(said({ 'page.html': markup }).filter(each => each.startsWith('never-hidden')), ['never-hidden flex'], markup)
})

test('hidden beside a utility that shows wins over it, but over none of a table\'s', () => {
  assert.deepEqual(said({ 'a.html': '<div class="flex hidden" hidden>a</div>', 'b.jsx': '<div className={cn(\'grid\', !open && \'hidden\')} hidden={!open}>a</div>' }), [])
  assert.deepEqual(said({ 'a.html': '<div class="table-caption hidden" hidden>a</div>' }), ['never-hidden table-caption'])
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
  ]) assert.deepEqual(said({ [path]: content }), [], content)
  for (const [path, content] of [
    ['a.svelte', '<div class="flex {tone}" hidden={!open}>a</div>'],
    ['b.jsx', '<div className={cn(\'flex gap-md\', open && \'p-md\')} hidden={!open}>a</div>'],
    ['c.jsx', '<div className={`flex ${tone}`} hidden={!open}>a</div>'],
    ['d.svelte', '<div class={[\'flex\', open && \'p-md\'].join(\' \')} hidden={!open}>a</div>'],
    ['e.php', '<div class="flex @if ($open) p-md @endif" hidden>a</div>'],
    ['f.jsx', '<div className={[\'flex\', open && \'p-md\'].filter(Boolean).join(\' \')} hidden={!open}>a</div>'],
    ['g.jsx', '<div className={tw.merge(\'flex\', className)} hidden={!open}>a</div>'],
  ]) assert.deepEqual(said({ [path]: content }), ['never-hidden flex'], content)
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
  ]) assert.deepEqual(said({ [path]: content }), [], content)
  for (const content of ['buttonVariants({ variant: \'outline\', className: \'flex:col\' })', 'tw.merge(\'flex:col\')', 'styled.as(\'flex:col\')']) assert.deepEqual(said({ 'a.jsx': `<a className={${content}}>a</a>` }), ['undefined-class flex:col'], content)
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
