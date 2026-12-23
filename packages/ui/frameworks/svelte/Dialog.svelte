<script lang="ts" module>
  import type { Snippet } from 'svelte'
  import type { HTMLDialogAttributes } from 'svelte/elements'

  export interface DialogProps extends Omit<HTMLDialogAttributes, 'open'> {
    /** Whether the dialog is open. Bind it, or leave it out and the trigger opens it. */
    open?: boolean
    onOpenChange?: (open: boolean) => void
    /** The button that opens the dialog: spread what it is given on a button of your own. */
    trigger?: Snippet<[{ commandfor: string, command: 'show-modal' }]>
  }
</script>

<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { drawer } from '@master/ui/behaviors/drawer.js'

  let { open = $bindable(), onOpenChange, trigger, class: className, id, children, ...dialog }: DialogProps = $props()
  const generated = $props.id()
  const name = $derived(id ?? generated)
  /** What the owner knows: the last state it set or was told. */
  let known = false

  const presence: Attachment<HTMLDialogElement> = (root) => {
    const controller = new AbortController()
    /** What had focus as `open` opened it. */
    let before: Element | null = null
    const report = () => {
      if (root.open === known) return
      open = known = root.open
      onOpenChange?.(known)
    }
    for (const type of ['toggle', 'close']) root.addEventListener(type, report, { signal: controller.signal })
    const detach = drawer(root)
    $effect(() => {
      if (open === undefined) return
      known = open
      if (open && !root.open) {
        before = document.activeElement
        root.showModal()
      }
      else if (!open && root.open) root.close()
    })
    return () => {
      controller.abort()
      detach()
      // Svelte has taken it out of the page by now: a dialog that leaves without closing gives focus back to nothing.
      if (root.open && document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }
</script>

<!--
  @component
  A modal dialog. The browser opens it from the trigger, traps focus and closes it on Esc; this component
  only opens and closes it from `open`, and says when the browser did. Its children are the contract's
  parts: `dialog-header`, `dialog-body`, `dialog-footer`. A button inside closes it with
  `commandfor={id}` and `command="close"`, or from a form with `method="dialog"`.

  A drawer or a sheet with `dialog-swipe` in its `class` holds a `dialog-panel` and is let go of to close;
  the drawer behavior, attached to every dialog, closes it and says so here like any other close.

  A press on the scrim closes it, `closedby="any"`, unless it is given `role="alertdialog"`: a question
  that cannot be taken back is answered by its buttons or by Esc, not by a stray press. `closedby` says otherwise.
-->
{@render trigger?.({ commandfor: name, command: 'show-modal' })}
<dialog id={name} class={['dialog', className]} closedby={dialog.role === 'alertdialog' ? 'closerequest' : 'any'} {@attach presence} {...dialog}>{@render children?.()}</dialog>
