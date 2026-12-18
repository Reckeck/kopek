<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { useTaxBoard, useTaxSettings } from '@/features/tax-settings-edit'
import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { useModule } from '@/shared/lib/modules'
import { interactiveVariants } from '@/shared/ui/interactive'

import { taxDueRows } from '../../lib/month-blocks'

/**
 * M4a: for an entrepreneur (the business module and tax settings on), the tax deadlines of the shown month (`YYYY-MM`)
 * not paid in full, each a row to «Налоги». An estimate, so it stands apart and is not counted into the total.
 */
const props = defineProps<{ month: string }>()
const { t } = useI18n()
const settings = useTaxSettings()
const business = useModule('business')
const on = computed(() => {
  if (!business.on.value) return false
  const value = settings.data.value?.settings
  return Boolean(value?.enabled && value.regime !== 'none')
})
const board = useTaxBoard(on, () => Number(props.month.slice(0, 4)))
const rows = computed(() => (on.value ? taxDueRows(board.data.value?.deadlines ?? [], props.month) : []))
const ROW = `flex min-h-12 items-center gap-3 px-3 py-2 ${interactiveVariants({ kind: 'row' })}`
</script>

<template>
  <ul v-if="rows.length" class="divide-y divide-border overflow-clip rounded-md border border-dashed border-border" data-mandatory-tax>
    <li v-for="row in rows" :key="`${row.kind}-${row.date}`">
      <RouterLink :to="{ name: 'money-taxes' }" :class="ROW" :data-mandatory-tax-row="row.kind">
        <span class="w-12 shrink-0 text-xs text-muted-foreground">{{ formatDayMonthShort(`${row.date}T12:00:00`) }}</span>
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="truncate text-sm">{{ t('monthBudget.mandatory.tax', { name: t(`taxBoard.kind.${row.kind}`) }) }}</span>
          <span class="text-xs text-muted-foreground">{{ t('monthBudget.mandatory.taxHint') }}</span>
        </span>
        <Money class="shrink-0 text-sm tabular-nums" :amount="row.due" currency="rub" :decimals="0" />
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </RouterLink>
    </li>
  </ul>
</template>
