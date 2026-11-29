import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CATEGORIZATION_RULES_KEY } from '@/entities/category'
import { call } from '@/shared/api/ipc'

import { replaceId } from '../lib/rule-order'

/** A rule's fields as the editor sends them. */
export interface RuleDraft {
  pattern: string
  category: string
  active: boolean
}

const quoted = (rule: { pattern: string }) => `«${rule.pattern.trim()}»`

/**
 * The «text → category» rules: add, change, switch off, move and delete. Each says what it did and offers «Отменить»;
 * a deleted rule comes back in its old place (with a new id).
 */
export function useRuleMutations() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: CATEGORIZATION_RULES_KEY })
    void queryClient.invalidateQueries({ queryKey: ['categories'] })
  }

  const create = useMutation({
    mutationFn: (draft: RuleDraft) =>
      call<CategorizationRule>('create_categorization_rule', {
        input: { pattern: draft.pattern.trim(), category: draft.category },
      }),
    onSuccess: refresh,
    meta: {
      success: (data) => ({
        text: t('categoriesScreen.toast.ruleCreated'),
        description: quoted(data as CategorizationRule),
      }),
      error: 'categoriesScreen.toast.ruleFailed',
      undo: (data) => call('delete_categorization_rule', { id: (data as CategorizationRule).id }),
    },
  })

  const update = useMutation({
    mutationFn: async ({ before, draft }: { before: CategorizationRule; draft: RuleDraft }) => {
      await call('update_categorization_rule', { input: { id: before.id, ...draft, pattern: draft.pattern.trim() } })
      return before
    },
    onSuccess: refresh,
    meta: {
      success: (_data, variables) => {
        const { before, draft } = variables as { before: CategorizationRule; draft: RuleDraft }
        const key = before.active === draft.active ? 'ruleSaved' : draft.active ? 'ruleOn' : 'ruleOff'
        return { text: t(`categoriesScreen.toast.${key}`), description: quoted(draft) }
      },
      error: 'categoriesScreen.toast.ruleFailed',
      undo: (data) => {
        const rule = data as CategorizationRule
        return call('update_categorization_rule', {
          input: { id: rule.id, pattern: rule.pattern, category: rule.category, active: rule.active },
        })
      },
    },
  })

  const reorder = useMutation({
    mutationFn: async ({ ids }: { ids: string[]; before: string[] }) => {
      await call('reorder_categorization_rules', { ids })
    },
    onSuccess: refresh,
    meta: {
      success: 'categoriesScreen.toast.ruleMoved',
      error: 'categoriesScreen.toast.ruleFailed',
      undo: (_data, variables) =>
        call('reorder_categorization_rules', { ids: (variables as { before: string[] }).before }),
    },
  })

  const remove = useMutation({
    mutationFn: async ({ rule }: { rule: CategorizationRule; ids: string[] }) => {
      await call('delete_categorization_rule', { id: rule.id })
      return rule
    },
    onSuccess: refresh,
    meta: {
      success: (data) => ({
        text: t('categoriesScreen.toast.ruleDeleted'),
        description: quoted(data as CategorizationRule),
      }),
      error: 'categoriesScreen.toast.ruleFailed',
      undo: async (data, variables) => {
        const rule = data as CategorizationRule
        const back = await call<CategorizationRule>('create_categorization_rule', {
          input: { pattern: rule.pattern, category: rule.category },
        })
        if (!rule.active)
          await call('update_categorization_rule', {
            input: { id: back.id, pattern: back.pattern, category: back.category, active: false },
          })
        await call('reorder_categorization_rules', {
          ids: replaceId((variables as { ids: string[] }).ids, rule.id, back.id),
        })
      },
    },
  })

  return { create, update, reorder, remove }
}
