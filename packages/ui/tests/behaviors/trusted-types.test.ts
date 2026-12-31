import { afterEach, test } from 'node:test'
import assert from '../assert.ts'

/** Each test takes a copy of the module that has not looked for a policy yet. */
let copies = 0
const load = () => import(`../../behaviors/internal.js?${++copies}`) as Promise<typeof import('../../behaviors/internal.js')>
const page = globalThis as { trustedTypes?: unknown }

afterEach(() => { delete page.trustedTypes })

test('trusted: markup stays a string where the browser has no Trusted Types', async () => {
  const { trusted } = await load()
  assert.equal(trusted('<b>a</b>'), '<b>a</b>')
})

test('trusted: markup comes from one policy, named master-ui', async () => {
  const policies: string[] = []
  page.trustedTypes = {
    createPolicy(name: string, { createHTML }: { createHTML(markup: string): string }) {
      policies.push(name)
      return { createHTML: (markup: string) => ({ html: createHTML(markup) }) }
    }
  }
  const { trusted } = await load()
  assert.deepEqual([trusted('<b>a</b>'), trusted('b')], [{ html: '<b>a</b>' }, { html: 'b' }])
  assert.deepEqual(policies, ['master-ui'])
})

test('trusted: a page that does not allow the policy is given the string to refuse', async () => {
  page.trustedTypes = { createPolicy() { throw new TypeError('Policy "master-ui" disallowed.') } }
  const { trusted } = await load()
  assert.equal(trusted('a'), 'a')
})
