import type { CurrencyKind } from '../currency-picker/currency-picker.types'

export type MoneyInputSize = 'default' | 'sm' | 'hero' | 'box' | 'inline'

export interface MoneyInputProps {
  /** `default` (40 px) / `sm` (32 px) — a form field of the shared control scale; `hero` / `box` — the one amount a
   * dialog is about (quick add, the operation editor), never a form's field;
   * `inline` — one side of an exchange box. */
  size?: MoneyInputSize
  /** Codes the amount may be in (what the account holds or takes); one code makes the currency static. */
  currencies?: string[]
  /** Codes offered first when the whole catalog is open (what the wallet already holds). */
  preferred?: string[]
  /** Which halves of the catalog to offer when `currencies` is not given. */
  kinds?: CurrencyKind[]
  /** The currency cannot be changed here (a bound card, an edited operation's side). */
  fixed?: boolean
  /** Typed with the form's on-screen keypad (`press` is exposed); quick add and reconcile. */
  keypad?: boolean
  invalid?: boolean
  /** The message under the field after a failed save (rule 13); turns the field red. Inside a `FormField` that
   * already shows the error, pass `invalid` instead. The `error` slot takes a message with markup. */
  error?: string
  /** Codes offered but not choosable here, with the reason shown in their row (a transfer's side lacks them). */
  unavailable?: Record<string, string>
  id?: string
  ariaLabel?: string
  placeholder?: string
  decimals?: number
  /** The phone's calculator key of a form row; off for the hero and the box. */
  calculator?: boolean
}
