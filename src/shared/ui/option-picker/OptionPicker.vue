<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronDown, ChevronRight } from 'lucide-vue-next'

import { useResetAfterClose } from '@/shared/lib/close-reset'
import { cn } from '@/shared/lib/utils'
import { PickerSearch } from '@/shared/ui/picker-search'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import type { OptionPickerProps, PickerOption } from './option-picker.types'

/**
 * One choice from a list, the mockup's picker (board 1097003) instead of a dropped list: an outline
 * field like `StoreNodeSelect`'s `field`, a bottom sheet on a phone and a popover under it on a
 * desktop (`AdaptivePanel`), each item a row with a tick on the picked one. A long list gets the
 * search field. `id`, `aria-*` and `class` go to the field. The `row` look is a line of a settings
 * card (the rule editor, board 485768): its name on the left, the value and `›` on the right. Items
 * with a `group` sit under its heading, items with an `icon` get a round badge. The `chip` look is a pill with the picked
 * label and the picker's own `icon` (the limit editor's «Каждый месяц», board 527781).
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<OptionPickerProps>(), { placeholder: undefined, searchable: undefined, variant: 'field', label: '' })
const model = defineModel<string>({ default: '' })
const attrs = useAttrs()
const { t } = useI18n()

/** From this many items on, the list gets a search field. */
const SEARCH_FROM = 8
const open = ref(false)
const search = ref('')
/** The closing list keeps what was typed while it slides away. */
useResetAfterClose(open, () => (search.value = ''))
const withSearch = computed(() => props.searchable ?? props.options.length >= SEARCH_FROM)
const current = computed(() => props.options.find((option) => option.value === model.value))
const shown = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? props.options.filter((option) => option.label.toLowerCase().includes(needle)) : props.options
})
/** The shown items cut where the group changes; one untitled section when nothing is grouped. */
const sections = computed(() =>
  shown.value.reduce<{ group: string; options: PickerOption[] }[]>((all, option) => {
    const group = option.group ?? ''
    const last = all.at(-1)
    if (last && last.group === group) last.options.push(option)
    else all.push({ group, options: [option] })
    return all
  }, []),
)
const row = computed(() => props.variant === 'row')

function pick(value: string) {
  model.value = value
  open.value = false
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.title" overlay="option-picker" width="w-(--reka-popover-trigger-width) min-w-64">
    <template #trigger>
      <Button
        v-if="row"
        type="button"
        variant="ghost"
        v-bind="attrs"
        data-slot="option-picker"
        :disabled="props.disabled"
        :aria-invalid="props.invalid || undefined"
        :class="cn('h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-sm font-normal hover:bg-transparent',
          'active:bg-transparent data-[state=open]:bg-transparent', attrs.class as string)"
      >
        <span class="shrink-0 text-muted-foreground">{{ props.label }}</span>
        <span class="ml-auto min-w-0 truncate text-right font-medium" :class="!current && 'text-muted-foreground'">
          {{ current?.label ?? props.placeholder ?? '' }}
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </Button>
      <Button
        v-else-if="props.variant === 'chip'"
        type="button"
        variant="chip"
        v-bind="attrs"
        data-slot="option-picker"
        :disabled="props.disabled"
        :class="cn('h-9 gap-1.5 bg-card px-3', attrs.class as string)"
      >
        <component :is="props.icon" v-if="props.icon" class="size-4.5 shrink-0" />
        {{ current?.label ?? props.placeholder ?? '' }}
      </Button>
      <Button
        v-else
        type="button"
        variant="outline"
        v-bind="attrs"
        data-slot="option-picker"
        :disabled="props.disabled"
        :aria-invalid="props.invalid || undefined"
        :class="cn('w-full justify-between gap-2 px-3 font-normal', !current && 'text-muted-foreground', props.invalid && 'border-destructive', attrs.class as string)"
      >
        <span class="min-w-0 flex-1 truncate text-left">{{ current?.label ?? props.placeholder ?? '' }}</span>
        <ChevronDown class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <template v-if="withSearch" #header>
      <PickerSearch v-model="search" :label="t('filter.search')" />
    </template>
    <section v-for="section in sections" :key="section.group" class="grid gap-0.5">
      <h3 v-if="section.group" class="px-2 pt-2 text-xs font-medium text-muted-foreground">{{ section.group }}</h3>
      <Button
        v-for="option in section.options"
        :key="option.value"
        type="button"
        variant="ghost"
        class="h-auto justify-start gap-3 px-2 py-2 text-left"
        :aria-pressed="option.value === model"
        :class="option.value === model && 'bg-accent'"
        @click="pick(option.value)"
      >
        <span v-if="option.icon" class="grid size-8 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-4">
          <component :is="option.icon" />
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-base font-medium">{{ option.label }}</span>
          <span v-if="option.hint" class="truncate text-xs font-normal text-muted-foreground">{{ option.hint }}</span>
        </span>
        <Check v-if="option.value === model" class="size-4 shrink-0" />
      </Button>
    </section>
  </AdaptivePanel>
</template>
