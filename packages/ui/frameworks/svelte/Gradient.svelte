<script lang="ts" module>
  import type { HTMLAttributes } from 'svelte/elements'
  import type { GradientValue } from '@master/ui/behaviors/gradient.js'

  export type { GradientValue }

  /** What the controls are called, in the page's words. */
  export interface GradientLabels {
    add?: string
    remove?: string
    reverse?: string
    color?: string
    position?: string
    type?: string
    linear?: string
    radial?: string
    conic?: string
    angle?: string
    center?: string
    centerX?: string
    centerY?: string
    css?: string
  }

  export interface GradientProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** The gradient. Bind it, or leave it out: two stops, black to white. */
    value?: GradientValue
    onValueChange?: (value: GradientValue) => void
    /** The gradient is shown and cannot be changed. */
    readOnly?: boolean
    disabled?: boolean
    labels?: GradientLabels
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { colorPickerState } from '@master/ui/behaviors/color-picker.js'
  import { gradient, gradientCss, gradientStops, gradientValue } from '@master/ui/behaviors/gradient.js'
  import { behavior } from './behavior.svelte.js'

  let { value = $bindable(), onValueChange, readOnly, disabled, labels = {}, class: className, style, ...root }: GradientProps = $props()
  const id = $props.id()
  const first = untrack(() => gradientValue(value))
  let shown = $state(first)
  const words = $derived({ add: 'Add a stop', remove: 'Remove', reverse: 'Reverse', color: 'Color of the stop', position: 'Position', type: 'Type', linear: 'Linear', radial: 'Radial', conic: 'Conic', angle: 'Angle', center: 'Centre', centerX: 'Centre across, in percent', centerY: 'Centre down, in percent', css: 'The gradient as CSS', ...labels })
  const css = gradientCss(first)
  // Svelte writes a style again whenever its owner changes it, so it writes the gradient the behavior holds.
  const painted = $derived(gradientCss(shown))
  const color = colorPickerState(first.stops[0]!.color)!
  const attach = behavior(gradient, () => ({ value: first, draw: (next: GradientValue) => { shown = next } }), {
    value: () => value,
    change: (next) => { value = next; onValueChange?.(next) },
  })
  const types = ['linear', 'radial', 'conic'] as const
  const pickerStyle = Object.entries(color.properties).map(([name, text]) => `${name}: ${text}`).join('; ')
</script>

<!--
  @component
  A gradient editor. Svelte writes the controls and a handle for each stop from the value, so the first HTML
  holds the gradient; the behavior moves every state and asks for the stops again when they change.
-->
<div class={['gradient', className]} aria-readonly={readOnly || undefined} aria-disabled={disabled || undefined} {style} style:--gradient={painted.css} style:--gradient-fallback={painted.fallback} {@attach attach} {...root}>
  <div class="gradient-preview" aria-hidden="true"></div>
  <div class="gradient-bar">
    {#each gradientStops(shown.stops) as stop, index (stop.id)}
      <span class="gradient-stop" role="slider" data-id={stop.id} aria-label="Stop {index + 1} of {shown.stops.length}" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stop.offset} style="--gradient-offset: {stop.offset}; --gradient-color: {stop.color}"></span>
    {/each}
  </div>
  <div class="flex flex-wrap items-center gap-xs">
    <button type="button" class="btn btn-sm gradient-add"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8L13 8" /><path d="M8 3L8 13" /></svg>{words.add}</button>
    <button type="button" class="btn btn-sm gradient-remove"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8L13 8" /></svg>{words.remove}</button>
    <button type="button" class="btn btn-sm btn-quiet gradient-reverse"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.6667L8 14.3333" /><path d="M5.6667 6.3298L5.6667 11.45A0.55 0.55 0 0 1 5.1167 12L2.5566 12A0.55 0.55 0 0 1 2.0647 11.204L4.6248 6.0839A0.55 0.55 0 0 1 5.6667 6.3298Z" /><path d="M10.3333 6.3298L10.3333 11.45A0.55 0.55 0 0 0 10.8833 12L13.4434 12A0.55 0.55 0 0 0 13.9353 11.204L11.3752 6.0839A0.55 0.55 0 0 0 10.3333 6.3298Z" /></svg>{words.reverse}</button>
  </div>
  <div class="gradient-fields">
    <fieldset class="gradient-color">
      <legend class="mb(6) text-xs font-medium fg-text-muted">{words.color}</legend>
      <div class="color-picker" style={pickerStyle}>
        <div class="color-picker-area">
          <div class="color-picker-thumb" role="slider" tabindex="0" aria-label="Lightness and chroma" aria-valuemin={0} aria-valuemax={100} aria-valuenow={color.valueNow} aria-valuetext={color.valueText}></div>
        </div>
        <span class="swatch swatch-lg color-picker-swatch"></span>
        <input type="range" class="slider color-picker-hue" min="0" max="360" value={color.hue} aria-label="Hue" />
        <input type="range" class="slider color-picker-alpha" min="0" max="100" value={color.alpha * 100} aria-label="Opacity" />
        <div class="color-picker-fields">
          <select class="select select-sm color-picker-format" aria-label="Format">
            <option value="hex" selected>Hex</option>
            <option value="rgb">RGB</option>
            <option value="oklch">OKLCH</option>
          </select>
          <input class="input input-sm color-picker-text" value={color.value} aria-label={words.color} spellcheck="false" autocomplete="off" />
        </div>
      </div>
    </fieldset>
    <div class="flex flex-col gap-md min-w(0)">
      <fieldset class="gradient-offset">
        <legend class="mb(6) text-xs font-medium fg-text-muted">{words.position}</legend>
        <input type="range" class="slider" min="0" max="100" step="1" value={first.stops[0]!.offset} aria-label={words.position} />
        <input type="number" class="input input-sm (width:4.5rem)" min="0" max="100" step="0.1" value={first.stops[0]!.offset} aria-label="{words.position}, %" />
      </fieldset>
      <fieldset class="gradient-type">
        <legend class="mb(6) text-xs font-medium fg-text-muted">{words.type}</legend>
        <div class="segmented segmented-sm" role="radiogroup" aria-label={words.type}>
          {#each types as type (type)}
            <label class="segmented-item"><input type="radio" class="segmented-input" name="{id}type" value={type} checked={first.type === type} />{words[type]}</label>
          {/each}
        </div>
      </fieldset>
      <div class="flex flex-wrap items-start gap-lg">
        <fieldset class="gradient-angle">
          <legend class="mb(6) text-xs font-medium fg-text-muted">{words.angle}</legend>
          <div class="dial dial-sm dial-full" role="slider" tabindex="0" aria-label={words.angle} aria-valuenow={first.angle} aria-valuemin={0} aria-valuemax={360} aria-valuetext="{first.angle}°" style="--dial-value: {first.angle}">
            <span class="dial-value">{first.angle}°</span>
            <span class="dial-thumb"></span>
          </div>
        </fieldset>
        <fieldset class="gradient-center">
          <legend class="mb(6) text-xs font-medium fg-text-muted">{words.center}</legend>
          <input type="number" class="input input-sm (width:4.5rem)" min="0" max="100" value={first.center[0]} aria-label={words.centerX} />
          <input type="number" class="input input-sm (width:4.5rem)" min="0" max="100" value={first.center[1]} aria-label={words.centerY} />
        </fieldset>
      </div>
    </div>
  </div>
  <pre class="code-block gradient-css" aria-label={words.css}>{css.text}</pre>
</div>
