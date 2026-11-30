import { PERIOD_RULE_PRESETS, type PeriodRulePreset } from './period-rule'

/** What the picker shows: no rule, one of the five presets, or «свой». */
export type RuleChoice = '' | PeriodRulePreset | 'custom'

/** The «свой» rule's fields: a kind of `month`, `half`, `quarter` or `year`, units from the money date's, a half. */
export interface CustomRule {
  kind: Exclude<PeriodKind, 'range'>
  offset: number
  half: RuleHalf | ''
}

export const CUSTOM_KINDS: readonly CustomRule['kind'][] = ['month', 'half', 'quarter', 'year']
export const DEFAULT_CUSTOM: CustomRule = { kind: 'month', offset: -1, half: '' }

const isPreset = (value: unknown): value is PeriodRulePreset =>
  typeof value === 'string' && (PERIOD_RULE_PRESETS as readonly string[]).includes(value)

/** The choice and the «свой» fields a stored rule opens with. */
export function choiceOf(rule: PeriodRule | null | undefined): { choice: RuleChoice; custom: CustomRule } {
  if (!rule) return { choice: '', custom: { ...DEFAULT_CUSTOM } }
  if (isPreset(rule)) return { choice: rule, custom: { ...DEFAULT_CUSTOM } }
  const { kind, offset, half } = rule.custom
  return {
    choice: 'custom',
    custom: { kind: kind === 'range' ? 'month' : kind, offset, half: half ?? '' },
  }
}

/** The rule a choice stands for; `null` is none. A half is kept only for the `half` kind. */
export function ruleOf(choice: RuleChoice, custom: CustomRule): PeriodRule | null {
  if (!choice) return null
  if (choice !== 'custom') return choice
  const offset = Math.trunc(Number(custom.offset) || 0)
  const half = custom.kind === 'half' && custom.half ? { half: custom.half } : {}
  return { custom: { kind: custom.kind, offset, ...half } }
}

/**
 * What `update_category` gets for the rule: the new one, `clear_period_rule` when it was taken off, nothing when it
 * stayed — never both (the core refuses them together).
 */
export function ruleChange(
  before: PeriodRule | null | undefined,
  after: PeriodRule | null,
): { period_rule?: PeriodRule; clear_period_rule?: boolean } {
  if (JSON.stringify(before ?? null) === JSON.stringify(after)) return {}
  return after ? { period_rule: after } : { clear_period_rule: true }
}
