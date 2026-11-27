import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { categoryForest, forestNodes, useCategorizationRules } from '@/entities/category'
import { orderedIds } from '@/features/categorization-rule-edit'
import { useCategories } from '@/shared/api/queries'

import { tabOf, type CategoriesTab } from '../lib/categories-tab'

const one = (value: unknown) => (typeof value === 'string' && value ? value : null)

/**
 * «Категории и правила»: the categories and the rules, the open tab (`?tab=`), the picked category (`?category=`) or
 * rule (`?rule=`) that the panel beside the table (a sheet on a phone) shows — all in the address, so Back undoes a
 * pick — and which dialog is open: the category's editor, the delete question, a rule's editor.
 */
export function useCategoriesScreen() {
  const route = useRoute()
  const router = useRouter()
  const categories = useCategories()
  const rules = useCategorizationRules()

  const query = (patch: Record<string, string | undefined>) => ({ ...route.query, ...patch })
  const tab = computed<CategoriesTab>({
    get: () => tabOf(route.query.tab),
    set: (value) =>
      void router.replace({
        query: query({ tab: value === 'categories' ? undefined : value, category: undefined, rule: undefined }),
      }),
  })

  const spend = computed(() => categoryForest(categories.data.value, rules.data.value, 'spend'))
  const income = computed(() => categoryForest(categories.data.value, rules.data.value, 'income'))
  const ruleList = computed(() => [...(rules.data.value ?? [])].sort((left, right) => left.order - right.order))
  const ruleIds = computed(() => orderedIds(rules.data.value ?? []))

  /** The category the panel shows; `null` once it is gone (deleted, or a stale address). */
  const shownNode = computed(() => {
    const key = one(route.query.category)
    return key
      ? (forestNodes([...spend.value, ...income.value]).find((node) => node.category.key === key) ?? null)
      : null
  })
  const shownRule = computed(() => {
    const id = one(route.query.rule)
    return id ? (ruleList.value.find((rule) => rule.id === id) ?? null) : null
  })
  /** Pick a row: a new history entry, so Back closes the panel again. */
  function show(patch: { category?: string; rule?: string }) {
    void router.push({ query: query({ category: patch.category, rule: patch.rule }) })
  }
  function closePanel() {
    void router.replace({ query: query({ category: undefined, rule: undefined }) })
  }

  /** The category the editor or the delete question is about; `null` in the editor is a new one. */
  const picked = ref<Category | null>(null)
  const newGroup = ref<CategoryGroup>('daily')
  /** The parent a new category starts under («Добавить подкатегорию»); `null` — the top level. */
  const newParent = ref<string | null>(null)
  const editOpen = ref(false)
  const deleteOpen = ref(false)
  const moveOpen = ref(false)
  const pickedRule = ref<CategorizationRule | null>(null)
  const ruleCategory = ref('')
  const ruleOpen = ref(false)

  function edit(category: Category) {
    picked.value = category
    editOpen.value = true
  }
  function add(group: CategoryGroup) {
    picked.value = null
    newGroup.value = group
    newParent.value = null
    editOpen.value = true
  }
  /** «Добавить подкатегорию» (board 522956): a new category inside `parent`. */
  function addChild(parent: Category) {
    picked.value = null
    newGroup.value = parent.group
    newParent.value = parent.key
    editOpen.value = true
  }
  /** «Переместить в…» (board 523170). */
  function askMove(category: Category) {
    picked.value = category
    moveOpen.value = true
  }
  function askDelete(category: Category) {
    picked.value = category
    deleteOpen.value = true
  }
  /** A rule's editor; a new rule may start pointing at `category` (the panel's «Добавить правило»). */
  function editRule(rule: CategorizationRule | null, category = '') {
    pickedRule.value = rule
    ruleCategory.value = category
    ruleOpen.value = true
  }
  /** The editor's «Правила» row: the rules tab, the editor closed. */
  function openRules() {
    editOpen.value = false
    tab.value = 'rules'
  }

  return {
    categories,
    rules,
    tab,
    spend,
    income,
    ruleList,
    ruleIds,
    shownNode,
    shownRule,
    show,
    closePanel,
    picked,
    newGroup,
    newParent,
    editOpen,
    deleteOpen,
    moveOpen,
    pickedRule,
    ruleCategory,
    ruleOpen,
    edit,
    add,
    addChild,
    askMove,
    askDelete,
    editRule,
    openRules,
  }
}
