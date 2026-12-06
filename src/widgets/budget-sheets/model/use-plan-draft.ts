import { type Ref, computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { MONTH_BALANCE_KEY, MONTH_FLOW_KEY, useMonthBalance } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { useFormValidation } from '@/shared/lib/form'
import { currentMonth } from '@/shared/lib/period'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { useSettingsStore } from '@/shared/store/settings'

import { monthBalanceFilter } from '../lib/month-filter'
import { ruleError } from '../lib/pot-rule'
import { type PlanFields, manualError, percentError, planFields, sameFields, toPlanDraft } from '../lib/plan-draft'

/** How long the fields rest before the preview is asked again. */
const PREVIEW_DELAY_MS = 250

/**
 * The plan dialog's draft (budget rework W4, D5): the fields start from the stored plan every time the dialog opens,
 * every valid change asks the core what it would give (`preview_month_plan`, nothing is written), «Применить» stores
 * the whole draft in one call and «Отмена» simply closes.
 */
export function usePlanDraft(open: Ref<boolean>) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const queryClient = useQueryClient()
  const balance = useMonthBalance(() => monthBalanceFilter(currentMonth()))
  const stored = () => planFields(settings.vault ?? null, settings.app?.timezone ?? '')
  const fields = reactive<PlanFields>(stored())
  /** The accounts the projection shows; empty = all everyday accounts summed (D6). */
  const storeId = ref('')

  const form = useFormValidation<'percent' | 'manualIncome' | 'manualExpenses' | 'rule'>(
    () => ({
      percent: percentError(fields.percent) ? t('settings.savingsRateInvalid') : null,
      manualIncome: manualError(fields.manualIncome) ? t('settings.manualInvalid') : null,
      manualExpenses: manualError(fields.manualExpenses) ? t('settings.manualInvalid') : null,
      rule: ((error) => (error ? t(`pots.rule.error.${error}`) : null))(ruleError(fields.rule)),
    }),
    { resetOn: open },
  )
  const draft = computed(() =>
    toPlanDraft(fields, settings.vault?.carry_since ?? null, balance.data.value?.rows[0]?.month ?? currentMonth()),
  )
  const dirty = computed(() => !sameFields(fields, stored()))

  /** The draft the preview was last asked for: it follows the fields after a short rest, and at once on opening. */
  const asked = ref<PlanDraft | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(open, (now) => {
    if (!now) return
    Object.assign(fields, stored())
    storeId.value = ''
    clearTimeout(timer)
    asked.value = draft.value
  })
  watch(draft, (next) => {
    if (!next || !open.value) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      asked.value = next
    }, PREVIEW_DELAY_MS)
  })
  onScopeDispose(() => clearTimeout(timer))

  const preview = useQuery({
    queryKey: computed(() => ['plan-preview', asked.value, storeId.value]),
    queryFn: () =>
      call<PlanPreview>('preview_month_plan', { draft: asked.value, storeIds: storeId.value ? [storeId.value] : null }),
    enabled: computed(() => open.value && asked.value !== null),
    placeholderData: keepPreviousData,
  })

  const apply = useMutation({
    mutationFn: async (next: PlanDraft) => {
      const saved = await call<Settings>('apply_month_plan', { draft: next })
      if (fields.timezone !== (settings.app?.timezone ?? '')) await settings.updateApp({ timezone: fields.timezone })
      return saved
    },
    onSuccess: (saved) => {
      settings.vault = saved
      for (const queryKey of [
        ...PLANNING_KEYS,
        [...MONTH_BALANCE_KEY],
        [...MONTH_FLOW_KEY],
        ['calendar'],
        ['plan-preview'],
        ['savings'],
      ])
        void queryClient.invalidateQueries({ queryKey })
      open.value = false
    },
    meta: { error: 'settings.saveFailed', success: () => t('budgetSheets.plan.applied') },
  })

  /** «Применить»: an invalid field gets its message and the focus; an untouched draft just closes. */
  function submit(event?: Event) {
    form.submit(() => {
      if (!dirty.value || !draft.value) open.value = false
      else apply.mutate(draft.value)
    }, event)
  }

  return { fields, storeId, form, dirty, preview, apply, submit }
}
