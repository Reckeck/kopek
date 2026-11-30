/**
 * «Пришло частями» of an income (spec redesign-b B9, B15): one income received on several own accounts.
 * - `IncomePartsEditor`: rows (account, sum), the badge, «Остаток → счёт», the message.
 * - `lib/income-parts`: the rows, their rules (S1: two or more, adding up), the core's `parts`.
 */
export { default as IncomePartsEditor } from './ui/IncomePartsEditor.vue'
export * from './lib/income-parts'
