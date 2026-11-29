import { type ComputedRef, type Ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Tag } from 'lucide-vue-next'

import { useCategories } from '@/shared/api/queries'
import { categoriesText } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'

import { orderedSelection, pickCategory } from '../../lib/category-pick'
import type { CategoryChoice, IconChoice } from './category-select.types'

interface SelectState {
  options: () => CategoryChoice[]
  multiple: () => boolean
  model: Ref<string | string[]>
  open: Ref<boolean>
}

/** A subcategory without an icon of its own wears its parent's (board 494191: the cart on «Мясо и рыба»). */
function iconOf(option: CategoryChoice) {
  const own = categoryIcon(option.value)
  return own === Tag && option.parent ? categoryIcon(option.parent) : own
}

/**
 * The selection of the category picker: one key (`string` model) or several (`multiple`, `string[]` model). A pick
 * in the several-categories mode follows `pickCategory`: a top-level category replaces and closes, a subcategory
 * toggles and the picker stays open. Its line reads «Продукты › Вода, Хлеб» (`categoriesText`).
 */
export function useCategorySelect(state: SelectState) {
  const { t } = useI18n()
  const categories = useCategories()
  const choices: ComputedRef<IconChoice[]> = computed(() =>
    state.options().map((option) => ({ ...option, icon: iconOf(option) })),
  )
  const selection = computed<string[]>(() => {
    const value = state.model.value
    if (Array.isArray(value)) return value
    return value ? [value] : []
  })

  function select(keys: string[]) {
    state.model.value = state.multiple() ? orderedSelection(keys, state.options()) : (keys[0] ?? '')
  }

  /** A row of the sheet: one choice closes; in the several-categories mode a subcategory toggles and stays open. */
  function pick(option: CategoryChoice) {
    if (!state.multiple()) {
      select([option.value])
      state.open.value = false
      return
    }
    const result = pickCategory(selection.value, option, state.options())
    select(result.selection)
    if (result.done) state.open.value = false
  }

  const text = computed(() => {
    const keys = selection.value
    if (keys.length === 0) return ''
    if (state.multiple() && categories.data.value) return categoriesText(keys, categories.data.value, t)
    return keys.map((key) => choices.value.find((option) => option.value === key)?.label ?? key).join(', ')
  })

  return { choices, selection, select, pick, text }
}
