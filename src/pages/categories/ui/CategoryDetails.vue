<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Archive, ArchiveRestore, ChevronRight, Pencil, Trash2 } from 'lucide-vue-next'

import { type CategoryNode, subtitleParts, subtitleText } from '@/entities/category'
import { canMove, useCategoryMutations } from '@/features/category-edit'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel, categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { cn } from '@/shared/lib/utils'
import { IconBadge } from '@/shared/ui/icon-badge'
import { DetailPanelScroll } from '@/shared/ui/detail-panel'
import { TEXT_LINK } from '@/shared/ui/interactive'

import { markOf, rulesOf } from '../lib/category-rules'
import CategoryChildren from './CategoryChildren.vue'
import CategoryRules from './CategoryRules.vue'

/**
 * One category beside the table (a sheet on a phone; owner, 27.11; the actions of boards 522713 / 999306): its icon,
 * name and line, the kind and the mark, its rules (a rule opens its editor, «Добавить правило» a new one for it), the
 * ways out — «Месяц категории ›» in the Budget and «Операции ›» filtered by it — and «Изменить», «В архив», «Удалить».
 * «Внутри категории ›» moves it (board 523587), and a top-level one lists its «Подкатегории» with «Добавить подкатегорию».
 */
/** `bare`: no head of its own (the phone sheet's title names the category). */
const props = defineProps<{ node: CategoryNode; rules: CategorizationRule[]; ids: string[]; bare?: boolean }>()
const emit = defineEmits<{ edit: []; delete: []; rule: [rule: CategorizationRule | null]; addChild: []; move: []; open: [key: string] }>()
const { t, locale } = useI18n()
const { archive } = useCategoryMutations()
const categories = useCategories()

const category = computed(() => props.node.category)
const label = computed(() => categoryLabel(category.value, t))
const line = computed(() => subtitleText(subtitleParts(props.node), t, locale.value))
const kind = computed(() => t(`categoriesScreen.kind.${category.value.group}`))
const mark = computed(() => markOf(category.value))
const own = computed(() => rulesOf(props.rules, category.value.key))
const movable = computed(() => canMove(categories.data.value, category.value))
const parentName = computed(() =>
  category.value.parent ? categoryKeyLabel(category.value.parent, categories.data.value, t) : t('subcatScreen.edit.top'),
)
const operations = computed(() => ({ name: 'money-operations', query: txFilterToQuery(emptyTxFilter({ category: category.value.key })) }))

const ROW = 'flex min-h-11 min-w-0 items-center justify-between gap-3 border-b border-border py-2.5 text-sm'
const LINK = cn(TEXT_LINK, ROW, 'rounded-none')
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4" data-category-details>
    <div v-if="!props.bare" class="flex min-w-0 shrink-0 items-center gap-3 pr-12">
      <IconBadge :icon="categoryIcon(category.key, category.parent)" size="lg" />
      <span class="grid min-w-0">
        <span class="truncate text-xl font-semibold" data-category-details-name>{{ label }}</span>
        <span v-if="line" class="truncate text-xs text-muted-foreground">{{ line }}</span>
      </span>
    </div>
    <!-- One shrinkable column: a long value truncates instead of widening the panel (owner, 29.11). -->
    <div class="grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)]">
      <dl class="grid min-w-0 grid-cols-2 gap-x-4 border-b border-border py-2 text-sm" data-category-facts>
        <div class="grid min-w-0">
          <dt class="text-xs text-muted-foreground">{{ t('categoriesScreen.edit.kind') }}</dt>
          <dd class="truncate font-medium">{{ kind }}</dd>
        </div>
        <div class="grid min-w-0">
          <dt class="text-xs text-muted-foreground">{{ t('categoriesScreen.column.mark') }}</dt>
          <dd class="truncate font-medium">{{ mark ? t(`categoryTree.sub.${mark}`) : t('categoriesScreen.none') }}</dd>
        </div>
      </dl>
      <Button v-if="movable" variant="bare" :class="[LINK, 'h-auto w-full min-w-0 px-0 font-normal']" data-category-parent @click="emit('move')">
        <span class="shrink-0 text-muted-foreground">{{ t('subcatScreen.edit.parent') }}</span>
        <span class="flex min-w-0 items-center gap-2">
          <span class="truncate font-medium">{{ parentName }}</span><ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
        </span>
      </Button>
      <RouterLink v-if="category.group !== 'income'" :to="{ name: 'money-category', params: { key: category.key } }" :class="LINK" data-category-month>
        <span class="font-medium">{{ t('categoriesScreen.details.month') }}</span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
      <RouterLink :to="operations" :class="LINK" data-category-operations>
        <span class="font-medium">{{ t('categoriesScreen.details.operations') }}</span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
    </div>
    <DetailPanelScroll class="grid content-start gap-4 pointer-fine:-me-2">
      <CategoryChildren
        v-if="!category.parent && category.group !== 'service'"
        :nodes="props.node.children"
        :archived="category.archived"
        @open="(key) => emit('open', key)"
        @add="emit('addChild')"
      />
      <CategoryRules :rules="own" :ids="props.ids" @edit="(rule) => emit('rule', rule)" />
    </DetailPanelScroll>
    <ButtonRow stack class="shrink-0" data-category-details-actions>
      <Button variant="outline" class="gap-1.5" data-category-edit @click="emit('edit')"><Pencil class="size-4" />{{ t('actions.edit') }}</Button>
      <Button variant="outline" class="gap-1.5" data-category-archive @click="archive.mutate({ category, archived: !category.archived })">
        <component :is="category.archived ? ArchiveRestore : Archive" class="size-4" />
        {{ t(category.archived ? 'categoriesScreen.actions.restore' : 'categoriesScreen.actions.archive') }}
      </Button>
      <Button variant="destructive" class="gap-1.5" data-category-delete @click="emit('delete')">
        <Trash2 class="size-4" />{{ t('actions.delete') }}
      </Button>
    </ButtonRow>
  </div>
</template>
