/** The five ready rules of the period picker (board «Period picker — Phone»), in the board's order. */
export const PERIOD_RULE_PRESETS = [
  'prev_month',
  'prev_half_second',
  'this_half_first',
  'this_month',
  'next_month',
] as const
export type PeriodRulePreset = (typeof PERIOD_RULE_PRESETS)[number]

/** The kinds the picker offers, «Свой диапазон» last. */
export const PERIOD_KINDS: readonly PeriodKind[] = ['month', 'half', 'quarter', 'year', 'range']

/** The default rule of the operation's main category (`categories[0]`, core D3), if it has one. */
export function categoryPeriodRule(
  categories: readonly string[],
  all: readonly Category[] | undefined,
): PeriodRule | null {
  const main = categories[0]
  return (main && all?.find((category) => category.key === main)?.period_rule) || null
}
