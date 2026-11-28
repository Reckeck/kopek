import type { PropertyField } from '../../lib/property-draft'

export interface PropertyFieldsProps {
  /** The form's error of a field (`useFormValidation().error`). */
  error: (field: PropertyField) => string | undefined
  /** The prefix of the field ids, unique on the screen. */
  idPrefix?: string
  /** Hide the kind's chooser (the kind is edited elsewhere). */
  kindLocked?: boolean
}
