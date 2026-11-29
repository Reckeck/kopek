import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { CATEGORY_PATH_SEPARATOR, categoryLabel } from '@/shared/lib/categories'

/** A category the picker creates: top-level, under an existing parent (`parentKey`) or under a new one (`parentName`). */
export interface CategoryCreateRequest {
  name: string
  group: CategoryGroup
  parentKey?: string | null
  /** A parent to create first, when `parentKey` is not given. */
  parentName?: string | null
}

/** What was created: the category to pick, and its parent when that was created too (the undo removes both). */
export interface CategoryCreated {
  category: Category
  parent: Category | null
}

const create = (name: string, group: CategoryGroup, parent: string | null) =>
  call<Category>('create_category', { input: { key: null, name, group, parent } })

const remove = (key: string) => call('delete_category', { key, children: null, reassignTo: null })

/**
 * «Создать «Вода» в «Продукты»» of the category picker (board 493818): creates the category — and the parent typed
 * before the colon when there is none — then says so with «Отменить», which deletes what was created.
 */
export function useCategoryCreate() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (request: CategoryCreateRequest): Promise<CategoryCreated> => {
      const madeParent =
        !request.parentKey && request.parentName ? await create(request.parentName, request.group, null) : null
      const parentKey = request.parentKey ?? madeParent?.key ?? null
      return { category: await create(request.name, request.group, parentKey), parent: madeParent }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
    meta: {
      success: (data, variables) => {
        const { category } = data as CategoryCreated
        const { parentKey, parentName } = variables as CategoryCreateRequest
        const parent =
          parentName ??
          (parentKey
            ? queryClient.getQueryData<Category[]>(['categories'])?.find((entry) => entry.key === parentKey)
            : null)
        const parentText = typeof parent === 'string' ? parent : parent ? categoryLabel(parent, t) : ''
        const name = categoryLabel(category, t)
        return {
          text: t('subcatPicker.created'),
          description: parentText ? `${parentText}${CATEGORY_PATH_SEPARATOR}${name}` : name,
        }
      },
      error: 'subcatPicker.createFailed',
      undo: async (data) => {
        const { category, parent } = data as CategoryCreated
        await remove(category.key)
        if (parent) await remove(parent.key)
      },
    },
  })
}
