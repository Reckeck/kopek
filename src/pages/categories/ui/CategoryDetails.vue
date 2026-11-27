<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Archive, ArchiveRestore, ChevronRight, Pencil, Plus, Tag, Trash2 } from 'lucide-vue-next'

import { type CategoryNode, subtitleParts, subtitleText } from '@/entities/category'
import { canMove, useCategoryMutations } from '@/features/category-edit'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel, categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'

import { markOf, rulesOf } from '../lib/categories-tab'
import CategoryChildren from './CategoryChildren.vue'

/**
 * One category beside the table (a sheet on a phone; owner, 27.11; the actions of boards 522713 / 999306): its icon,
 * name and line, the kind and the mark, its rules (a rule opens its editor, «Добавить правило» a new one for it), the
 * ways out — «Месяц категории ›» in the Budget and «Операции ›» filtered by it — and «Изменить», «В архив», «Удалить».
 * «Внутри категории ›» moves it (board 523587), and a top-level one lists its «Подкатегории» with «Добавить подкатегорию».
 */
/** `bare`: no head of its own (the phone sheet's title names the category). */
const props = defineProps<{ node: CategoryNode; rules: CategorizationRule[]; bare?: boolean }>()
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
const operations = computed(() => ({ name: 'transactions', query: txFilterToQuery(emptyTxFilter({ category: category.value.key })) }))

const ROW = 'flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm'
const LINK = `${ROW} rounded-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`
</script>

<template>
  <div class="grid min-w-0 content-start gap-5" data-category-details>
    <div v-if="!props.bare" class="flex min-w-0 items-center gap-3 pr-12">
      <span class="grid size-12 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-6">
        <component :is="categoryIcon(category.key, category.parent)" aria-hidden="true" />
      </span>
      <span class="grid min-w-0">
        <span class="truncate text-xl font-semibold" data-category-details-name>{{ label }}</span>
        <span v-if="line" class="truncate text-xs text-muted-foreground">{{ line }}</span>
      </span>
    </div>
    <div class="grid">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('categoriesScreen.edit.kind') }}</span>
        <span class="truncate font-medium">{{ kind }}</span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('categoriesScreen.column.mark') }}</span>
        <span class="truncate font-medium">{{ mark ? t(`categoryTree.sub.${mark}`) : t('categoriesScreen.none') }}</span>
      </div>
      <Button v-if="movable" variant="ghost" :class="[LINK, 'h-auto px-0 font-normal hover:bg-transparent']" data-category-parent @click="emit('move')">
        <span class="text-muted-foreground">{{ t('subcatScreen.edit.parent') }}</span>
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
    <CategoryChildren
      v-if="!category.parent && category.group !== 'service'"
      :nodes="props.node.children"
      :archived="category.archived"
      @open="(key) => emit('open', key)"
      @add="emit('addChild')"
    />
    <section class="grid gap-1" data-category-rules>
      <h3 class="text-xs font-medium text-muted-foreground">{{ t('categoriesScreen.tab.rules') }}</h3>
      <p v-if="!own.length" class="py-1 text-sm text-muted-foreground">{{ t('categoriesScreen.details.noRules') }}</p>
      <Button
        v-for="rule in own"
        :key="rule.id"
        variant="ghost"
        size="block"
        class="-mx-2 min-h-10 gap-2 text-sm"
        :data-category-rule="rule.id"
        @click="emit('rule', rule)"
      >
        <Tag class="size-4 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate" :class="!rule.active && 'text-muted-foreground'">«{{ rule.pattern }}»</span>
        <span v-if="!rule.active" class="shrink-0 text-xs text-muted-foreground">{{ t('categoriesScreen.rule.off') }}</span>
      </Button>
      <Button variant="outline" class="mt-1 justify-self-start gap-1.5" data-category-rule-add @click="emit('rule', null)">
        <Plus class="size-4" />{{ t('categoriesScreen.details.addRule') }}
      </Button>
    </section>
    <div class="flex flex-wrap gap-2" data-category-details-actions>
      <Button variant="outline" class="gap-1.5" data-category-edit @click="emit('edit')"><Pencil class="size-4" />{{ t('actions.edit') }}</Button>
      <Button variant="outline" class="gap-1.5" data-category-archive @click="archive.mutate({ category, archived: !category.archived })">
        <component :is="category.archived ? ArchiveRestore : Archive" class="size-4" />
        {{ t(category.archived ? 'categoriesScreen.actions.restore' : 'categoriesScreen.actions.archive') }}
      </Button>
      <Button variant="ghost" class="gap-1.5 text-destructive hover:text-destructive" data-category-delete @click="emit('delete')">
        <Trash2 class="size-4" />{{ t('actions.delete') }}
      </Button>
    </div>
  </div>
</template>
