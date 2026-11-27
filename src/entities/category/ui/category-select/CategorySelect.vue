<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { categoryIcon } from '@/shared/lib/category-icons'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import CategoryPickRow from './CategoryPickRow.vue'

/** A category as the picker lists it. */
export interface CategoryChoice {
  value: string
  label: string
}

/**
 * The category of an operation (boards 533927, 533529): chips with the category's icon for the
 * first few (the frequent ones come first in `options`), the chosen one dark, and a dashed «Ещё»
 * that opens the sheet of board 532506 — search, «Недавние» rows, then every category as a row with
 * its icon, the chosen one ticked. The chosen category always shows as a chip, even when it is deeper in the list.
 * Choosing stays inside this component (rule 14).
 */
const props = withDefaults(
  defineProps<{
    options: CategoryChoice[]
    invalid?: boolean
    chips?: number
    /** A line of a form instead of the chips: this name on the left, the category and `›` on the right (board 466664). */
    rowLabel?: string
  }>(),
  { chips: 5, rowLabel: '' },
)
const model = defineModel<string>({ default: '' })
const { t } = useI18n()
const open = ref(false)
const search = ref('')

/** Options with their icon looked up once, not per render of every row. */
const choices = computed(() => props.options.map((option) => ({ ...option, icon: categoryIcon(option.value) })))
const frequent = computed(() => choices.value.slice(0, props.chips))
const shown = computed(() => {
  const picked = choices.value.find((option) => option.value === model.value)
  return picked && !frequent.value.includes(picked) ? [...frequent.value.slice(0, props.chips - 1), picked] : frequent.value
})
const pickedLabel = computed(() => choices.value.find((option) => option.value === model.value)?.label ?? t('quickAdd.pickCategory'))
/** The sheet's «Недавние»: the three used most lately (board 532506). */
const recent = computed(() => frequent.value.slice(0, 3))
/** A section's name over its rows: 11 px, muted. */
const SECTION = 'px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground'
const found = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? choices.value.filter((option) => option.label.toLowerCase().includes(needle)) : choices.value
})

/** A picked chip is ink; the others are the sheet's own colour with a rule (board 533529). */
const chipClass = (picked: boolean) => `h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4 ${picked ? '' : 'bg-card text-foreground'}`

/** The dashed «Ещё» chip, or a line of a form (`rowLabel`) with the category on the right. */
const triggerClass = computed(() =>
  props.rowLabel
    ? cn('h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-left font-normal hover:bg-transparent',
        'active:bg-transparent data-[state=open]:bg-transparent', props.invalid && 'text-destructive')
    : cn(chipClass(false), 'border-dashed text-muted-foreground'),
)

function pick(value: string) {
  model.value = value
  open.value = false
}
</script>

<template>
  <div class="flex flex-wrap gap-2" data-category-chips>
    <Button
      v-for="option in props.rowLabel ? [] : shown"
      :key="option.value"
      type="button"
      :class="chipClass(option.value === model)"
      :variant="option.value === model ? 'default' : 'outline'"
      :aria-pressed="option.value === model"
      @click="model = option.value"
    >
      <component :is="option.icon" aria-hidden="true" />
      {{ option.label }}
    </Button>
    <PickerSheet
      v-model:open="open"
      v-model:search="search"
      overlay="category-select"
      :title="t('quickAdd.category')"
      :search-label="t('quickAdd.searchCategory')"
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
      <template v-if="!search.trim() && recent.length > 0">
        <h3 :class="SECTION">{{ t('quickAdd.recent') }}</h3>
        <CategoryPickRow
          v-for="option in recent"
          :key="`recent-${option.value}`"
          :label="option.label"
          :icon="option.icon"
          :picked="option.value === model"
          @pick="pick(option.value)"
        />
      </template>
      <h3 :class="SECTION">{{ t('quickAdd.allCategories') }}</h3>
      <p v-if="found.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('quickAdd.noCategory') }}</p>
      <CategoryPickRow
        v-for="option in found"
        :key="option.value"
        :label="option.label"
        :icon="option.icon"
        :picked="option.value === model"
        @pick="pick(option.value)"
      />
    </PickerSheet>
  </div>
</template>
