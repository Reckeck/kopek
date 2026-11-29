export interface PropertyInfoProps {
  /** The field's name. */
  label: string
  /** What the field means, short and plain, with an example; the ⓘ shows only with it. */
  info?: string
  /** The red `*`: the form will not save without this field. */
  required?: boolean
  /** `id` of the control the label points at. */
  for?: string
  /** The label's own look in a row layout (e.g. muted body text). */
  labelClass?: string
}
