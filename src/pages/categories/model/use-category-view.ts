import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { CategoryNode } from '@/entities/category'
import { categoryLabel } from '@/shared/lib/categories'

import { archivedRoots, filterForest, liveRoots } from '../lib/category-filter'

/**
 * What the categories list shows at scale (Q46): the search (`?q=`) over categories and subcategories, the archive
 * behind its own row (`?archive=1`; a search lists archived matches itself), and which parents are open — all closed
 * at first; a search opens the parents whose subcategories matched.
 */
export function useCategoryView(spend: Ref<CategoryNode[]>, income: Ref<CategoryNode[]>) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()

  const text = computed<string>({
    get: () => (typeof route.query.q === 'string' ? route.query.q : ''),
    set: (value) => void router.replace({ query: { ...route.query, q: value || undefined } }),
  })
  const searching = computed(() => text.value.trim() !== '')
  const archiveOn = computed(() => route.query.archive === '1')
  function toggleArchive() {
    void router.replace({ query: { ...route.query, archive: archiveOn.value ? undefined : '1' } })
  }

  const labelOf = (category: Category) => categoryLabel(category, t)
  const found = computed(() => ({
    spend: filterForest(spend.value, text.value, labelOf),
    income: filterForest(income.value, text.value, labelOf),
  }))
  /** The archived top-level categories of the whole list, found or not: the row's count. */
  const archivedCount = computed(() => archivedRoots(spend.value).length + archivedRoots(income.value).length)
  const showArchived = computed(() => searching.value || archiveOn.value)
  const shown = (nodes: CategoryNode[]) => (showArchived.value ? nodes : liveRoots(nodes))
  const spendNodes = computed(() => shown(found.value.spend.nodes))
  const incomeNodes = computed(() => shown(found.value.income.nodes))
  const nothingFound = computed(() => searching.value && !spendNodes.value.length && !incomeNodes.value.length)

  const expanded = ref(new Set<string>())
  const parents = computed(() =>
    [...spend.value, ...income.value].filter((node) => node.children.length).map((node) => node.category.key),
  )
  const allOpen = computed(() => parents.value.length > 0 && parents.value.every((key) => expanded.value.has(key)))
  function toggle(key: string) {
    const next = new Set(expanded.value)
    if (!next.delete(key)) next.add(key)
    expanded.value = next
  }
  function open(key: string) {
    if (!expanded.value.has(key)) toggle(key)
  }
  /** «Expand all» / «Collapse all» of the head. */
  function toggleAll() {
    expanded.value = allOpen.value ? new Set() : new Set(parents.value)
  }
  watch(
    () => [...found.value.spend.open, ...found.value.income.open].join('\n'),
    (keys) => {
      if (searching.value) expanded.value = new Set(keys ? keys.split('\n') : [])
    },
    { immediate: true },
  )
  watch(searching, (on) => {
    if (!on) expanded.value = new Set()
  })

  return {
    text,
    searching,
    archiveOn,
    toggleArchive,
    archivedCount,
    spend: spendNodes,
    income: incomeNodes,
    nothingFound,
    expanded,
    toggle,
    open,
    toggleAll,
    allOpen,
  }
}
