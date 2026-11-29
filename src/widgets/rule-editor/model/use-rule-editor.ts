import { computed, ref, watch, type MaybeRefOrGetter, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useWorkflowActions } from '@/features/workflow-manage'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

import { blankRule, graphOfRule, ruleOfGraph, type RuleDraft } from '@/shared/lib/rule-graph'

/**
 * The rule open in the editor: a new one (`id` null) or a saved scheme read back into the rows.
 * A scheme bigger than one event and one action is `locked`: the rows give way to a note and the
 * editor offers the scheme instead. A repeat is never opened here (its card has its own form).
 * `account` prefills a new rule's wallet (the page's «Счёт: …» filter, Q113).
 */
export function useRuleEditor(id: MaybeRefOrGetter<string | null>, account: MaybeRefOrGetter<string | null> = null) {
  const { t } = useI18n()
  const actions = useWorkflowActions()
  const router = useRouter()
  const rule = ref<RuleDraft>(blankRule())
  const current = computed(() => toValue(id))

  const workflow = useQuery({
    // no placeholder: another rule; the rows must not show the one before
    queryKey: computed(() => WORKFLOW_KEYS.one(current.value ?? '')),
    queryFn: () => call<Workflow>('get_workflow', { id: current.value }),
    enabled: computed(() => Boolean(current.value)),
  })
  const read = computed(() => {
    const saved = workflow.data.value
    if (!current.value || !saved || saved.id !== current.value || saved.automation) return null
    try {
      return ruleOfGraph(JSON.parse(saved.graph) as WorkflowGraph)
    } catch {
      return null
    }
  })
  /** Saved, but not a rule the rows can hold. */
  const locked = computed(() => Boolean(current.value && workflow.data.value?.id === current.value && !read.value))

  watch(
    [current, read],
    () => {
      rule.value = read.value ? { ...read.value } : { ...blankRule(), store: toValue(account) ?? '' }
    },
    { immediate: true },
  )

  const settings = useSettingsStore()
  const tree = useStoreTree()
  /** The money's currency: the wallet's own (Q72), else the base one; the core needs it beside a bare amount (Q114). */
  const currency = () => {
    const store = flattenStoreTree(tree.data.value ?? []).find((entry) => entry.store.id === rule.value.store)?.store
    const bound =
      store?.binding && typeof store.binding === 'object' && 'asset' in store.binding ? store.binding.asset.symbol : ''
    return (bound || store?.currency || settings.baseCurrency).toUpperCase()
  }
  const graph = () => JSON.stringify(graphOfRule(rule.value, currency()))
  const name = () =>
    workflow.data.value?.name || `${t(`rule.event.${rule.value.event}`)} → ${t(`rule.action.${rule.value.action}`)}`

  function save(onSaved?: (saved: Workflow) => void) {
    const saved = current.value ? workflow.data.value : null
    const draft: WorkflowDraft = {
      name: name(),
      description: saved?.description ?? '',
      active: saved?.active ?? true,
      graph: graph(),
      react_to_workflows: saved?.react_to_workflows ?? false,
      max_amount: saved?.max_amount ?? null,
      max_amount_currency: saved?.max_amount_currency ?? null,
    }
    actions.save.mutate({ id: current.value, draft }, { onSuccess: (result) => onSaved?.(result.workflow) })
  }

  /** «Проверить»: the rule played once on a copy of the vault; the toast says what it would do. */
  const check = () => actions.dryRun.mutate({ graph: graph(), workflowId: current.value })

  /** «Открыть схемой»: the saved rule in the scheme editor, a new one as an empty scheme. */
  const openScheme = () =>
    void router.push(
      current.value ? { name: 'workflow-edit', params: { id: current.value } } : { name: 'workflow-new' },
    )

  return {
    rule,
    openScheme,
    locked,
    loading: computed(() => Boolean(current.value) && workflow.isPending.value),
    saving: actions.save.isPending,
    checking: actions.dryRun.isPending,
    save,
    check,
  }
}

export type RuleEditorState = ReturnType<typeof useRuleEditor>
