import { i18n } from '@/shared/config/i18n'
import { firstError, integerInRange, nonNegativeAmount, required } from '@/shared/lib/form'
import type { FieldError } from '@/shared/lib/form'

/** The most days an accrual is awaited after the purchase. */
export const MAX_DELAY_DAYS = 365

/** The rule of a card as the dialog edits it: amounts as plain decimals, blank = none. */
export interface RuleForm {
  percent: string
  perOperationCap: string
  perMonthCap: string
  minPurchase: string
  /** Category keys; a parent excludes its subcategories. */
  excluded: string[]
  payAsset: AssetRef | null
  payStoreId: string
  delayDays: string
}

export type RuleField = 'percent' | 'perOperationCap' | 'perMonthCap' | 'minPurchase' | 'delayDays'

export function emptyRuleForm(): RuleForm {
  return {
    percent: '',
    perOperationCap: '',
    perMonthCap: '',
    minPurchase: '',
    excluded: [],
    payAsset: null,
    payStoreId: '',
    delayDays: '',
  }
}

export function ruleFormOf(rule: CashbackRule | null | undefined): RuleForm {
  if (!rule) return emptyRuleForm()
  return {
    percent: rule.percent,
    perOperationCap: rule.per_operation_cap ?? '',
    perMonthCap: rule.per_month_cap ?? '',
    minPurchase: rule.min_purchase ?? '',
    excluded: [...(rule.excluded_categories ?? [])],
    payAsset: rule.pay_asset ?? null,
    payStoreId: rule.pay_store_id ?? '',
    delayDays: rule.delay_days ? String(rule.delay_days) : '',
  }
}

const blank = (raw: string) => raw.trim() === ''

/** The rule the core stores: a blank cap is no cap, a blank delay is 0 (nothing is awaited). */
export function ruleOf(form: RuleForm): CashbackRule {
  const amount = (raw: string) => (blank(raw) ? undefined : raw.trim())
  return {
    percent: form.percent.trim(),
    ...(amount(form.perOperationCap) ? { per_operation_cap: amount(form.perOperationCap) } : {}),
    ...(amount(form.perMonthCap) ? { per_month_cap: amount(form.perMonthCap) } : {}),
    ...(amount(form.minPurchase) ? { min_purchase: amount(form.minPurchase) } : {}),
    excluded_categories: form.excluded,
    ...(form.payAsset ? { pay_asset: form.payAsset } : {}),
    ...(form.payStoreId ? { pay_store_id: form.payStoreId } : {}),
    delay_days: blank(form.delayDays) ? 0 : Number(form.delayDays),
  }
}

/** What the core would refuse (V17), said under the field on save (rule 13): the percent 0–100, caps not negative. */
export function ruleErrors(form: RuleForm): Record<RuleField, FieldError> {
  const tooBig = Number(form.percent) > 100 ? i18n.global.t('validation.range', { min: 0, max: 100 }) : null
  const percent = firstError(required(form.percent), nonNegativeAmount(form.percent), tooBig)
  const optional = (raw: string) => (blank(raw) ? null : nonNegativeAmount(raw))
  return {
    percent,
    perOperationCap: optional(form.perOperationCap),
    perMonthCap: optional(form.perMonthCap),
    minPurchase: optional(form.minPurchase),
    delayDays: blank(form.delayDays) ? null : integerInRange(form.delayDays, 0, MAX_DELAY_DAYS),
  }
}
