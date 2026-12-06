import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useBudgetActions, useDismissBudgetAction, useMonthFlow } from '@/entities/report'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { useAreas } from '@/shared/lib/areas'
import { drillTo } from '@/shared/lib/drill'
import { withViewTransition } from '@/shared/lib/motion'
import { useIsPhone } from '@/shared/lib/phone'
import { type RegularPreset, presetQuery } from '@/shared/lib/regular-preset'
import { useI18n } from 'vue-i18n'

import { FLOW_KINDS, categoryOf as categoryKeyOf, pickOf } from '../lib/flow-view'
import { useBudgetMonth } from './use-budget-month'
import { useBudgetSheets } from './use-budget-sheets'

/** Actions shown before «Ещё N». */
export const TODO_SHOWN = 5

/**
 * What «Месяц» reads and does: the month in the address, its flow and to-do list, the three sheets, which groups
 * are open, the picked row (its detail panel) and the jumps the rows make.
 */
export function useBudgetPage() {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const areas = useAreas()
  const phone = useIsPhone()
  const shown = useBudgetMonth()
  const flow = useMonthFlow(shown.month)
  const actions = useBudgetActions(shown.month)
  const dismiss = useDismissBudgetAction(shown.month)
  const sheets = useBudgetSheets()
  const categories = useCategories()

  const data = computed(() => flow.data.value ?? null)
  const currency = computed(() => data.value?.currency ?? '')

  /** Open groups. `?group=` (a link from Home) opens one; a desktop starts on the flexible spending. */
  const asked = FLOW_KINDS.find((kind) => kind === route.query.group)
  const opened = ref<FlowGroupKind[]>(asked ? [asked] : phone.value ? [] : ['flexible'])
  const isOpen = (kind: FlowGroupKind) => opened.value.includes(kind)
  /** A phone keeps one group open at a time. */
  function setOpen(kind: FlowGroupKind, open: boolean) {
    const rest = phone.value ? [] : opened.value.filter((entry) => entry !== kind)
    opened.value = open ? [...rest, kind] : opened.value.filter((entry) => entry !== kind)
  }

  /** The picked row's key (or a group's: `flexible`, `fixed`). */
  const selected = ref<string | null>(null)
  const picked = computed(() => (data.value ? pickOf(data.value, selected.value) : null))
  const pick = (key: string | null) =>
    void withViewTransition(() => {
      selected.value = selected.value === key ? null : key
    }, 'panel')
  const nameOf = (id: string, fallback: string) => (id ? categoryKeyLabel(id, categories.data.value, t) : fallback)

  /** A row's name: a category by its key (renamed and built-in ones), a nameless part by what it is. */
  const rowName = (row: FlowRow) => {
    const category = categoryKeyOf(row.key)
    if (category !== null) return nameOf(category, row.name)
    return row.name || t(`monthFlow.source.${row.source}`)
  }
  /** Open the flexible group on a category and show its panel (a to-do's «Почему»). */
  function showCategory(id: string) {
    setOpen('flexible', true)
    selected.value = `category:${id}`
  }

  const operationsOf = (id: string) => void router.push(drillTo({ from: shown.month.value, category: id }))
  const categoryOf = (id: string) =>
    void router.push({ name: 'money-category', params: { key: id }, query: shown.query.value })
  /** A payment's editor: the simple level's on «Платежи», the advanced level's on «Автоматизации». */
  const paymentOf = (id: string) =>
    void router.push({
      name: areas.on.value.advanced ? 'automations' : 'money-regular',
      query: { edit: id, kind: 'repeat' },
    })
  const ruleOf = (id: string) => void router.push({ name: 'money-categories', query: { category: id } })

  /** A new payment: the simple level's form on «Платежи», the advanced level's on «Автоматизации». */
  const newRegularTo = (preset: RegularPreset | null = null) => ({
    name: areas.on.value.advanced ? 'automations' : 'money-regular',
    query: { new: 'regular', ...(preset ? presetQuery(preset) : {}) },
  })
  function openEditor(target: Parameters<typeof router.push>[0]) {
    selected.value = null
    void router.push(target)
  }

  return {
    shown,
    flow,
    data,
    currency,
    opened,
    isOpen,
    setOpen,
    pick,
    actions,
    dismiss,
    sheets,
    categories,
    selected,
    picked,
    nameOf,
    rowName,
    showCategory,
    operationsOf,
    ruleOf,
    categoryOf,
    paymentOf,
    newRegularTo,
    openEditor,
  }
}

export type BudgetPage = ReturnType<typeof useBudgetPage>
