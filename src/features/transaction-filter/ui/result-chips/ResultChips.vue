<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Search, SlidersVertical, X } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'

import { interactiveVariants } from '@/shared/ui/interactive'
import { useFilterChips } from '../../lib/filter-chips'

/**
 * The row of a result (boards 437954, 409535): every condition as a dark chip with its «×», then the
 * dashed «+ Фильтр» that opens the dialog for more. The search is a chip only on a desktop: the page has
 * no search field there (it is typed in Ctrl K), on a phone the field above already shows it. A phone's
 * result without a search (`counted`, board 409005) ends in a plain «Фильтр · 2» instead.
 */
const props = defineProps<{ counted?: boolean }>()
const filter = defineModel<TxFilter>({ required: true })
const emit = defineEmits<{ more: [] }>()

const { t } = useI18n()
const chipsOf = useFilterChips()
const phone = useIsPhone()
const chips = computed(() => {
  const text = filter.value.text?.trim() ?? ''
  const search = text && !phone.value ? [{ key: 'text', label: `«${text}»`, icon: Search, clear: { text: '' } }] : []
  return [...search, ...chipsOf(filter.value)]
})
const CHIP = 'touch-min h-8 gap-1.5 rounded-full ps-3 pe-1 text-sm font-medium [&_svg]:size-4'
</script>

<template>
  <ul class="flex min-w-0 flex-wrap items-center gap-2" data-filter-result-chips>
    <li v-for="chip in chips" :key="chip.key">
      <span :class="CHIP" class="inline-flex items-center bg-primary text-primary-foreground" data-filter-chip>
        <component :is="chip.icon" v-if="chip.icon" aria-hidden="true" />
        <span class="max-w-48 truncate">{{ chip.label }}</span>
        <Button
          size="icon-sm"
          variant="row"
        class="rounded-full text-primary-foreground"
          :aria-label="t('filter.chipRemove', { name: chip.label })"
          @click="filter = { ...filter, ...chip.clear }"
        >
          <X />
        </Button>
      </span>
    </li>
    <li v-if="props.counted">
      <Button
        variant="bare"
        size="sm"
        :class="[interactiveVariants({ kind: 'card' }), 'gap-1.5 text-sm rounded-full border border-border bg-card px-3 font-medium']"
        data-filter-more
        @click="emit('more')"
      >
        <SlidersVertical class="size-5 text-muted-foreground" />{{ t('filter.titleCount', { count: chips.length }) }}
      </Button>
    </li>
    <li v-else>
      <Button
        variant="outline"
        size="sm"
        class="gap-1.5 rounded-full border-dashed text-sm border-border-strong bg-transparent px-3 font-medium text-muted-foreground [&_svg]:size-4.5"
        data-filter-more
        @click="emit('more')"
      >
        <Plus />{{ t('filter.title') }}
      </Button>
    </li>
  </ul>
</template>
