import { type CustomRule, choiceOf, type RuleChoice, ruleOf } from '@/entities/operation-period'
import { i18n } from '@/shared/config/i18n'
import { type FieldError, positiveAmount, required } from '@/shared/lib/form'

/** The template editor's fields (spec redesign-b B13; no distribution rule yet, T87). */
export interface TemplateDraft {
  name: string
  kind: TemplateKind
  categories: string[]
  storeId: string
  /** Blank: the amount is typed each time. */
  amount: string
  comment: string
  choice: RuleChoice
  custom: CustomRule
}
export type TemplateField = 'name' | 'category' | 'storeId' | 'amount'

/** A new template, or the stored one to change. */
export function draftOf(template?: OperationTemplate | null, kind: TemplateKind = 'income'): TemplateDraft {
  const rule = choiceOf(template?.period_rule)
  return {
    name: template?.name ?? '',
    kind: template?.kind ?? kind,
    categories: [...(template?.categories ?? [])],
    storeId: template?.store_id ?? '',
    amount: template?.amount ?? '',
    comment: template?.comment ?? '',
    choice: rule.choice,
    custom: rule.custom,
  }
}

const sameName = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase()

/** What a field lacks (rule 13); a name taken by another live template is said before the core refuses it. */
export function draftErrors(
  draft: TemplateDraft,
  others: readonly OperationTemplate[],
  id: string | null,
): Record<TemplateField, FieldError> {
  const taken = others.some((other) => other.id !== id && !other.archived && sameName(other.name, draft.name))
  return {
    name: required(draft.name.trim()) ?? (taken ? i18n.global.t('templates.nameTaken') : null),
    category: required(draft.categories.length ? 'picked' : '', 'pickCategory'),
    storeId: required(draft.storeId, 'pickStore'),
    amount: draft.amount.trim() ? positiveAmount(draft.amount) : null,
  }
}

/** The template input; `asset` is the account's own one, which the quick add writes the operation in. */
export function draftInput(
  draft: TemplateDraft,
  asset: AssetRef | null,
  kept?: OperationTemplate | null,
): OperationTemplateInput {
  const rule = ruleOf(draft.choice, draft.custom)
  return {
    name: draft.name.trim(),
    kind: draft.kind,
    categories: [...draft.categories],
    comment: draft.comment.trim(),
    ...(draft.storeId ? { store_id: draft.storeId } : {}),
    ...(asset ? { asset } : {}),
    ...(draft.amount.trim() ? { amount: draft.amount.trim() } : {}),
    ...(kept?.contact_id ? { contact_id: kept.contact_id } : {}),
    ...(rule ? { period_rule: rule } : {}),
    // The rule «Куда раскладывать» is T87's; an edit keeps the stored one.
    ...(kept?.distribution && draft.kind === 'income' ? { distribution: kept.distribution } : {}),
  }
}
