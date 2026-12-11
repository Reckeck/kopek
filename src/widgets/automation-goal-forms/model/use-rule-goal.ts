import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { type RuleDraft, blankRule, graphOfRule, ruleOfGraph } from '@/shared/lib/rule-graph'
import { useWorkflowActions } from '@/features/workflow-manage'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * A goal saved as the rule editor's small scheme (Q116 «Откладывать», «Следить» on a balance): the rule read back from
 * the saved graph (`ruleOfGraph`), its money's currency beside a bare amount (Q114), the human name, «Сохранить»,
 * «Проверить» (a dry run on a copy) and «Удалить» with undo (the scheme saved again).
 */
export function useRuleGoal(
  props: { automationId: () => string | null; account: () => string | null | undefined },
  start: (account: string) => RuleDraft,
  autoName: (rule: RuleDraft, currency: string) => string,
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const actions = useWorkflowActions()
  const settings = useSettingsStore()
  const tree = useStoreTree()
  const nodes = computed(() =>
    flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)),
  )
  const rule = ref<RuleDraft>(start(props.account() ?? ''))
  const workflow = useQuery({
    // no placeholder: another scheme's rule must not fill this form
    queryKey: computed(() => WORKFLOW_KEYS.one(props.automationId() ?? '')),
    queryFn: () => call<Workflow>('get_workflow', { id: props.automationId() }),
    enabled: computed(() => Boolean(props.automationId())),
  })
  const saved = computed(() =>
    workflow.data.value && workflow.data.value.id === props.automationId() ? workflow.data.value : null,
  )
  const typedName = ref<string | null>(null)
  watch(
    saved,
    (stored) => {
      if (!stored) return
      try {
        const read = ruleOfGraph(JSON.parse(stored.graph) as WorkflowGraph)
        if (read) rule.value = { ...blankRule(), ...read }
      } catch {
        // a broken graph stays the blank rule; the host shows «Открыть в схеме»
      }
      typedName.value = stored.name
    },
    { immediate: true },
  )

  /** The money's currency: the wallet's own (Q72), else the base one. */
  const currency = computed(() => {
    const store = nodes.value.find((node) => node.store.id === rule.value.store)?.store
    const bound =
      store?.binding && typeof store.binding === 'object' && 'asset' in store.binding ? store.binding.asset.symbol : ''
    return (bound || store?.currency || settings.baseCurrency).toUpperCase()
  })
  const storeName = (id: string) => nodes.value.find((node) => node.store.id === id)?.store.name ?? ''
  const auto = computed(() => autoName(rule.value, currency.value))
  const name = computed({
    get: () => typedName.value ?? auto.value,
    set: (value: string) => (typedName.value = value.trim() ? value : null),
  })
  const graph = () => JSON.stringify(graphOfRule(rule.value, currency.value))
  const draftOf = (): WorkflowDraft => ({
    name: name.value.trim() || auto.value,
    description: saved.value?.description ?? '',
    active: saved.value?.active ?? true,
    graph: graph(),
    react_to_workflows: saved.value?.react_to_workflows ?? false,
    max_amount: saved.value?.max_amount ?? null,
    max_amount_currency: saved.value?.max_amount_currency ?? null,
  })
  function save(done: (id: string) => void) {
    actions.save.mutate(
      { id: props.automationId(), draft: draftOf() },
      { onSuccess: (result) => done(result.workflow.id) },
    )
  }
  const check = () => actions.dryRun.mutate({ graph: graph(), workflowId: props.automationId() })

  const remove = useMutation({
    mutationFn: async (args: { id: string; draft: WorkflowDraft }) => {
      await call('delete_workflow', { id: args.id })
      return args
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKFLOW_KEYS.list })
    },
    meta: {
      error: 'workflow.deleteFailed',
      success: (_data, vars) => t('automationGoals.deleted', { name: (vars as { draft: WorkflowDraft }).draft.name }),
      undo: async (_data, vars) => {
        await call<SavedWorkflow>('save_workflow', {
          input: { id: null, workflow: (vars as { draft: WorkflowDraft }).draft },
        })
        void queryClient.invalidateQueries({ queryKey: WORKFLOW_KEYS.list })
      },
    },
  })
  function removeIt(done: () => void) {
    const id = props.automationId()
    if (id) remove.mutate({ id, draft: draftOf() }, { onSuccess: done })
  }

  return {
    rule,
    nodes,
    currency,
    storeName,
    name,
    auto,
    saved,
    save,
    saving: actions.save.isPending,
    check,
    checking: actions.dryRun.isPending,
    removeIt,
  }
}

export type RuleGoalState = ReturnType<typeof useRuleGoal>
