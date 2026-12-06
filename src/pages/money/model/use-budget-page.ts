import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { activeCount, editorQuery, failedCount, pickerQuery, useJournal, useMine } from '@/widgets/automation-list'
import { goalStatus } from '@/widgets/budget-sheets'
import { useBudgetActions, useBudgetOverview, useDismissBudgetAction } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { useAreas } from '@/shared/lib/areas'
import { drillTo } from '@/shared/lib/drill'
import { type RegularPreset, presetQuery } from '@/shared/lib/regular-preset'
import { useI18n } from 'vue-i18n'

import { plannedIncome as plannedIncomeOf } from '../lib/budget-hero'
import { regularRows, regularTotal } from '../lib/regular-menu'
import { useBudgetMonth } from './use-budget-month'
import { useBudgetSheets } from './use-budget-sheets'

/** Actions shown before «Ещё N». */
export const TODO_SHOWN = 5

/**
 * What the Budget page reads and does: the month in the address, the overview and the to-do list of it, the three
 * sheets, the picked category row and the jumps its buttons make.
 */
export function useBudgetPage() {
  const { t } = useI18n()
  const router = useRouter()
  const route = useRoute()
  const areas = useAreas()
  const shown = useBudgetMonth()
  const overview = useBudgetOverview(shown.month)
  const actions = useBudgetActions(shown.month)
  const dismiss = useDismissBudgetAction(shown.month)
  const sheets = useBudgetSheets()
  const categories = useCategories()
  const mine = useMine()
  const journal = useJournal()
  const progress = useQuery({
    queryKey: ['goal-progress'],
    queryFn: () => call<GoalProgress[]>('get_goal_progress'),
    placeholderData: keepPreviousData,
  })

  /** The month's pool, the same query the plan and the limits dialogs read. */
  const calendar = useQuery({
    queryKey: computed(() => ['calendar', shown.month.value]),
    queryFn: () => call<CalendarMonth>('get_calendar', { month: shown.month.value }),
    placeholderData: keepPreviousData,
  })

  const data = computed(() => overview.data.value ?? null)
  const currency = computed(() => data.value?.currency ?? '')
  const plannedIncome = computed(() =>
    data.value && calendar.data.value?.month === data.value.month
      ? plannedIncomeOf(
          data.value.hero.income,
          data.value.currency,
          calendar.data.value.pool,
          calendar.data.value.currency,
        )
      : null,
  )
  const rows = computed(() => regularRows(mine.list.data.value ?? [], shown.month.value))
  const regular = computed(() => regularTotal(rows.value, currency.value))
  const automations = computed(() => ({
    active: activeCount(mine.list.data.value ?? []),
    failed: failedCount(journal.data.value ?? []),
  }))
  const goalsBehind = computed(
    () => (progress.data.value ?? []).filter((entry) => goalStatus(entry).kind === 'behind').length,
  )
  const limited = computed(() => (data.value?.categories ?? []).filter((row) => row.limit !== null).length)

  const selected = ref<string | null>(null)
  const picked = computed(() => data.value?.categories.find((row) => row.category_id === selected.value) ?? null)
  const nameOf = (id: string, fallback: string) => (id ? categoryKeyLabel(id, categories.data.value, t) : fallback)

  const operationsOf = (id: string) => void router.push(drillTo({ from: shown.month.value, category: id }))
  const ruleOf = (id: string) => void router.push({ name: 'money-categories', query: { category: id } })
  const openReport = (kind: string) =>
    void router.push({ name: 'money-reports', params: { kind }, query: shown.query.value })

  /** The simple level makes a regular payment in the editor over this page; the advanced level on «Автоматизации». */
  const advanced = computed(() => areas.on.value.advanced)
  const automationsShown = computed(() => areas.shown('automations'))
  const editorOf = (item: MineItem) =>
    advanced.value
      ? { name: 'automations', query: { edit: item.id, kind: item.kind } }
      : { query: { ...route.query, ...editorQuery(item) } }
  const newRegularTo = (preset: RegularPreset | null = null) => {
    const extra = preset ? presetQuery(preset) : {}
    return advanced.value
      ? { name: 'automations', query: { new: 'regular', ...extra } }
      : { query: { ...route.query, ...pickerQuery('regular'), ...extra } }
  }
  function openEditor(target: Parameters<typeof router.push>[0]) {
    selected.value = null
    void router.push(target)
  }

  return {
    shown,
    overview,
    data,
    currency,
    plannedIncome,
    actions,
    dismiss,
    sheets,
    categories,
    progress,
    rows,
    regular,
    automations,
    goalsBehind,
    limited,
    selected,
    picked,
    nameOf,
    operationsOf,
    ruleOf,
    openReport,
    automationsShown,
    editorOf,
    newRegularTo,
    openEditor,
  }
}

export type BudgetPage = ReturnType<typeof useBudgetPage>
