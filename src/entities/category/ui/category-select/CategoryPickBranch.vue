<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import type { PickBranch } from '../../lib/category-pick'
import type { IconChoice } from './category-select.types'
import CategoryNewChild from './CategoryNewChild.vue'
import CategoryPickRow from './CategoryPickRow.vue'

/**
 * A top-level category of the picker with its subcategories indented under it (boards 494191, 977646): the parent's
 * row carries this month's sum; with `creatable`, its `›` opens «Новая подкатегория в «…»» under the subcategories.
 */
const props = defineProps<{
  branch: PickBranch<IconChoice>
  selection: readonly string[]
  /** This month's sum of the parent, `month` saying which («в ноябре»). */
  sum?: string
  currency?: string
  month?: string
  creatable?: boolean
  adding?: boolean
  pending?: boolean
}>()
const emit = defineEmits<{ pick: [option: IconChoice]; toggleAdd: []; create: [name: string] }>()
const { t } = useI18n()
const parentName = computed(() => props.branch.option.name ?? props.branch.option.label)
// money: plain — a muted hint under a picker row («21 300 ₽ в ноябре»), inside a button that picks the category
const sumText = computed(() => (props.sum ? `${formatMoney(props.sum, { currency: props.currency })} ${props.month ?? ''}` : ''))
</script>

<template>
  <div class="grid" data-category-branch>
    <div class="flex items-center gap-1">
      <CategoryPickRow
        class="min-w-0 flex-1"
        :label="parentName"
        :icon="props.branch.option.icon"
        :subtitle="sumText"
        :picked="props.selection.includes(props.branch.option.value)"
        @pick="emit('pick', props.branch.option)"
      />
      <Button
        v-if="props.creatable"
        type="button"
        variant="ghost"
        size="icon"
        class="shrink-0 rounded-full text-muted-foreground"
        :aria-label="t('subcatPicker.newChild', { parent: parentName })"
        :aria-expanded="props.adding"
        @click="emit('toggleAdd')"
      >
        <ChevronRight class="transition-transform" :class="props.adding && 'rotate-90'" aria-hidden="true" />
      </Button>
    </div>
    <div v-if="props.branch.children.length > 0" class="grid pl-7">
      <CategoryPickRow
        v-for="child in props.branch.children"
        :key="child.value"
        :label="child.name ?? child.label"
        :icon="child.icon"
        :picked="props.selection.includes(child.value)"
        @pick="emit('pick', child)"
      />
    </div>
    <CategoryNewChild
      v-if="props.adding"
      :id="`category-new-child-${props.branch.option.value}`"
      :parent="parentName"
      :pending="props.pending"
      @create="(name) => emit('create', name)"
    />
  </div>
</template>
