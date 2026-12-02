import type { QuickFormState } from '@/features/transaction-create'

import type { QuickMore, QuickMoreField } from './quick-more'

/**
 * Quick add at the simple level (spec app-levels): only the amount, the category, the account, the note, the date and a
 * transfer between accounts. Everything else belongs to the advanced level and is one of these fields.
 */
export type LevelField =
  | 'fee'
  | 'receipt'
  | 'taxes'
  | 'withheld'
  | 'event'
  | 'period'
  | 'split'
  | 'expected'
  | 'cashback'
  | 'chain'
  | 'losses'
  | 'parts'
  | 'property'

/** The fields of «Ещё» a level or a module gates; the others stay at every level. */
export const GATED_MORE_FIELDS: readonly QuickMoreField[] = ['fee', 'receipt', 'taxes', 'withheld', 'event', 'property']

/** What the settings say; `known` is false until the vault settings have arrived (rule 17). */
export interface QuickLevel {
  known: boolean
  advanced: boolean
}

/**
 * What the vault already has for this operation, which keeps a field open at the simple level (D2: an existing rule or
 * link is data): a cashback rule on the account, a period rule on the category, the «Имущество» module or an object
 * already linked.
 */
export interface QuickContext {
  cashbackRule: boolean
  periodRule: boolean
  propertyModule: boolean
  propertyLinked: boolean
}

/** The fields that hold a value. */
export type HeldFields = Partial<Record<LevelField, boolean>>

/**
 * The fields an operation being edited already holds (D2: data is never hidden). Read once when the edit opens, so a
 * field the user empties while typing does not vanish under their hands.
 */
export function heldFieldsOf(form: QuickFormState, more: QuickMore): HeldFields {
  return {
    fee: more.fee.trim() !== '',
    receipt: more.receiptAmount.trim() !== '',
    taxes: more.taxes.length > 0,
    withheld: more.withheld.amount.trim() !== '' || more.withheld.gross.trim() !== '',
    event: more.eventId !== '',
    period: form.period !== null || form.spread !== null,
    parts: form.toParts.length > 0,
  }
}

/**
 * Which advanced fields Quick add draws. At the advanced level all of them; at the simple level only those an edited
 * operation held on opening (D2), and an expected state the form carries. Nothing before the settings arrive, so a
 * field does not pop in later (D7). A cashback rule, a period rule, the «Имущество» module or a linked object keep
 * their field (`context`); the chain link, the income split and the exchange loss line are advanced only.
 */
export function quickFieldsShown(
  level: QuickLevel,
  held: HeldFields,
  form: Pick<QuickFormState, 'expected'>,
  context: QuickContext,
): Record<LevelField, boolean> {
  const open = level.known && level.advanced
  const shown = (field: LevelField) => open || Boolean(held[field])
  return {
    fee: shown('fee'),
    receipt: shown('receipt'),
    taxes: shown('taxes'),
    withheld: shown('withheld'),
    event: shown('event'),
    period: shown('period') || context.periodRule,
    split: open,
    expected: open || Boolean(form.expected),
    cashback: open || context.cashbackRule,
    chain: open,
    losses: open,
    parts: shown('parts'),
    property: context.propertyModule || context.propertyLinked,
  }
}

/** The fields of «Ещё» left out of the sheet. */
export function hiddenMoreFields(shown: Record<LevelField, boolean>): QuickMoreField[] {
  return GATED_MORE_FIELDS.filter((field) => !shown[field as LevelField])
}
