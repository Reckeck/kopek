/**
 * Picking the period of an operation («За что», spec redesign-b v3.1).
 * - `PeriodChip`: the chip (or the edit form's line) with the picker — presets, kinds, range — and «×».
 * - `stepPeriod`, `switchKind`: the picker's moves between normal forms.
 */
export * from './ui/period-chip'
export { stepPeriod, switchKind } from './lib/period-step'
