/**
 * The human default names of the goal forms (spec automations-manager, «Default names are human»):
 * «Интернет · 99 ₽ · 21-го», «10% с дохода → Подушка». The labels and the sum come in already written.
 */
type Translate = (key: string, params?: Record<string, unknown>) => string

const joined = (parts: string[]) => parts.filter(Boolean).join(' · ')

/** «Интернет · 99 ₽ · 21-го» of a repeat; `when` is the form's `m<day>` / `w<weekday>` / `q…` / `n<days>`. */
export function regularName(input: { label: string; sum: string; when: string }, t: Translate): string {
  return joined([input.label, input.sum, whenWord(input.when, t)])
}

function whenWord(when: string, t: Translate): string {
  const value = Number(when.slice(1))
  if (when.startsWith('m') && Number.isInteger(value)) return t('automationGoals.name.day', { day: value })
  if (when.startsWith('w') && Number.isInteger(value)) return t(`schedule.weekday.${value}`)
  if (when.startsWith('n') && Number.isInteger(value)) return t('schedule.everyNDays', { days: value })
  return ''
}

/** «10% с дохода → Подушка», «5 000 ₽ · Зарплата → Подушка»: a percent or a sum, the income's category, the target. */
export function setAsideName(
  input: { share: string; sum: string; category: string; target: string },
  t: Translate,
): string {
  const part = input.share.trim() ? t('automationGoals.name.share', { share: input.share.trim() }) : input.sum
  const from = input.category ? `${part} · ${input.category}` : t('automationGoals.name.fromIncome', { part })
  return input.target ? `${from} → ${input.target}` : from
}

/** «Остаток Карта < 1 000 ₽», «Остаток Карта > 50 000 ₽». */
export function watchName(input: { store: string; sum: string; above?: boolean }, t: Translate): string {
  return t(input.above ? 'automationGoals.name.above' : 'automationGoals.name.below', {
    store: input.store,
    sum: input.sum,
  })
}

/** «BTC > 100 000 $». */
export function priceName(input: { asset: string; price: string; above: boolean }): string {
  return [input.asset, input.above ? '>' : '<', input.price].filter(Boolean).join(' ')
}
