import { computed, type Ref, ref, watch } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { OPERATION_TEMPLATES_KEY, templateInputOf, useOperationTemplates } from '@/entities/operation-template'
import { type SplitRow, distributionRows, emptyRow, rowProblem, rowsOfRule } from '@/features/income-distribute'
import { call } from '@/shared/api/ipc'

interface Source {
  automation: Ref<Automation | null>
  draft: Ref<TransactionInput | null>
  name: Ref<string>
  link: (templateId: string) => Promise<void>
}

/**
 * «Куда раскладывать» of a regular income (spec redesign-b B10, B11, B14; T89): the distribution rule lives in the
 * income's operation template (made and linked on the first save). The rows resolve live over the income as a draft
 * (`preview_distribution`); the stored rule's next payout is `preview_distribution_rule` (date, period, cut rows).
 */
export function useRegularDistribution({ automation, draft, name, link }: Source) {
  const queryClient = useQueryClient()
  const templates = useOperationTemplates()
  const template = computed(
    () => templates.data.value?.find((item) => item.id === automation.value?.operation_template_id) ?? null,
  )
  const rows = ref<SplitRow[]>([emptyRow()])
  const mode = ref<OnOtherAmount>('shrink_remainder')
  const keepMin = ref('')
  const tried = ref(false)
  watch(
    () => template.value?.distribution,
    (rule) => {
      const stored = rowsOfRule(rule?.rows ?? [])
      rows.value = stored.length ? stored : [emptyRow()]
      mode.value = rule?.on_other_amount ?? 'shrink_remainder'
      keepMin.value = rule?.keep_on_card_min ?? ''
    },
    { immediate: true },
  )
  const incomeStore = computed(() => (draft.value?.type === 'topup' ? draft.value.store_id : ''))
  const ready = computed(() => rows.value.every((row) => !rowProblem(row, incomeStore.value)))
  const keep = () => (Number(keepMin.value) > 0 ? { keep_on_card_min: keepMin.value } : {})

  const preview = useQuery({
    queryKey: computed(() => ['distribution-preview', 'regular', draft.value, rows.value, keepMin.value]),
    queryFn: () =>
      call<DistributionPreview>('preview_distribution', {
        input: { income: { source: 'draft', transaction: draft.value }, rows: distributionRows(rows.value), ...keep() },
      }),
    enabled: computed(() => draft.value !== null && ready.value),
    placeholderData: keepPreviousData,
    retry: false,
  })
  const next = useQuery({
    queryKey: computed(() => ['distribution-rule-preview', automation.value?.id, template.value?.distribution]),
    queryFn: () => call<DistributionPreview>('preview_distribution_rule', { automationId: automation.value?.id }),
    enabled: computed(() => Boolean(automation.value && template.value?.distribution)),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const refresh = () => {
    for (const queryKey of [OPERATION_TEMPLATES_KEY, ['distribution-rule-preview']])
      void queryClient.invalidateQueries({ queryKey })
  }
  const writeRule = (stored: OperationTemplate, rule: DistributionRule | undefined) =>
    call<OperationTemplate>('update_operation_template', {
      input: { id: stored.id, template: { ...templateInputOf(stored), distribution: rule } },
    })
  const save = useMutation({
    mutationFn: async (rule: DistributionRule) => {
      const stored = template.value
      if (stored) return { saved: await writeRule(stored, rule), before: stored.distribution }
      const income = draft.value
      if (income?.type !== 'topup') throw new Error('not an income')
      const saved = await call<OperationTemplate>('create_operation_template', {
        input: {
          name: name.value,
          kind: 'income',
          store_id: income.store_id,
          asset: income.asset,
          amount: income.amount,
          categories: income.common.categories,
          comment: '',
          distribution: rule,
        },
      })
      await link(saved.id)
      return { saved, before: undefined }
    },
    onSuccess: refresh,
    meta: {
      success: 'regularDistribution.saved',
      error: 'regularDistribution.saveFailed',
      undo: async (data) => {
        const { saved, before } = data as { saved: OperationTemplate; before: DistributionRule | undefined }
        await writeRule(saved, before)
        refresh()
      },
    },
  })

  /** A row with a problem or rows over the income show their messages and nothing is sent (rule 13). */
  function submit() {
    tried.value = true
    if (!ready.value || !preview.data.value || preview.data.value.over) return
    // The rule keeps the rows as asked; `keep_on_card_min` cuts them at each payout (B11).
    save.mutate({ rows: distributionRows(rows.value), on_other_amount: mode.value, ...keep() })
  }

  return { rows, mode, keepMin, tried, incomeStore, preview, next, save, submit }
}
