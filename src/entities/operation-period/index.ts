/**
 * The operation period («за что», spec redesign-b v3.1): normal forms, labels, the picker's rules and the error keys.
 * - `lib/period-form`: builders of the normal forms, `periodProblem` / `isNormalPeriod` (core P2, B5), months touched.
 * - `lib/period-label`: «за окт», «за 16–31 окт»; `periodBadge` for a row; the hint of B7.
 * - `lib/period-rule`: the five presets, the kinds, a category's default rule.
 * - `lib/period-errors`: stable codes → `distribution.error.*`; the period checks → `period.error.*`.
 * - `lib/period-refusal`: a refused save → the message under the chip.
 * - `model/use-period-rule`: `resolve_period_rule` and `preview_spread` as queries.
 */
export * from './lib/period-form'
export * from './lib/period-label'
export * from './lib/period-rule'
export * from './lib/period-errors'
export * from './model/use-period-rule'
export * from './lib/period-refusal'
