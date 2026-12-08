import type { FieldSize } from '@/shared/ui/control-size'

export type CurrencyKind = 'fiat' | 'crypto'

export interface CurrencyPickerProps {
  /** Label above the control; pass `''` to hide. */
  label?: string
  placeholder?: string
  disabled?: boolean
  /** Which halves of the catalog to offer; both by default. */
  kinds?: CurrencyKind[]
  /** Offer a «none» row that sets the model to `''`. */
  allowEmpty?: boolean
  /** Extra codes that must be selectable even if the catalog lacks them (e.g. the stored value). */
  extra?: string[]
  /** Codes left out of the list (already followed, the base); the stored value is never hidden. */
  exclude?: string[]
  /** Trigger shows the code only, for a suffix inside another field. */
  compact?: boolean
  /** The trigger's height on the control scale; `sm` inside another field's border (an amount's currency). */
  size?: FieldSize
  /** A grey chip inside an amount field's border (`1 point = 1 RUB`); implies `compact`. */
  chip?: boolean
  /** `id` for the trigger, so an outer `<Label for>` can point at it. */
  id?: string
  /** Red `*` on the label: the form will not save without a currency. */
  required?: boolean
  /** Message under the control after a failed save (see `useFormValidation`). */
  error?: string
  /** Only these codes are offered (what an account holds); the whole catalog when omitted. */
  only?: string[]
  /** Codes shown first in a group of their own (what the account holds), before the favourites. */
  preferred?: string[]
  /** Codes listed but not choosable, each with the reason read in its row instead of the name. */
  unavailable?: Record<string, string>
  /** The catalog notice under the control; off when the trigger sits inside another field. */
  notice?: boolean
}

export interface CurrencyOption {
  code: string
  kind: CurrencyKind
  /** Localized fiat name from `Intl.DisplayNames`; empty for crypto. */
  name: string
  favorite: boolean
  /** A group title row (`Favourites`, `Currencies`…), not a choice. */
  header?: boolean
}
