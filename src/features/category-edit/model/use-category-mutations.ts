import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { categoryLabel } from '@/shared/lib/categories'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import type { CategoryDraft } from '../lib/category-draft'

/** What a saved category may have changed: every list that names or counts categories. */
const KEYS = [['categories'], ['categorization-rules'], ...LEDGER_KEYS, ...PLANNING_KEYS]

/** Put a category back as it was: its name, kind and flags (the undo of an edit and of a re-created one). */
function restore(category: Category) {
  return call<Category>('update_category', {
    input: {
      key: category.key,
      name: category.name,
      group: category.group,
      essential: category.essential,
      passive: category.passive,
    },
  })
}

/** What a delete asks: a parent says what happens to its subcategories; `reassignTo` takes the uses of a used one. */
export interface CategoryDeleteRequest {
  category: Category
  children?: ChildrenOnDelete
  reassignTo?: string
  /** The target's name, for the toast. */
  targetName?: string
}

/**
 * The actions on one category of «Категории и правила»: add, change, archive and delete — each tells its outcome and
 * offers «Отменить»: an added one is deleted again, a change goes back, a deleted one comes back through
 * `restore_category` with every operation, rule and limit it had moved (the delete returns that record).
 */
export function useCategoryMutations() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  const named = (category: Category) => ({ text: '', description: categoryLabel(category, t) })

  const create = useMutation({
    mutationFn: async (draft: CategoryDraft) => {
      const made = await call<Category>('create_category', {
        input: { key: null, name: draft.name, group: draft.group },
      })
      if (draft.essential === null && draft.passive === null) return made
      return call<Category>('update_category', { input: { ...draft, key: made.key, name: made.name } })
    },
    onSuccess: refresh,
    meta: {
      success: (data) => ({ ...named(data as Category), text: t('categoriesScreen.toast.created') }),
      error: 'categoriesScreen.toast.saveFailed',
      undo: (data) => call('delete_category', { key: (data as Category).key }),
    },
  })

  const update = useMutation({
    mutationFn: async ({ draft, before }: { draft: CategoryDraft & { key: string }; before: Category }) => {
      await call<Category>('update_category', { input: { ...draft, base: before } })
      return before
    },
    onSuccess: refresh,
    meta: {
      success: (data) => ({ ...named(data as Category), text: t('categoriesScreen.toast.saved') }),
      error: 'categoriesScreen.toast.saveFailed',
      undo: (data) => restore(data as Category),
    },
  })

  const archive = useMutation({
    mutationFn: async ({ category, archived }: { category: Category; archived: boolean }) => {
      await call('archive_category', { key: category.key, archived })
      return category
    },
    onSuccess: refresh,
    meta: {
      success: (data, variables) => ({
        ...named(data as Category),
        text: t(
          (variables as { archived: boolean }).archived
            ? 'categoriesScreen.toast.archived'
            : 'categoriesScreen.toast.restored',
        ),
      }),
      error: 'categoriesScreen.toast.saveFailed',
      undo: (data, variables) =>
        call('archive_category', {
          key: (data as Category).key,
          archived: !(variables as { archived: boolean }).archived,
        }),
    },
  })

  const remove = useMutation({
    mutationFn: async (request: CategoryDeleteRequest) => {
      const removal = await call<CategoryRemoval>('delete_category', {
        key: request.category.key,
        children: request.children ?? null,
        reassignTo: request.reassignTo ?? null,
      })
      return { category: request.category, removal }
    },
    onSuccess: refresh,
    meta: {
      success: (data, variables) => {
        const { category } = data as { category: Category }
        const { targetName } = variables as CategoryDeleteRequest
        return {
          text: t('categoriesScreen.toast.deleted'),
          description: targetName
            ? t('categoriesScreen.toast.deletedMoved', { name: categoryLabel(category, t), target: targetName })
            : categoryLabel(category, t),
        }
      },
      error: 'categoriesScreen.toast.deleteFailed',
      undo: (data) => call('restore_category', { removal: (data as { removal: CategoryRemoval }).removal }),
    },
  })

  return { create, update, archive, remove }
}
