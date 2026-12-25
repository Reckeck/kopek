<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { ContextMenu, type UiAction } from '@/shared/ui/context-menu'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { optionalBar } from '../../lib/optional-bar'
import type { OptionalRow } from '../../lib/month-blocks'

/**
 * A row of «Необязательные»: the category, its sum, the baseline (its limit, else the usual to this day) and the
 * signed difference, red over and green under, so colour is never the only cue. The row is one tap target; the right
 * click and «⋯» give «Лимит».
 */
const props = defineProps<{ row: OptionalRow; name: string; scale: number; currency: string; selected: boolean }>()
const emit = defineEmits<{ pick: []; limit: [] }>()
const { t } = useI18n()

const TONE = { over: 'text-destructive', under: 'text-success', even: 'text-muted-foreground' } as const
const tone = computed(() => (props.row.state ? TONE[props.row.state] : ''))
const baselineKey = computed(() => (props.row.hasLimit ? 'monthBudget.optional.limit' : 'monthBudget.optional.usual'))
const bar = computed(() => optionalBar(props.row, props.scale))
const actions = (): UiAction[] => [{ id: 'limit', label: t('monthBudget.optional.setLimit'), run: () => emit('limit') }]
</script>

<template>
  <ContextMenu :actions="actions">
    <li
      class="relative grid min-h-12 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 py-2 pr-1 pl-3"
      :class="props.selected && 'bg-accent'"
      :data-flow-row="props.row.key"
      :data-optional-state="props.row.state ?? undefined"
    >
      <Button
        variant="row"
        class="absolute inset-0 h-auto w-full rounded-none"
        :aria-label="props.name"
        :aria-pressed="props.selected"
        data-flow-pick
        @click="emit('pick')"
      />
      <span class="pointer-events-none truncate text-sm font-medium" data-flow-name>{{ props.name }}</span>
      <span class="pointer-events-none grid justify-items-end text-right tabular-nums">
        <Money class="text-sm font-medium" :amount="props.row.actual" :currency="props.currency" :decimals="0" data-flow-amount />
        <Money
          v-if="props.row.delta !== null"
          class="text-xs"
          :class="tone"
          :amount="props.row.delta"
          :currency="props.currency"
          :decimals="0"
          signed
          data-optional-delta
        />
      </span>
      <ActionMenu class="relative row-span-2" :actions="actions()" :label="t('monthBudget.optional.menu')" :sheet="{ title: props.name }" data-optional-menu />
      <div class="pointer-events-none col-span-2 grid gap-1">
        <ProgressBar size="sm" :value="bar.fill" :marker="bar.marker ?? undefined" overflow />
        <i18n-t v-if="props.row.baseline !== null" :keypath="baselineKey" tag="span" class="text-xs text-muted-foreground" data-optional-baseline>
          <template #amount><Money :amount="props.row.baseline" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
        <span v-else class="text-xs text-muted-foreground" data-optional-baseline>
          {{ t(props.row.firstTime ? 'monthBudget.optional.firstTime' : 'monthBudget.optional.noBaseline') }}
        </span>
      </div>
    </li>
  </ContextMenu>
</template>
