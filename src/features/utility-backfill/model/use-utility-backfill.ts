import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { parseDecimal } from '@/shared/lib/decimal'
import { nonNegativeAmount, required, useFormValidation } from '@/shared/lib/form'
import { previousPeriodOf } from '@/shared/lib/utility-period'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { backfillLines, writable } from '../lib/backfill-rows'

/**
 * «Посчитать показания по оплатам» (spec M5): the preview of `plan_utility_backfill`; a meter with no reading at all
 * first asks for one starting reading (required, checked on save) and plans again with it. «Записать» is
 * `apply_utility_backfill` — nothing is written before it.
 */
export function useUtilityBackfill(item: Ref<UtilityItem | null>, open: Ref<boolean>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const id = computed(() => item.value?.id ?? '')
  const enabled = computed(() => open.value && Boolean(item.value))
  const startPeriod = ref(previousPeriodOf(new Date()))
  const startValue = ref('')
  const needsStart = ref(false)

  const base = useQuery({
    queryKey: computed(() => ['utility-backfill', id.value, 'base']),
    queryFn: () => call<BackfillPlan>('plan_utility_backfill', { itemId: id.value, start: null }),
    enabled,
    placeholderData: keepPreviousData,
  })
  watch(
    [open, () => base.data.value],
    ([isOpen, plan], [wasOpen]) => {
      if (isOpen && !wasOpen) {
        startValue.value = ''
        startPeriod.value = previousPeriodOf(new Date())
        needsStart.value = false
      }
      if (isOpen && plan?.needs_start) needsStart.value = true
    },
    { immediate: true },
  )

  const start = computed<BackfillStart | null>(() => {
    const value = parseDecimal(startValue.value)
    return needsStart.value && value !== null && !nonNegativeAmount(value) ? { period: startPeriod.value, value } : null
  })
  const started = useQuery({
    queryKey: computed(() => ['utility-backfill', id.value, start.value]),
    queryFn: () => call<BackfillPlan>('plan_utility_backfill', { itemId: id.value, start: start.value }),
    enabled: computed(() => enabled.value && start.value !== null),
    placeholderData: keepPreviousData,
  })
  const plan = computed(() => (start.value ? started.data.value : base.data.value))
  const lines = computed(() => backfillLines(plan.value?.rows ?? []))
  const loaded = computed(() => plan.value !== undefined)
  const toWrite = computed(() => writable(lines.value).length)

  const form = useFormValidation(
    () => ({
      start: needsStart.value ? (required(startValue.value) ?? nonNegativeAmount(startValue.value)) : null,
      rows: loaded.value && !needsStart.value && !toWrite.value ? t('utilityBackfill.nothing') : null,
    }),
    { resetOn: open },
  )

  const apply = useMutation({
    mutationFn: () => call<BackfillPlan>('apply_utility_backfill', { itemId: id.value, start: start.value }),
    onSuccess: () => {
      void invalidateVaultData(queryClient)
      open.value = false
    },
    meta: {
      error: 'utilityBackfill.failed',
      success: (done) =>
        t('utilityBackfill.done', { count: (done as BackfillPlan).rows.filter((row) => row.reading !== null).length }),
    },
  })
  const run = (event?: Event) => form.submit(() => apply.mutate(), event)
  return { startPeriod, startValue, needsStart, lines, loaded, toWrite, form, apply, run, start }
}
