export { default as CashbackArrivedDialog } from './ui/CashbackArrivedDialog.vue'
export { default as CashbackEditorDialog } from './ui/CashbackEditorDialog.vue'
export {
  type CashbackLine,
  bookingOf,
  emptyLine,
  hasCashback,
  lineErrors,
  lineFromProposal,
} from './lib/cashback-line'
export { cashbackRuleOf } from './lib/rule-of'
export { type ProposalAsk, useCashbackProposal } from './model/use-cashback-proposal'
export { PURCHASE_CASHBACK_KEY, usePurchaseCashback } from './model/use-purchase-cashback'
export { useCashbackActions } from './model/use-cashback-actions'
