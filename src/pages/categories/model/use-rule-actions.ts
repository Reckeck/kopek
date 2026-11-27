import { type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Pencil, Power, Trash2 } from 'lucide-vue-next'

import { moveRule, useRuleMutations } from '@/features/categorization-rule-edit'
import type { UiAction } from '@/shared/ui/context-menu'

/**
 * What can be done to a rule — the «⋯» of its row and the buttons of its panel: change it (`edit`), move it up or down
 * (the first match wins), switch it off or on, delete it. `ids` are every rule in the order they run.
 */
export function useRuleActions(ids: MaybeRefOrGetter<string[]>, edit: (rule: CategorizationRule) => void) {
  const { t } = useI18n()
  const { update, reorder, remove } = useRuleMutations()

  function move(rule: CategorizationRule, step: -1 | 1) {
    const before = toValue(ids)
    const next = moveRule(before, rule.id, step)
    if (next) reorder.mutate({ ids: next, before })
  }
  function actions(rule: CategorizationRule): UiAction[] {
    const list = toValue(ids)
    const draft = { pattern: rule.pattern, category: rule.category, active: !rule.active }
    return [
      { id: 'edit', icon: Pencil, label: t('actions.edit'), opens: true, run: () => edit(rule) },
      {
        id: 'up',
        icon: ArrowUp,
        label: t('categoriesScreen.rule.up'),
        disabled: list[0] === rule.id,
        run: () => move(rule, -1),
      },
      {
        id: 'down',
        icon: ArrowDown,
        label: t('categoriesScreen.rule.down'),
        disabled: list.at(-1) === rule.id,
        run: () => move(rule, 1),
      },
      {
        id: 'active',
        icon: Power,
        label: t(rule.active ? 'categoriesScreen.rule.turnOff' : 'categoriesScreen.rule.turnOn'),
        run: () => update.mutate({ before: rule, draft }),
      },
      {
        id: 'delete',
        icon: Trash2,
        label: t('actions.delete'),
        destructive: true,
        separated: true,
        run: () => remove.mutate({ rule, ids: list }),
      },
    ]
  }
  return { actions }
}
