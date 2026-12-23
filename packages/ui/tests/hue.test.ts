import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, schemes, srgb } from '../scripts/oklch.ts'
import { code } from './support.ts'

/**
 * The surfaces of a scheme stand side by side and are one hue. They are so near to grey that 8 bits decide what is
 * seen: a green one step off its neighbor's turned a segmented track pink on its tray, though both tokens say hue 265.
 * So what a surface is painted may stray from what its token asks for, but every surface of a scheme strays the
 * same way.
 */
const theme = code('theme.css')
const names = ['base', 'tray', 'raised', 'raised-low', 'inset', 'inset-hover', 'floating']

function token(source: string, name: string) {
  const pattern = new RegExp(`--color-surface-${name}:\\s*([^;]+);`)
  return (pattern.exec(source) ?? pattern.exec(theme))![1]!.trim()
}

/** The two hue axes of OKLab, for channels from 0 to 1. */
function hue(color: number[]) {
  const [r, g, b] = color.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  const l = Math.cbrt(.4122214708 * r! + .5363325363 * g! + .0514459929 * b!)
  const m = Math.cbrt(.2119034982 * r! + .6806995451 * g! + .1073969566 * b!)
  const s = Math.cbrt(.0883024619 * r! + .2817188376 * g! + .6299787005 * b!)
  return [1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s] as const
}

for (const file of ['theme.css', 'themes/paper.css', 'themes/porcelain.css']) {
  test(`${file}: its surfaces round to one hue`, () => {
    const source = code(file)
    for (const scheme of [0, 1]) {
      const strays = names.flatMap(name => {
        const value = token(source, name)
        // Paper's raised face is flat: its lower end is its upper one.
        if (value.startsWith('var(')) return []
        const asked = [...srgb(parse(schemes(value)[scheme]!))].slice(0, 3).map(Number)
        const painted = asked.map(channel => Math.round(Math.min(1, Math.max(0, channel)) * 255) / 255)
        // White has no hue to keep, and nothing to round.
        if (painted.every(channel => channel === 1)) return []
        const [a, b] = [hue(asked), hue(painted)]
        return [{ name, stray: [b[0] - a[0], b[1] - a[1]] as const }]
      })
      for (const one of strays) {
        for (const other of strays) {
          const apart = Math.hypot(one.stray[0] - other.stray[0], one.stray[1] - other.stray[1])
          // The track that was seen as pink stood .0017 from its tray.
          assert.ok(apart < .0015, `${scheme ? 'obsidian' : 'moonstone'}: ${one.name} and ${other.name} round to hues ${apart.toFixed(4)} apart; move one's lightness by .1%`)
        }
      }
    }
  })
}
