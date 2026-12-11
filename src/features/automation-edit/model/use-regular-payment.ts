import { computed, ref, watch, type Ref } from 'vue'
import type { RegularPreset } from '@/shared/lib/regular-preset'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { useFillOnOpen } from '@/shared/lib/close-reset'
import { useFormValidation } from '@/shared/lib/form'
import { dateInputToIso, localDate, scheduleText } from '@/shared/lib/planning'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { txLegs } from '@/shared/lib/transactions'
import type { PickerOption } from '@/shared/ui/option-picker'

import {
  MONTH_DAYS,
  type RegularFields,
  WEEKDAY_NUMBERS,
  regularFieldsOf,
  scheduleOfWhen,
} from '../lib/regular-payment'
import { templateErrors } from '../lib/template-input'

/** The state of «Регулярный платёж» (boards 482064, 1029000): its fields, the pickers' items, the next dates and the checks. */
export function useRegularPayment(
  open: Ref<boolean>,
  automation: () => Automation | null,
  preset: () => RegularPreset | null = () => null,
) {
  const { t } = useI18n()
  const tree = useStoreTree()
  const categories = useCategories()
  const nodes = computed(() =>
    flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)),
  )
  const today = localDate(new Date())
  const fields = ref<RegularFields>(regularFieldsOf(null, '', today))

  // Filled at the opening, also when the sheet is created open by `?edit=` with the automations already read (Q66).
  useFillOnOpen(
    open,
    () => {
      const stored = automation()
      const template = stored ? (stored.template as unknown as Transaction) : null
      const everyday = nodes.value.find((node) => node.store.purpose === 'everyday') ?? nodes.value[0]
      const storeId = (template && txLegs(template)[0]?.store_id) || everyday?.store.id || ''
      fields.value = regularFieldsOf(stored, storeId, today, preset())
    },
    () => automation()?.id ?? null,
  )

  // The wallets may come after the sheet opened: a new payment then takes the everyday one.
  watch(nodes, (list) => {
    if (!open.value || fields.value.storeId || !list.length) return
    fields.value.storeId = (list.find((node) => node.store.purpose === 'everyday') ?? list[0]).store.id
  })

  const schedule = computed(() => scheduleOfWhen(fields.value.when))
  const kind = computed(() => fields.value.draft.kind)

  const whenOptions = computed<PickerOption[]>(() => {
    const options: PickerOption[] = [
      ...MONTH_DAYS.map((day) => ({
        value: `m${day}`,
        label: t('regularPayment.when.monthly', { day }),
        group: t('regularPayment.when.month'),
      })),
      ...WEEKDAY_NUMBERS.map((weekday) => ({
        value: `w${weekday}`,
        label: t('regularPayment.when.weekly', { weekday: t(`schedule.weekday.${weekday}`) }),
        group: t('regularPayment.when.week'),
      })),
    ]
    // A day past the 28th or «every N days» stored elsewhere stays choosable as it is.
    if (!options.some((option) => option.value === fields.value.when) && schedule.value)
      options.unshift({ value: fields.value.when, label: whenText(schedule.value) })
    return options
  })
  function whenText(value: Schedule): string {
    if ('monthly' in value) return t('regularPayment.when.monthly', { day: value.monthly.day })
    if ('quarterly' in value) return scheduleText(value, t)
    if ('weekly' in value)
      return t('regularPayment.when.weekly', { weekday: t(`schedule.weekday.${value.weekly.weekday}`) })
    return t('schedule.everyNDays', { days: value.every_n_days.days })
  }
  const categoryChoices = computed<PickerOption[]>(() =>
    categoryOptions(categories.data.value, t, kind.value === 'topup' ? ['income'] : ['fixed', 'daily', 'savings']).map(
      (option) => ({ value: option.value, label: option.label, group: option.groupLabel }),
    ),
  )
  const periodOptions = computed<PickerOption[]>(() =>
    (['0', '-1'] as const).map((value) => ({ value, label: t(`regularPayment.period.${value}`) })),
  )
  const shiftOptions = computed<PickerOption[]>(() =>
    (['none', 'back', 'forward'] as const).map((value) => ({ value, label: t(`regularPayment.shift.${value}`) })),
  )

  /** «Ближайшие: 22 ноября, 22 декабря, 22 января». */
  const dates = useQuery({
    queryKey: computed(() => ['automation-dates', schedule.value, fields.value.workdayShift]),
    queryFn: () =>
      call<string[]>('preview_automation_dates', {
        input: {
          schedule: schedule.value,
          starts_at: dateInputToIso(today),
          workday_shift: fields.value.workdayShift,
          time: null,
        },
      }),
    enabled: computed(() => open.value && schedule.value !== null),
    placeholderData: keepPreviousData,
  })

  const form = useFormValidation(
    () => {
      const found = templateErrors(fields.value.draft, fields.value.storeId)
      return {
        amount: found.amount ?? null,
        category: found.category ?? null,
        store: found.store ?? null,
        to: found.to ?? null,
        when: schedule.value ? null : t('validation.required'),
      }
    },
    { resetOn: open },
  )

  return { fields, nodes, schedule, kind, whenOptions, categoryChoices, periodOptions, shiftOptions, dates, form }
}
