/** For «Новый счёт»: «Вклад или накопительный» is a sub-account under a bank, so its form lives here. */
export { default as NewDepositForm } from '../ui/NewDepositForm.vue'
/** A new top-level account's name follows the same rule as a deposit's: free among its neighbours. */
export { freeName, nameTaken } from '../lib/deposit-place'
