<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, CalendarDays, Check, Clock, RefreshCw, X } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { isOpen, isOutgoing } from '../lib/upcoming-feed'

/**
 * One expected item of «Скоро» (boards «Planned and in transit»): what and where, the window, the signed sum and
 * its state; an open one answers «Пришло / Сдвинуть / Отменить».
 */
const props = defineProps<{ item: ExpectedView; names: ReadonlyMap<string, string> }>()
const emit = defineEmits<{ arrived: []; shift: []; cancel: [] }>()
const { t } = useI18n()

const ICONS = { transfer: ArrowLeftRight, income: CalendarDays, refund: RefreshCw, deposit_close: Clock } as const
const to = computed(() => props.names.get(props.item.to_store_id) ?? '…')
const from = computed(() => {
  const source = props.item.from
  if (!source) return null
  return 'store' in source ? (props.names.get(source.store) ?? '…') : t('planned.person')
})
const title = computed(() => props.item.note || t(`planned.kind.${props.item.kind}`, { to: to.value }))
const when = computed(() => {
  const { earliest, latest } = props.item
  return earliest === latest ? formatDayMonthShort(latest) : `${formatDayMonthShort(earliest)} – ${formatDayMonthShort(latest)}`
})
const subtitle = computed(() => [from.value ? `${from.value} → ${to.value}` : `→ ${to.value}`, when.value].join(' · '))
const status = computed(() => (props.item.overdue ? 'overdue' : props.item.state))
const TONE = { overdue: 'destructive', in_transit: 'warning', planned: 'secondary', arrived: 'success', cancelled: 'outline' } as const
const sign = computed(() => (isOutgoing(props.item) ? -1 : 1))
</script>

<template>
  <li class="grid gap-2 py-3" :data-planned-row="props.item.id" :data-planned-state="status">
    <div class="flex items-center gap-3">
      <IconBadge :icon="props.item.state === 'arrived' ? Check : ICONS[props.item.kind]" size="md" />
      <span class="grid min-w-0 flex-1 gap-0.5">
        <span class="truncate font-medium">{{ title }}</span>
        <span class="truncate text-sm text-muted-foreground">{{ subtitle }}</span>
      </span>
      <span class="grid shrink-0 justify-items-end gap-1">
        <Money :amount="sign * Number(props.item.amount)" :currency="props.item.asset.symbol" :flow="sign > 0 ? 'income' : undefined" signed />
        <Badge :variant="TONE[status]">{{ t(`planned.state.${status}`) }}</Badge>
      </span>
    </div>
    <div v-if="isOpen(props.item)" class="flex flex-wrap gap-1.5 md:gap-2 md:pl-13" data-button-row>
      <Button size="sm" data-planned-arrived @click="emit('arrived')"><Check class="size-4" />{{ t('planned.arrived') }}</Button>
      <Button size="sm" variant="outline" data-planned-shift @click="emit('shift')">{{ t('planned.shift') }}</Button>
      <Button size="sm" variant="ghost" class="text-muted-foreground" data-planned-cancel @click="emit('cancel')">
        <X class="size-4" /><span class="max-md:sr-only">{{ t('planned.cancel') }}</span>
      </Button>
    </div>
  </li>
</template>
