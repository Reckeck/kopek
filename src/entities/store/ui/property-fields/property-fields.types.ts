import type { PropertyField } from '../../lib/property-draft'

export interface PropertyFieldsProps {
  /** The form's error of a field (`useFormValidation().error`). */
  error: (field: PropertyField) => string | undefined
  /** The prefix of the field ids, unique on the screen. */
  idPrefix?: string
  /** Hide the kind's chooser (the kind is edited elsewhere). */
  kindLocked?: boolean
  /** The purchase is an operation (Q94): the `purchase` slot replaces the price and date fields. */
  purchaseRecorded?: boolean
  /** The home has a purchase operation (Q100): it is owned, «Аренда» stays off until that operation is deleted. */
  rentLocked?: boolean
  /** The `rent` slot asks a rented home's address, area and currency itself (one field per fact): they are not drawn here. */
  rentOwnsFacts?: boolean
  /** ОСАГО and КАСКО are edited elsewhere (the car's page): the papers block asks only the service. */
  papersElsewhere?: boolean
}
