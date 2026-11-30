import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { categoryLabel } from '@/shared/lib/categories'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import type { CategoryDraft } from '../lib/category-draft'
import { type CategoryLookDraft, lookInput, lookOf } from '../lib/category-look-draft'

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
      ...(category.period_rule ? { period_rule: category.period_rule } : { clear_period_rule: true }),
    },
  })
}

/** Set (or clear) a category's icon and colour. */
function dress(key: string, look: CategoryLookDraft) {
  return call<Category>('set_category_look', { input: lookInput(key, look) })
}

/** Put a category under `parent`, or at the top level with `null`. */
function place(key: string, parent: string | null) {
  return call<Category>('move_category', { input: { key, parent: parent ?? undefined } })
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
    mutationFn: async (draft: CategoryDraft & { parent?: string | null; look?: CategoryLookDraft }) => {
      const made = await call<Category>('create_category', {
        input: {
          key: null,
          name: draft.name,
          group: draft.group,
          parent: draft.parent ?? undefined,
          period_rule: draft.period_rule,
        },
      })
      const flagged =
        draft.essential === null && draft.passive === null
          ? made
          : await call<Category>('update_category', { input: { ...draft, key: made.key, name: made.name } })
      return draft.look ? dress(made.key, draft.look) : flagged
    },
    onSuccess: refresh,
    meta: {
      success: (data) => ({ ...named(data as Category), text: t('categoriesScreen.toast.created') }),
      error: 'categoriesScreen.toast.saveFailed',
      undo: (data) => call('delete_category', { key: (data as Category).key }),
    },
  })

  const update = useMutation({
    /** `parent` (when given) moves it too: out of the old parent first, so a new kind never clashes with it. */
    mutationFn: async ({
      draft,
      before,
      parent,
      look,
    }: {
      draft: CategoryDraft & { key: string }
      before: Category
      parent?: string | null
      look?: CategoryLookDraft
    }) => {
      const moves = parent !== undefined && parent !== (before.parent ?? null)
      if (moves && before.parent) await place(before.key, null)
      await call<Category>('update_category', { input: { ...draft, base: before } })
      if (moves && parent) await place(before.key, parent)
      if (look) await dress(before.key, look)
      return before
    },
    onSuccess: refresh,
    meta: {
      success: (data) => ({ ...named(data as Category), text: t('categoriesScreen.toast.saved') }),
      error: 'categoriesScreen.toast.saveFailed',
      undo: async (data) => {
        const before = data as Category
        await place(before.key, null)
        await restore(before)
        await dress(before.key, lookOf(before))
        if (before.parent) await place(before.key, before.parent)
      },
    },
  })

  /**
   * «Переместить в…» (boards 523170 / 999789) and a row dropped on another one: under `parent`, or to the top level.
   * A subcategory takes its parent's kind, so a parent of another spending kind changes the category's kind first.
   */
  const move = useMutation({
    mutationFn: async ({ category, parent }: { category: Category; parent: Category | null }) => {
      if (parent && parent.group !== category.group) {
        if (category.parent) await place(category.key, null)
        await call<Category>('update_category', {
          input: { key: category.key, name: category.name, group: parent.group, essential: null, passive: null },
        })
      }
      await place(category.key, parent?.key ?? null)
      return category
    },
    onSuccess: refresh,
    meta: {
      success: (data, variables) => {
        const { parent } = variables as { parent: Category | null }
        return {
          text: parent
            ? t('subcatScreen.toast.moved', { target: categoryLabel(parent, t) })
            : t('subcatScreen.toast.lifted'),
          description: categoryLabel(data as Category, t),
        }
      },
      error: 'subcatScreen.toast.moveFailed',
      undo: async (data, variables) => {
        const before = data as Category
        const { parent } = variables as { parent: Category | null }
        if (parent && parent.group !== before.group) {
          await place(before.key, null)
          await restore(before)
        }
        await place(before.key, before.parent ?? null)
      },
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

  return { create, update, move, archive, remove }
}
