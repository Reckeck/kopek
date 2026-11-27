<script setup lang="ts" generic="Model extends string | string[] = string">
import { type Ref, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { useResetAfterClose } from '@/shared/lib/close-reset'
import { cn } from '@/shared/lib/utils'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'
import { PickerSearch } from '@/shared/ui/picker-search'

import { type CategoryCreateRequest, useCategoryCreate } from '../../model/use-category-create'
import { useCategoryMonth } from '../../model/use-category-month'
import type { CategoryChoice } from './category-select.types'
import CategoryPickList from './CategoryPickList.vue'
import { useCategorySelect } from './use-category-select'

/**
 * The category of an operation (boards 533927, 533529, 494570, 495225): chips with the category's icon for the first
 * few (the frequent ones come first in `options`), the chosen one dark, and a dashed «Ещё» that opens the sheet of
 * boards 532506 / 494191 — search, «Недавние», then the tree of categories with their subcategories. `multiple`
 * takes several subcategories (a `string[]` model, owner 27.11) and shows them as one chip «Продукты › Вода, Хлеб»;
 * `creatable` lets the search create what was typed (board 493818). Choosing stays inside this component (rule 14).
 */
const props = withDefaults(
  defineProps<{
    options: CategoryChoice[]
    invalid?: boolean
    chips?: number
    /** A line of a form instead of the chips: this name on the left, the category and `›` on the right (board 466664). */
    rowLabel?: string
    multiple?: boolean
    creatable?: boolean
  }>(),
  { chips: 5, rowLabel: '', multiple: false, creatable: false },
)
const model = defineModel<Model>({ required: true })
const { t } = useI18n()
const open = ref(false)
const search = ref('')
useResetAfterClose(open, () => (search.value = ''))

const { choices, selection, select, pick, text } = useCategorySelect({
  options: () => props.options,
  multiple: () => props.multiple,
  model: model as Ref<string | string[]>,
  open,
})
const month = useCategoryMonth(open)
const monthText = computed(() => t(`period.in.${month.month.slice(5, 7)}`))
const creator = useCategoryCreate()
const list = ref<InstanceType<typeof CategoryPickList> | null>(null)

const frequent = computed(() => choices.value.slice(0, props.chips))
/** Several categories read as one dark chip; the frequent ones that are not chosen follow it. */
const several = computed(() => selection.value.length > 1)
const shown = computed(() => {
  if (several.value) return frequent.value.filter((option) => !selection.value.includes(option.value)).slice(0, props.chips - 1)
  const picked = choices.value.find((option) => option.value === selection.value[0])
  return picked && !frequent.value.includes(picked) ? [...frequent.value.slice(0, props.chips - 1), picked] : frequent.value
})
const firstIcon = computed(() => choices.value.find((option) => option.value === selection.value[0])?.icon)
const pickedLabel = computed(() => text.value || t('quickAdd.pickCategory'))
/** The sheet's «Недавние»: the three used most lately (board 532506). */
const recent = computed(() => frequent.value.slice(0, 3))
/** The chips with whether each is the chosen one. */
const chipRows = computed(() =>
  (props.rowLabel ? [] : shown.value).map((option) => ({ ...option, picked: !several.value && selection.value[0] === option.value })),
)

/** A picked chip is ink; the others are the sheet's own colour with a rule (board 533529). */
const chipClass = (picked: boolean) => `h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4 ${picked ? '' : 'bg-card text-foreground'}`

/** The dashed «Ещё» chip, or a line of a form (`rowLabel`) with the category on the right. */
const triggerClass = computed(() =>
  props.rowLabel
    ? cn('h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-left font-normal hover:bg-transparent',
        'active:bg-transparent data-[state=open]:bg-transparent', props.invalid && 'text-destructive')
    : cn(chipClass(false), 'border-dashed text-muted-foreground'),
)

/** Creates what the search or a «Новая подкатегория» field names, then picks it like a row. */
function create(request: CategoryCreateRequest) {
  if (creator.isPending.value) return
  creator.mutate(request, {
    onSuccess: ({ category }) => {
      search.value = ''
      pick({ value: category.key, label: category.name ?? category.key, parent: category.parent ?? undefined })
    },
  })
}
</script>

<template>
  <div class="flex flex-wrap gap-2" data-category-chips>
    <Button
      v-if="several && !props.rowLabel"
      type="button"
      :class="chipClass(true)"
      variant="default"
      aria-pressed="true"
      data-category-picked
      @click="open = true"
    >
      <component :is="firstIcon" v-if="firstIcon" aria-hidden="true" />
      {{ text }}
    </Button>
    <Button
      v-for="option in chipRows"
      :key="option.value"
      type="button"
      :class="chipClass(option.picked)"
      :variant="option.picked ? 'default' : 'outline'"
      :aria-pressed="option.picked"
      @click="select([option.value])"
    >
      <component :is="option.icon" aria-hidden="true" />
      {{ option.label }}
    </Button>
    <AdaptivePanel
      v-model:open="open"
      overlay="category-select"
      :title="t('quickAdd.category')"
      width="w-(--reka-popover-trigger-width) min-w-[min(20rem,calc(100vw-2rem))]"
    >
      <template #trigger>
        <Button
          id="quick-category"
          type="button"
          :variant="props.rowLabel ? 'ghost' : 'outline'"
          :class="triggerClass"
          :aria-invalid="props.invalid || undefined"
          :aria-label="props.rowLabel ? undefined : t('quickAdd.allCategories')"
        >
          <span v-if="props.rowLabel" class="shrink-0 text-body text-muted-foreground">{{ props.rowLabel }}</span>
          <span :class="props.rowLabel && 'ml-auto min-w-0 truncate text-right text-body font-medium text-foreground'">
            {{ props.rowLabel ? pickedLabel : t('quickAdd.moreChip') }}
          </span>
          <ChevronRight v-if="props.rowLabel" class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </template>
      <template #header>
        <PickerSearch
          v-model="search"
          :label="props.creatable ? t('subcatPicker.search') : t('quickAdd.searchCategory')"
          @keydown.enter.prevent="list?.submit()"
        />
      </template>
      <CategoryPickList
        ref="list"
        :choices="choices"
        :recent="recent"
        :search="search"
        :selection="selection"
        :totals="month.totals.value"
        :currency="month.currency.value"
        :month="monthText"
        :creatable="props.creatable"
        :pending="creator.isPending.value"
        @pick="pick"
        @create="create"
      />
      <template v-if="props.multiple" #footer>
        <Button type="button" class="w-full md:w-auto" data-category-done @click="open = false">{{ t('subcatPicker.done') }}</Button>
      </template>
    </AdaptivePanel>
  </div>
</template>
