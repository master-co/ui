<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'

  export interface PopoverProps extends Omit<HTMLAttributes<HTMLDivElement>, 'popover'> {
    /** Whether the popover is open. Bind it, or leave it out and the trigger opens it. */
    open?: boolean
    onOpenChange?: (open: boolean) => void
    /**
     * The button that opens the popover: spread what it is given on a button of your own. In `hint` mode it
     * is the link or the button that shows it on hover and on focus, and is given `interestfor`.
     */
    trigger?: Snippet<[PopoverTriggerAttributes]>
    /**
     * `auto` closes on a press outside and on Esc; `manual` stays until it is closed; `hint` is a preview the
     * trigger shows while it is hovered or focused, and does not close another popover that is open.
     */
    mode?: 'auto' | 'manual' | 'hint'
  }

  /** What the trigger is given: `popovertarget` to open the popover, or `interestfor` to show a hint. */
  export type PopoverTriggerAttributes = { popovertarget: string } | { interestfor: string }
</script>

<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { showFromPopoverTrigger } from '@master/ui/behaviors/internal.js'

  let { open = $bindable(), onOpenChange, trigger, mode = 'auto', class: className, id, children, ...root }: PopoverProps = $props()
  const generated = $props.id()
  const name = $derived(id ?? generated)
  /** What the owner knows: the last state it set or was told. */
  let known = false

  const presence: Attachment<HTMLDivElement> = (popover) => {
    const report = () => {
      const shown = popover.matches(':popover-open')
      if (shown === known) return
      open = known = shown
      onOpenChange?.(known)
    }
    popover.addEventListener('toggle', report)
    /** What had focus as `open` opened it, and whether focus is in it since. */
    let before: Element | null = null
    let inside = false
    const enter = () => { inside = true }
    const leave = () => queueMicrotask(() => { if (popover.isConnected) inside = popover.contains(document.activeElement) })
    popover.addEventListener('focusin', enter)
    popover.addEventListener('focusout', leave)
    $effect(() => {
      if (open === undefined) return
      const shown = popover.matches(':popover-open')
      known = open
      if (open && !shown) {
        before = document.activeElement
        showFromPopoverTrigger(popover)
      }
      else if (!open && shown) popover.hidePopover()
    })
    return () => {
      popover.removeEventListener('toggle', report)
      popover.removeEventListener('focusin', enter)
      popover.removeEventListener('focusout', leave)
      // Svelte has taken it out of the page by now: a popover that leaves without closing gives focus back to nothing.
      if (known && inside && document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }
</script>

<!--
  @component
  A popover. The browser opens it from the trigger, places it against the trigger and dismisses it; this
  component only opens and closes it from `open`, and says when the browser did.
-->
{@render trigger?.(mode === 'hint' ? { interestfor: name } : { popovertarget: name })}
<div id={name} popover={mode} class={['popover', className]} {@attach presence} {...root}>{@render children?.()}</div>
