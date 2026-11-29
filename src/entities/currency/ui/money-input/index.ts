/**
 * `MoneyInput`: one field for an amount and its currency — the number on the left (grouped digits, `1200+350`
 * expressions, the keypad), and inside the same border on the right a button with the currency that opens
 * `CurrencyPicker`. One allowed currency (a bound card) shows it static.
 */
export { default as MoneyInput } from './MoneyInput.vue'
export * from './money-input.types'
export * from './money-input.constants'
export { currencyLabel } from './currency-label'
