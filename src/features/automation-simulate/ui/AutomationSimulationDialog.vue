<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ArrowLeftRight, Info } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useStoreTree } from '@/shared/api/queries'
import { call } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { rejectText } from '@/shared/lib/planning'
import { keepPreviousFor } from '@/shared/lib/query'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Skeleton } from '@/shared/ui/skeleton'

import type { AutomationSimulationDialogProps } from '../automation-simulate.types'
import { simulationRows, simulationTotal } from '../lib/simulation-view'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Проверка за 90 дней» (phone 484850, desktop 1031530): what the rule would do over the next 90 days, played out on a
 * copy of the vault — how often and how much, each run with its day and sum, the balances it moves, «ничего не
 * записано», and «Включить правило» for a rule that is off.
 */
const DAYS = 90
const props = withDefaults(defineProps<AutomationSimulationDialogProps>(), { automationId: null, name: '', inactive: false })
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ enable: [] }>()
const { t } = useI18n()

const tree = useStoreTree()
const storeName = (id: string) => flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store.name ?? id

const simulation = useQuery({
  queryKey: computed(() => ['automation-simulation', props.automationId, DAYS]),
  placeholderData: keepPreviousFor(() => props.automationId),
  queryFn: () =>
    call<AutomationSimulation>('simulate_automations', {
      input: { automation_id: props.automationId, days: DAYS } satisfies SimulateAutomationsInput,
    }),
  enabled: open,
  staleTime: 0,
})
const rows = computed(() => simulationRows(simulation.data.value?.runs ?? []))
const total = computed(() => simulationTotal(rows.value))
const title = (row: (typeof rows.value)[number]) =>
  row.to ? `${storeName(row.from)} → ${storeName(row.to)}` : row.from ? storeName(row.from) : row.run.automation_name
const line = (row: (typeof rows.value)[number]) => {
  const outcome = row.run.outcome
  const reason =
    typeof outcome === 'object' && 'rejected' in outcome
      ? rejectText(outcome.rejected.reason, t, storeName)
      : outcome === 'skipped'
        ? t('automation.run.outcome.skipped')
        : ''
  const name = props.automationId ? '' : row.run.automation_name
  return [formatDayMonth(row.run.planned_at), name, reason].filter(Boolean).join(' · ')
}
/** «Включить правило» for a rule that is off, else «Закрыть». */
function finish() {
  if (props.inactive) emit('enable')
  open.value = false
}
</script>

<template>
  <Dialog overlay="automation-simulate" v-model:open="open" plain size="sheet" :title="t('simulation.checkTitle', { days: DAYS })">
    <div class="grid gap-3" data-simulation>
      <Skeleton v-if="simulation.isPending.value" class="h-40 w-full" />
      <template v-else-if="simulation.data.value">
        <p class="text-sm text-muted-foreground">
          <template v-if="!total.count">{{ t('simulation.nothing') }}</template>
          <template v-else>
            {{ t('simulation.lead', { n: total.count }) }}
            <Money :amount="total.amount" :currency="total.currency ?? undefined" :decimals="0" />:
          </template>
        </p>
        <Scroller v-if="rows.length" class="grid max-h-80 divide-y divide-border">
          <li v-for="row in rows" :key="row.key" class="flex min-h-14 items-center gap-3 py-2" data-simulation-run>
            <IconBadge :icon="ArrowLeftRight" size="md" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ title(row) }}</span>
              <span class="block truncate text-xs" :class="row.failed ? 'text-destructive' : 'text-muted-foreground'">{{ line(row) }}</span>
            </span>
            <Money v-if="row.amount" class="shrink-0 text-sm font-medium" :amount="row.amount" :currency="row.currency ?? undefined" :decimals="0" />
          </li>
        </Scroller>
        <p
          v-for="row in simulation.data.value.balances"
          :key="`${row.store_id}:${row.asset.symbol}`"
          class="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-3 text-sm text-muted-foreground"
        >
          {{ t('simulation.balanceLine', { store: storeName(row.store_id), days: DAYS }) }}
          <span class="font-medium text-foreground tabular-nums">
            <Money :amount="row.before" :currency="row.asset.symbol" :decimals="0" bare /> →
            <Money :amount="row.after" :currency="row.asset.symbol" :decimals="0" />
          </span>
        </p>
      </template>
      <Alert variant="success" class="text-foreground"><Info />{{ t('simulation.nothingWritten') }}</Alert>
      <Button :variant="props.inactive ? 'default' : 'outline'" class="h-11 w-full text-base" data-simulation-close @click="finish">
        {{ props.inactive ? t('simulation.enable') : t('actions.close') }}
      </Button>
    </div>
  </Dialog>
</template>
