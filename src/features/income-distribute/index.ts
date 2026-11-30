/**
 * The distribution of a saved income (spec redesign-b B8-B11, B15).
 * - `IncomeSplitSheet`: «Разложить по счетам» / «Изменить раскладку» (`parts`); writes `distribute_income` or
 *   `update_distribution`, «Отменить» in the toast undoes it.
 * - `DistributionEditor`: the rows (sum / percent, account; the remainder last), the live preview, «осталось разложить»,
 *   red «перебор», «Остаток → счёт», optional `keep_on_card_min` — for quick add and rule forms too.
 * - `useUndoDistribution`: «Отменить раскладку» (`undo_distribution`), «Отменить» books the parts again.
 * - `lib/split-rows`: the editor's rows and the core's `DistributionRow`s.
 */
export { default as IncomeSplitSheet } from './ui/IncomeSplitSheet.vue'
export { default as DistributionEditor } from './ui/DistributionEditor.vue'
export { useIncomeDistribute, useUndoDistribution } from './model/use-income-distribute'
export {
  MAX_SPLIT_ROWS,
  type SplitRow,
  cutRows,
  distributionRows,
  emptyRow,
  fillRest,
  rowProblem,
  rowsOfParts,
  rowsOfRule,
} from './lib/split-rows'
