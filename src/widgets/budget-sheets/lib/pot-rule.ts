/** The put-aside rule as the plan dialog edits it (budget rework W5b): a line per pot, a percent or a fixed sum. */

export type RuleMode = 'share' | 'fixed'

export interface RuleLine {
  /** `fund`, `goal:<id>` or `envelope:<id>`. */
  pot: string
  mode: RuleMode
  /** As typed; blank = the pot takes nothing. */
  value: string
}

export type RuleError = 'value' | 'share' | 'sum' | null

const parsed = (raw: string) => Number(raw.trim().replace(',', '.'))

/** The stored rule as lines; lines of pots that are gone stay, so «Применить» does not drop them unseen. */
export function ruleLines(rule: PutAsideRule | null | undefined): RuleLine[] {
  return (rule?.pots ?? []).map((line) =>
    line.fixed != null
      ? { pot: line.pot, mode: 'fixed', value: String(Number(line.fixed)) }
      : { pot: line.pot, mode: 'share', value: String(Number(line.share ?? 0)) },
  )
}

export const lineOf = (lines: readonly RuleLine[], pot: string): RuleLine =>
  lines.find((line) => line.pot === pot) ?? { pot, mode: 'share', value: '' }

/** The lines with one pot's line changed (added when the pot had none). */
export function withLine(lines: readonly RuleLine[], pot: string, patch: Partial<Omit<RuleLine, 'pot'>>): RuleLine[] {
  const next = { ...lineOf(lines, pot), ...patch }
  return lines.some((line) => line.pot === pot)
    ? lines.map((line) => (line.pot === pot ? next : line))
    : [...lines, next]
}

const filled = (lines: readonly RuleLine[]) => lines.filter((line) => line.value.trim() !== '')

/** The percents together: what the shares take of the month's put-aside. */
export const sharesTotal = (lines: readonly RuleLine[]): number =>
  Math.round(
    filled(lines)
      .filter((line) => line.mode === 'share')
      .reduce((sum, line) => sum + (Number.isFinite(parsed(line.value)) ? parsed(line.value) : 0), 0) * 100,
  ) / 100

/** What the core's `check_rule` would refuse: a value that is no sum, a share above 100 %, shares above 100 % together. */
export function ruleError(lines: readonly RuleLine[]): RuleError {
  for (const line of filled(lines)) {
    const value = parsed(line.value)
    if (!Number.isFinite(value) || value < 0) return 'value'
    if (line.mode === 'share' && value > 100) return 'share'
  }
  return sharesTotal(lines) > 100 ? 'sum' : null
}

/** The rule the draft carries: blank and zero lines take nothing and are left out. */
export function toRule(lines: readonly RuleLine[]): PutAsideRule {
  return {
    pots: filled(lines)
      .filter((line) => parsed(line.value) > 0)
      .map((line) => {
        const value = String(parsed(line.value))
        return line.mode === 'fixed'
          ? { pot: line.pot, share: null, fixed: value }
          : { pot: line.pot, share: value, fixed: null }
      }),
  }
}

export const sameRule = (left: readonly RuleLine[], right: readonly RuleLine[]): boolean =>
  JSON.stringify(toRule(left)) === JSON.stringify(toRule(right))
