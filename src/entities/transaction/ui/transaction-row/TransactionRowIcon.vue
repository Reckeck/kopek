<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'

import { Checkbox } from '@/shared/ui/checkbox'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * The row's icon circle and the pick box that stands in its place: on a computer's hover before picking (`pickable`),
 * and for good while picking (`selected` not null) — the row never shifts when a pick starts (rule 17).
 */
const props = defineProps<{ icon: Component; positive: boolean; kindNoun: string; pickable: boolean; selected: boolean | null }>()
const emit = defineEmits<{ pick: [range: boolean] }>()
const { t } = useI18n()

/** The box over the icon, only for a mouse, only while the row is hovered or focused (rule 16). */
const HOVER_BOX = [
  'absolute inset-0 hidden items-center justify-center pointer-fine:flex pointer-fine:opacity-0',
  'pointer-fine:group-focus-within/row:opacity-100 pointer-fine:group-hover/row:opacity-100',
]
</script>

<template>
  <span class="relative shrink-0" :title="props.kindNoun" data-tx-kind>
    <IconBadge
      :icon="props.icon"
      size="row"
      :tone="props.positive ? 'positive' : 'neutral'"
      :class="[
        props.pickable && 'pointer-fine:group-focus-within/row:opacity-0 pointer-fine:group-hover/row:opacity-0',
        props.selected !== null && 'opacity-0',
      ]"
    />
    <span class="sr-only">{{ props.kindNoun }}</span>
    <span v-if="props.pickable" :class="HOVER_BOX">
      <Checkbox :model-value="false" :aria-label="t('bulk.pick')" data-tx-select @click.stop.prevent="(event: MouseEvent) => emit('pick', event.shiftKey)" />
    </span>
    <span v-if="props.selected !== null" class="absolute inset-0 flex items-center justify-center">
      <Checkbox :model-value="props.selected" :aria-label="t('bulk.pick')" data-tx-select @click.stop.prevent="(event: MouseEvent) => emit('pick', event.shiftKey)" />
    </span>
  </span>
</template>
