import { useId, type ComponentProps, type ReactNode } from 'react'

export interface FieldProps extends Omit<ComponentProps<'div'>, 'children'> {
  label: ReactNode
  /** Guidance under the control. */
  hint?: ReactNode
  /** What is wrong with the value. The stylesheet shows it while the control is invalid. */
  error?: ReactNode
  /** The control: spread what it is given on an input, a select, a textarea or a component that takes them. */
  children: (control: { id: string, 'aria-describedby'?: string, 'aria-invalid'?: true }) => ReactNode
}

/** A label, its control, a hint and an error, joined by their ids. */
export function Field({ label, hint, error, className, children, ...root }: FieldProps) {
  const id = useId()
  /** An error a page clears with null or false leaves no empty part behind, and none in the control's description. */
  const given = (part: ReactNode) => part !== undefined && part !== null && part !== false
  const described = [given(hint) && `${id}hint`, given(error) && `${id}error`].filter(Boolean).join(' ')
  return (
    <div className={className ? `field ${className}` : 'field'} {...root}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': described || undefined, 'aria-invalid': given(error) ? true : undefined })}
      {given(hint) && <span className="field-hint" id={`${id}hint`}>{hint}</span>}
      {given(error) && <span className="field-error" id={`${id}error`}>{error}</span>}
    </div>
  )
}
