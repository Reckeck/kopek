export interface SwitchRowProps {
  /** The switch's id; the label points at it. */
  id: string
  label: string
  /** What turning it on changes, under the label. */
  hint?: string
  disabled?: boolean
  /** A bare row inside a form step, without the frame. */
  plain?: boolean
  /** Extra classes of the name, e.g. a larger size in a settings card. */
  labelClass?: string
  /** What the setting means (an ⓘ beside the name, Q95). */
  info?: string
}
