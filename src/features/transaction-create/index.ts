/**
 * Export surface of the quick operation form.
 * - `QuickForm`: kind switch, hero amount with keypad, wallet, category, date (shows the errors it is given).
 * - `QuickEditForm`: «Изменить операцию», the same fields as lines; `EDIT_ROW` the look of a line.
 * - `AccountRefPicker`: the wallet list of an operation.
 * - `lib/quick-form`: the form state, its rules (`quickErrors`, rule 13) and the backend input.
 * - `useQuickAsset`, `useQuickSave`: the asset a wallet is written in; the write.
 * - `useQuickUpdate`, `txEditRequest`/`txRepeatRequest`, `editedInput`: «Изменить» and «Повторить» of an operation.
 * - `QuickNote`: the «Заметка» chip that opens a one-line note.
 * - `ReconcileDialog`: «Сверить баланс» of an account — the actual amount, the difference, a spend/income or a correction.
 */
export { default as QuickForm } from './ui/quick-form/QuickForm.vue'
export * from './ui/quick-edit-form'
export * from './ui/account-ref-picker'
export * from './lib/quick-form'
export { followTemplatePeriod, type QuickTemplatePick, type TemplateSave, templateSaveOf } from './lib/quick-template'
export * from './lib/transfer-side'
export { QUICK_KEPT_WALLETS, quickDefaultIds, quickWalletNodes } from './lib/quick-wallets'
export { useWalletCurrencies } from './model/use-wallet-currencies'
export { useQuickAsset } from './model/use-quick-asset'
export {
  type CashbackSave,
  type DistributeSave,
  type QuickSaveInput,
  useQuickSave,
} from './model/use-quick-save'
export { withCashback } from './lib/quick-cashback'
export { type QuickUpdateVars, useQuickUpdate } from './model/use-quick-update'
export { editedInput, txEditRequest, txQuickRequest, txRepeatRequest } from './lib/quick-request'
export { txLinkedRequest } from './lib/linked-request'
export { adjustmentOf } from './lib/reconcile-edit'
export { identOf } from './lib/reconcile'
export { revertInput } from './lib/revert-input'
export { runTxEdit, txEditPlan, type TxEditPlan } from './lib/tx-edit'
export * from './ui/reconcile-dialog'
export * from './ui/quick-note'
export {
  EXPECTED_WINDOWS,
  type PlanSave,
  type QuickExpected,
  type QuickExpectedState,
  expectedEntries,
  planSaveOf,
  quickSaveOf,
  windowOf,
} from './lib/quick-expected'
export { useSortIncome } from './model/use-sort-income'
export {
  foreignReceipt,
  foreignSpendOf,
  isForeignPayment,
  paidAmount,
  proposeCharge,
} from './lib/foreign-charge'
export { QUICK_FOREIGN, type QuickForeign, useQuickForeign } from './model/use-quick-foreign'
export { type QuickItem, itemsOfStored, itemsSum } from './lib/purchase-items'
export { listTotal } from './lib/purchase-items-discount'
export { ForeignCharge } from './ui/foreign-charge'
