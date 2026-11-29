import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ArchiveRestore, FolderInput, Pencil, Plus, Trash2 } from 'lucide-vue-next'

import { canMove, useCategoryMutations } from '@/features/category-edit'
import { useCategories } from '@/shared/api/queries'
import type { UiAction } from '@/shared/ui/context-menu'

/** What a category's actions ask the screen to open. */
export interface CategoryActionHandlers {
  edit: () => void
  delete: () => void
  addChild: () => void
  move: () => void
}

/**
 * A category's actions (board 522713 «Category actions»): «Изменить», «Добавить подкатегорию» (a live top-level one),
 * «Переместить в…» (one without subcategories of its own — one level), «В архив» / «Вернуть», «Удалить».
 */
export function useCategoryActions(category: Ref<Category>, on: CategoryActionHandlers) {
  const { t } = useI18n()
  const { archive } = useCategoryMutations()
  const categories = useCategories()

  return computed<UiAction[]>(() => {
    const current = category.value
    const actions: UiAction[] = [{ id: 'edit', icon: Pencil, label: t('actions.edit'), opens: true, run: on.edit }]
    if (!current.parent && !current.archived)
      actions.push({ id: 'add-child', icon: Plus, label: t('subcatScreen.addChild'), opens: true, run: on.addChild })
    if (canMove(categories.data.value, current))
      actions.push({ id: 'move', icon: FolderInput, label: t('subcatScreen.moveTo'), opens: true, run: on.move })
    actions.push(
      {
        id: 'archive',
        icon: current.archived ? ArchiveRestore : Archive,
        label: t(current.archived ? 'categoriesScreen.actions.restore' : 'categoriesScreen.actions.archive'),
        run: () => archive.mutate({ category: current, archived: !current.archived }),
      },
      {
        id: 'delete',
        icon: Trash2,
        label: t('actions.delete'),
        destructive: true,
        separated: true,
        opens: true,
        run: on.delete,
      },
    )
    return actions
  })
}
