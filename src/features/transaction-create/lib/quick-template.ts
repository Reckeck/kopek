import { samePeriod } from '@/entities/operation-period'

import type { QuickFormState } from './quick-form'

/** The template a quick operation was started from: what it filled, to tell whether the form still says the same. */
export interface QuickTemplatePick {
  id: string
  categories: string[]
  /** What its rule gave on the money date; `null` — no rule. */
  period: OpPeriod | null
  contactId: string
}

/** A save through the template (`create_transaction_from_template`, spec redesign-b B14). */
export interface TemplateSave {
  template: CreateFromTemplateInput
}

const sameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((value, index) => value === right[index])

/**
 * The template call for the form, or `null` when the form says something the template cannot carry: another category
 * or counterparty, a currency of its own, a fee, a payee, a spread, or a period other than the rule's (then the plain
 * `add_transaction` writes it). The rest — moment, amount, account, note — goes with the call.
 */
export function templateSaveOf(form: QuickFormState, input: TransactionInput): TemplateSave | null {
  const pick = form.template
  if (!pick || (input.type !== 'payment' && input.type !== 'topup')) return null
  const far = input.type === 'payment' ? input.to : input.from
  if (!sameList(form.categories, pick.categories) || form.contactId !== pick.contactId || form.assetCode) return null
  // A template stores no price tags (purchase-items): an expense with them is written plainly.
  if (input.fee || far || form.spread || input.common.items?.length) return null
  const removed = !form.period && Boolean(pick.period)
  if (!removed && !samePeriod(form.period, pick.period)) return null
  return {
    template: {
      template_id: pick.id,
      ...(input.common.timestamp ? { timestamp: input.common.timestamp } : {}),
      amount: input.amount,
      store_id: input.store_id,
      comment: input.common.comment,
      ...(removed ? { no_period_rule: true } : {}),
    },
  }
}

/**
 * The form after the money date moved under a picked template: its rule's period on the new date replaces the old one
 * while the chip still shows what the template gave (a period the user chose stays). `null` — nothing to change.
 */
export function followTemplatePeriod(form: QuickFormState, period: OpPeriod | null | undefined): QuickFormState | null {
  const pick = form.template
  if (!pick?.period || !period || samePeriod(period, pick.period) || !samePeriod(form.period, pick.period)) return null
  return { ...form, period, template: { ...pick, period } }
}
