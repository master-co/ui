import { useMemo, type ComponentProps, type ReactNode } from 'react'
import { barcodeLayout } from '@master/ui/behaviors/barcode.js'

export interface BarcodeProps extends Omit<ComponentProps<'div'>, 'ref'> {
  /** What the code holds: letters, figures and signs of ASCII. */
  value: string
  /** What is scanned, as the image's name: "Barcode of parcel ATL-2048-7719". */
  label: string
  /** The characters under the bars, for a value that reads better in groups. The value itself unless given. */
  children?: ReactNode
}

/**
 * A Code 128 barcode. React writes the drawing from `barcodeLayout()`, the same one the barcode behavior writes,
 * so the code is in the first HTML and needs no script on the page. A character outside ASCII throws a RangeError
 * as it renders.
 */
export function Barcode({ value, label, children, className, ...root }: BarcodeProps) {
  const layout = useMemo(() => barcodeLayout(value), [value])
  return (
    <div className={className ? `barcode ${className}` : 'barcode'} {...root}>
      <svg className="barcode-code" role="img" aria-label={label} viewBox={layout.viewBox} preserveAspectRatio="none">
        <path d={layout.d} />
      </svg>
      <span>{children ?? value}</span>
    </div>
  )
}
