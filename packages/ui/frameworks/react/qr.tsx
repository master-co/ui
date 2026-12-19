import { useMemo, type ComponentProps, type ReactNode } from 'react'
import { qrLayout, type QrLevel } from '@master/ui/behaviors/qr.js'

export type { QrLevel }

export interface QrProps extends Omit<ComponentProps<'div'>, 'ref'> {
  /** What the code holds: an address, a setup URI, any text. */
  value: string
  /** What scanning the code does, as the image's name: "QR code to add Atlas to an authenticator app". Never the value. */
  label: string
  /** How much of the code may be lost and still read: L, M, Q or H. M unless set; with a mark, H unless Q is asked for. */
  level?: QrLevel
  /** A mark for the middle of the code, a fifth of the plate across: an icon or a picture with an empty alt. */
  mark?: ReactNode
  /** What lies on the plate: a `qr-veil` over a code that expired or is being made. */
  children?: ReactNode
}

/**
 * A QR code. React writes the drawing from `qrLayout()`, the same one the qr behavior writes, so the code
 * is in the first HTML and needs no script on the page. A value too long for a code throws a RangeError as
 * it renders. Show the same destination as text beside it.
 */
export function Qr({ value, label, level, mark, children, className, ...root }: QrProps) {
  const marked = mark !== undefined && mark !== null && mark !== false
  const layout = useMemo(() => qrLayout(value, { level, mark: marked }), [value, level, marked])
  return (
    <div className={className ? `qr ${className}` : 'qr'} {...root}>
      <svg className="qr-code" role="img" aria-label={label} viewBox={layout.viewBox}>
        <path className="qr-modules" d={layout.d} />
      </svg>
      {marked ? <span className="qr-mark">{mark}</span> : null}
      {children}
    </div>
  )
}
