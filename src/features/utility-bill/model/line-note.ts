import { formatQuantity } from '@/shared/lib/format'
import { composeSums, type SumPart } from '@/shared/lib/money-parts'

type T = (key: string, values?: Record<string, unknown>) => string

/** The rent an automation already pays: left out, so it is not paid twice. */
export const automated = (line: UtilityBillLine) =>
  'housing' in line.item.kind && Boolean(line.item.kind.housing.automation_id)

/** A line that can be paid now: it has a sum, is not paid yet and no automation pays it. */
export const payable = (line: UtilityBillLine) =>
  line.amount !== null && Number(line.amount) > 0 && Number(line.paid) === 0 && !automated(line)

/**
 * The line under an item's name (board 482759): «4 м³ × 46 ₽», «как в прошлый раз», «нет показаний · ≈ 1 270 ₽»,
 * «оплачено 184 ₽», or who pays the rent. The sums come as parts, so the row draws them as `<Money>`.
 */
export function lineNote(line: UtilityBillLine, t: T, automation: string | null): SumPart[] {
  const { mark, parts } = composeSums()
  const money = (value: string) =>
    mark({ amount: value, currency: line.item.currency, decimals: Number(value) % 1 ? 2 : 0 })
  return parts(noteText(line, t, automation, money))
}

function noteText(line: UtilityBillLine, t: T, automation: string | null, money: (value: string) => string): string {
  const { kind } = line.item
  if (Number(line.paid) > 0) return t('utilitiesScreen.billSheet.paid', { amount: money(line.paid) })
  if ('housing' in kind) {
    const day = kind.housing.due_day
    if (automated(line))
      return automation
        ? t('utilitiesScreen.billSheet.automatedNamed', { name: automation, day })
        : t('utilitiesScreen.billSheet.automated', { day })
    return t('utilitiesScreen.billSheet.rent', { day })
  }
  if (!('metered' in kind)) return t('utilitiesScreen.billSheet.asLastTime')
  if (line.amount === null)
    return line.estimate
      ? t('utilitiesScreen.billSheet.unreadAbout', { amount: money(line.estimate) })
      : t('utilitiesScreen.billSheet.unread')
  const { unit, tariff, formula } = kind.metered
  if (formula || line.consumption === null) return t('utilitiesScreen.billSheet.byFormula')
  return `${formatQuantity(line.consumption, 3)} ${unit} × ${money(tariff)}`
}
