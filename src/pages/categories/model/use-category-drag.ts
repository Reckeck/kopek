import { ref } from 'vue'

import { canMove, useCategoryMutations } from '@/features/category-edit'
import { useCategories } from '@/shared/api/queries'

import { dropAllowed } from '../lib/category-drop'

/**
 * Dragging a category row onto another one puts it inside (board 523587: «перетащите строку на другую категорию»);
 * dropping it on its section's head lifts it to the top level. The move goes through the same mutation as
 * «Переместить в…», so the toast offers «Отменить». A pointer-only shortcut: «Переместить в…» does the same by touch.
 */
export function useCategoryDrag() {
  const categories = useCategories()
  const { move } = useCategoryMutations()
  const dragged = ref<Category | null>(null)
  /** The row key under the dragged one, or `''` for a section head (the top level). */
  const over = ref<string | null>(null)

  const find = (key: string) => categories.data.value?.find((entry) => entry.key === key) ?? null

  function start(category: Category, event: DragEvent) {
    if (!canMove(categories.data.value, category)) return event.preventDefault()
    dragged.value = category
    event.dataTransfer?.setData('text/plain', category.key)
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  }
  /** `target` is a row's key, or `''` for a section head. */
  function enter(target: string, event: DragEvent) {
    const source = dragged.value
    if (!source || !dropAllowed(categories.data.value, source, target ? find(target) : null)) return
    event.preventDefault()
    over.value = target
  }
  function leave(target: string) {
    if (over.value === target) over.value = null
  }
  function drop(target: string) {
    const source = dragged.value
    const parent = target ? find(target) : null
    end()
    if (!source || !dropAllowed(categories.data.value, source, parent)) return
    move.mutate({ category: source, parent })
  }
  function end() {
    dragged.value = null
    over.value = null
  }
  return { dragged, over, start, enter, leave, drop, end }
}
