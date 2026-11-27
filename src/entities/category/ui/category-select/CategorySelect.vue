<script setup lang="ts" generic="Model extends string | string[] = string">
import { type Ref, computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { useMediaQuery, useResizeObserver } from '@vueuse/core'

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
 * The category of an operation (boards 533927, 533529, 494570, 495225): ONE row of chips with the category's icon — as
 * many of the first ones (the frequent ones come first in `options`) as fit, the chosen one dark and always shown — and a
 * dashed «Ещё» that opens the full picker (Q43): a popover under the whole field on a desktop (never over what is above
 * it), a bottom sheet on a phone or a short window; the sheet of boards 532506 / 494191 — search, «Недавние», then the tree of categories with their subcategories. `multiple`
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
  { chips: 12, rowLabel: '', multiple: false, creatable: false },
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
const root = ref<HTMLElement | null>(null)
const strip = ref<HTMLElement | null>(null)
const listBox = ref<HTMLElement | null>(null)
/** A short window has no room under the field for a popover: the sheet takes over. */
const short = useMediaQuery('(max-height: 700px)')

const frequent = computed(() => choices.value.slice(0, props.chips))
/** Several categories read as one dark chip; the frequent ones that are not chosen follow it. */
const several = computed(() => selection.value.length > 1)
const shown = computed(() => {
  if (several.value) return frequent.value.filter((option) => !selection.value.includes(option.value)).slice(0, props.chips - 1)
  const picked = choices.value.find((option) => option.value === selection.value[0])
  return picked && !frequent.value.includes(picked) ? [picked, ...frequent.value.slice(0, props.chips - 1)] : frequent.value
})
const firstIcon = computed(() => choices.value.find((option) => option.value === selection.value[0])?.icon)
const pickedLabel = computed(() => text.value || t('quickAdd.pickCategory'))
/** The sheet's «Недавние»: the three used most lately (board 532506). */
const recent = computed(() => frequent.value.slice(0, 3))
/** The chips with whether each is the chosen one. */
const chipRows = computed(() =>
  (props.rowLabel ? [] : shown.value).map((option) => ({ ...option, picked: !several.value && selection.value[0] === option.value })),
)

/** How many chips of the strip fit on its one row; the rest are hidden (and out of the tab order), never wrapped. */
const fitting = ref(Number.POSITIVE_INFINITY)
function measure() {
  const element = strip.value
  if (!element) return
  const edge = element.getBoundingClientRect().right + 0.5
  const children = Array.from(element.children)
  const cut = children.findIndex((child) => child.getBoundingClientRect().right > edge)
  fitting.value = cut < 0 ? children.length : Math.max(1, cut)
}
useResizeObserver(strip, measure)
watch([chipRows, several, text], () => void nextTick(measure))
const hiddenChip = (index: number) => index >= fitting.value

/** Arrows walk the search and the rows of the picker; Enter on the search is handled by the list. */
function navigate(event: KeyboardEvent) {
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End']
  if (!keys.includes(event.key) || !listBox.value) return
  const rows = Array.from(listBox.value.querySelectorAll<HTMLElement>('button[data-category-row]'))
  const search = document.querySelector<HTMLElement>('[data-overlay="category-select"] [data-picker-search] input')
  const at = rows.indexOf(document.activeElement as HTMLElement)
  let next: HTMLElement | undefined
  if (event.key === 'ArrowDown') next = rows[at + 1] ?? (at < 0 ? rows[0] : undefined)
  else if (event.key === 'ArrowUp') next = at > 0 ? rows[at - 1] : (search ?? undefined)
  else if (event.key === 'Home' && at >= 0) next = rows[0]
  else if (event.key === 'End' && at >= 0) next = rows[rows.length - 1]
  if (!next) return
  event.preventDefault()
  next.focus()
  next.scrollIntoView({ block: 'nearest' })
}

/** A picked chip is ink; the others are the sheet's own colour with a rule (board 533529). */
const chipClass = (picked: boolean) => `h-9 max-w-full shrink-0 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4 ${picked ? '' : 'bg-card text-foreground'}`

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
  <div ref="root" class="flex min-w-0 gap-2" data-category-chips>
    <div v-if="!props.rowLabel" ref="strip" class="flex min-w-0 flex-1 gap-2 overflow-hidden [contain:inline-size]" data-category-strip>
      <Button
        v-if="several"
        type="button"
        :class="[chipClass(true), hiddenChip(0) && 'invisible']"
        variant="default"
        aria-pressed="true"
        data-category-picked
        @click="open = true"
      >
        <component :is="firstIcon" v-if="firstIcon" aria-hidden="true" />
        <span class="truncate">{{ text }}</span>
      </Button>
      <Button
        v-for="(option, index) in chipRows"
        :key="option.value"
        type="button"
        :class="[chipClass(option.picked), hiddenChip(index + (several ? 1 : 0)) && 'invisible']"
        :variant="option.picked ? 'default' : 'outline'"
        :aria-pressed="option.picked"
        @click="select([option.value])"
      >
        <component :is="option.icon" aria-hidden="true" />
        <span class="truncate">{{ option.label }}</span>
      </Button>
    </div>
    <AdaptivePanel
      v-model:open="open"
      overlay="category-select"
      :title="t('quickAdd.category')"
      :anchor="props.rowLabel ? null : root"
      :sheet="short"
      side="bottom"
      width="w-(--reka-popover-trigger-width) min-w-[min(22rem,calc(100vw-2rem))]"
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
          @keydown="navigate"
        />
      </template>
      <fieldset ref="listBox" class="m-0 min-w-0 border-0 p-0" @keydown="navigate">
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
      </fieldset>
      <template v-if="props.multiple" #footer>
        <Button type="button" class="w-full md:w-auto" data-category-done @click="open = false">{{ t('subcatPicker.done') }}</Button>
      </template>
    </AdaptivePanel>
  </div>
</template>
