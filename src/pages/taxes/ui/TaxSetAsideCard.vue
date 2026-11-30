<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { lastDeadline } from '../lib/tax-board'
import TaxCardHead from './TaxCardHead.vue'

/**
 * «Отложено на налоги» (board «Tax board»): what the business account keeps aside, what is needed by the last open
 * deadline, and what is short. With the reserve off it says how to turn it on.
 */
const props = defineProps<{ board: TaxBoardView }>()
const { t } = useI18n()
const reserve = computed(() => props.board.reserve)
const until = computed(() => {
  const date = lastDeadline(props.board.deadlines)
  return date ? `${formatDayMonth(date)} ${date.slice(0, 4)}` : ''
})
const settings = { name: 'settings', query: { section: 'taxes' } }
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-set-aside>
    <TaxCardHead
      :title="t('taxBoard.setAside')"
      :link="t(reserve.enabled ? 'taxBoard.open' : 'taxBoard.turnOn')"
      :to="reserve.enabled ? { name: 'money-tax-reserve' } : settings"
    />
    <p v-if="!reserve.enabled" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('taxBoard.reserveOff') }}</p>
    <div v-else class="divide-y divide-border px-4 pb-1">
      <div class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxBoard.onAccount') }}</span>
        <Money :amount="reserve.set_aside" currency="rub" :decimals="0" class="font-medium" />
      </div>
      <div class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxBoard.needUntil', { date: until }) }}</span>
        <Money :amount="reserve.need" currency="rub" :decimals="0" class="font-medium" />
      </div>
      <div class="flex items-center justify-between gap-3 py-3 text-sm" data-tax-short>
        <span class="text-muted-foreground">{{ t('taxBoard.shortRow') }}</span>
        <Money :amount="reserve.short" currency="rub" :decimals="0" class="font-medium" :class="Number(reserve.short) > 0 && 'text-destructive'" />
      </div>
    </div>
  </Card>
</template>
