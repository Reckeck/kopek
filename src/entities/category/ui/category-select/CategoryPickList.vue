<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { pluralForm } from '@/shared/lib/plural-form'

import { pickTree } from '../../lib/category-pick'
import { parseCategoryQuery, searchCategories } from '../../lib/category-search'
import type { CategoryCreateRequest } from '../../model/use-category-create'
import type { IconChoice } from './category-select.types'
import CategoryPickBranch from './CategoryPickBranch.vue'
import CategoryPickRow from './CategoryPickRow.vue'

/**
 * The body of the category picker. Without a search: «Недавние», then «Все категории» as a tree — each top-level
 * category with this month's sum and its subcategories indented under it (boards 532506, 494191). With a search
 * (board 493818): «Похожие» rows (a subcategory says its path, a parent how many it has), and with `creatable` the
 * rows that create what was typed — «Продукты:Вода» a subcategory, a plain word a top-level category.
 */
const props = defineProps<{
  choices: IconChoice[]
  recent: IconChoice[]
  search: string
  selection: readonly string[]
  totals: Map<string, string>
  currency: string
  month: string
  creatable?: boolean
  pending?: boolean
}>()
const emit = defineEmits<{ pick: [option: IconChoice]; create: [request: CategoryCreateRequest] }>()
const { t, locale } = useI18n()
const phone = useIsPhone()
/** The parent whose «Новая подкатегория» field is open (board 494191). */
const adding = ref<string | null>(null)

const SECTION = 'px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground'
const tree = computed(() => pickTree(props.choices))
/** What the rows highlight: the name part of the typed text (after «Продукты:»). */
const markOf = computed(() => parseCategoryQuery(props.search).name)
const found = computed(() => (props.search.trim() ? searchCategories(props.choices, props.search) : null))
const childCount = (key: string) => props.choices.filter((option) => option.parent === key).length
/** The first group of the picker: where a new top-level category goes. */
const firstGroup = computed(() => (props.choices.find((option) => option.group)?.group ?? 'daily') as CategoryGroup)

function subtitleOf(option: IconChoice): string {
  if (option.parent) {
    const parent = props.choices.find((entry) => entry.value === option.parent)
    return [parent?.name ?? parent?.label, option.name ?? option.label].filter(Boolean).join(' · ')
  }
  const count = childCount(option.value)
  return count ? t(`subcatPicker.children.${pluralForm(count, locale.value)}`, { count }) : ''
}

/** The rows that create what was typed, in the order Enter takes them. */
const creates = computed(() => {
  const result = found.value
  if (!props.creatable || !result) return []
  const rows: { key: string; title: string; hint: string; request: CategoryCreateRequest }[] = []
  const draft = result.createChild
  if (draft) {
    const group = (draft.parent?.group ?? firstGroup.value) as CategoryGroup
    rows.push({
      key: 'child',
      title: t('subcatPicker.createIn', { name: draft.name, parent: draft.parentName }),
      hint: t('subcatPicker.createInHint'),
      request: { name: draft.name, group, parentKey: draft.parent?.value ?? null, parentName: draft.parent ? null : draft.parentName },
    })
  }
  if (result.createTop)
    rows.push({
      key: 'top',
      title: t('subcatPicker.createTop', { name: result.createTop }),
      hint: t('subcatPicker.createTopHint'),
      request: { name: result.createTop, group: firstGroup.value },
    })
  return rows
})
/** On a desktop the first create row says Enter takes it (board 495225). */
const hintOf = (index: number, hint: string) => (index === 0 && !phone.value ? `${hint} · ${t('subcatPicker.enter')}` : hint)

/** Enter in the search: the exact match, else the first create row, else the first similar row. */
function submit() {
  const result = found.value
  if (!result) return
  if (result.exact) emit('pick', result.exact)
  else if (creates.value[0]) emit('create', creates.value[0].request)
  else if (result.similar[0]) emit('pick', result.similar[0])
}

function createChild(parent: IconChoice, name: string) {
  emit('create', { name, group: (parent.group ?? firstGroup.value) as CategoryGroup, parentKey: parent.value })
}

defineExpose({ submit })
</script>

<template>
  <template v-if="found">
    <div class="flex flex-col" :class="!phone && 'flex-col-reverse'">
      <div v-if="found.similar.length > 0">
        <h3 :class="SECTION">{{ t('subcatPicker.similar') }}</h3>
        <CategoryPickRow
          v-for="option in found.similar"
          :key="option.value"
          :label="option.name ?? option.label"
          :subtitle="subtitleOf(option)"
          :icon="option.icon"
          :picked="props.selection.includes(option.value)"
          :mark="markOf"
          @pick="emit('pick', option)"
        />
      </div>
      <div v-if="creates.length > 0">
        <CategoryPickRow
          v-for="(row, index) in creates"
          :key="row.key"
          :label="row.title"
          :subtitle="hintOf(index, row.hint)"
          :icon="Plus"
          :picked="false"
          :data-category-create="row.key"
          @pick="emit('create', row.request)"
        />
      </div>
    </div>
    <p v-if="found.similar.length === 0 && creates.length === 0" class="py-6 text-center text-sm text-muted-foreground">
      {{ t('quickAdd.noCategory') }}
    </p>
    <p v-if="props.creatable" class="px-2 pt-2 text-xs text-muted-foreground">{{ t('subcatPicker.pathHint') }}</p>
  </template>
  <template v-else>
    <template v-if="props.recent.length > 0">
      <h3 :class="SECTION">{{ t('quickAdd.recent') }}</h3>
      <CategoryPickRow
        v-for="option in props.recent"
        :key="`recent-${option.value}`"
        :label="option.label"
        :icon="option.icon"
        :picked="props.selection.includes(option.value)"
        @pick="emit('pick', option)"
      />
    </template>
    <h3 :class="SECTION">{{ t('quickAdd.allCategories') }}</h3>
    <p v-if="tree.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('quickAdd.noCategory') }}</p>
    <CategoryPickBranch
      v-for="branch in tree"
      :key="branch.option.value"
      :branch="branch"
      :selection="props.selection"
      :sum="props.totals.get(branch.option.value)"
      :currency="props.currency"
      :month="props.month"
      :creatable="props.creatable && !branch.option.parent"
      :adding="adding === branch.option.value"
      :pending="props.pending"
      @pick="(option) => emit('pick', option)"
      @toggle-add="adding = adding === branch.option.value ? null : branch.option.value"
      @create="(name) => createChild(branch.option, name)"
    />
  </template>
</template>
