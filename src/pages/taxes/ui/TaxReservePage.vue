<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { useBusinessStores, useTaxBoard, useTaxSettings, useUpdateTaxSettings } from '@/features/tax-settings-edit'
import { Money } from '@/entities/currency'
import { decimalAdd } from '@/shared/lib/decimal'
import { formatDayMonth } from '@/shared/lib/format'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { deadlineLines } from '../lib/tax-board'
import TaxReserveRows from './TaxReserveRows.vue'

/**
 * «Резерв на налоги» (board «Tax reserve», T132): what is set aside, how it built up, what it is for and what is short;
 * «Довнести» tops the year's reserve up by the shortfall, «Откладывать N %» raises the rule's percent. The automation
 * card «Пришёл доход ИП → отложить N %» is T135.
 */
const { t } = useI18n()
useScreenTitle(() => t('taxReserve.title'))
const settings = useTaxSettings()
const on = computed(() => {
  const value = settings.data.value?.settings
  return Boolean(value?.enabled && value.regime !== 'none')
})
const board = useTaxBoard(on)
const stores = useBusinessStores()
const update = useUpdateTaxSettings()
const reserve = computed(() => board.data.value?.reserve)
const where = computed(() => stores.value.map((store) => `«${store.name}»`).join(', '))
const accrued = computed(() => {
  const value = reserve.value
  if (!value || !board.data.value) return []
  const rule = settings.data.value?.settings.reserve
  return [
    {
      key: 'accrued',
      label: t('taxReserve.accrued', { year: board.data.value.year, percent: rule?.percent ?? '' }),
      amount: Number(value.accrued) - Number(value.topped_up),
    },
    ...(Number(value.topped_up) > 0 ? [{ key: 'topped', label: t('taxReserve.topped'), amount: value.topped_up }] : []),
    { key: 'paid', label: t('taxReserve.paid'), amount: `-${value.paid}` },
    { key: 'now', label: t('taxReserve.now'), amount: value.set_aside },
  ]
})
const purposes = computed(() => {
  const data = board.data.value
  if (!data) return []
  const lines = deadlineLines(data.deadlines, Number(data.reserve.set_aside), data.as_of).map((line) => ({
    key: `${line.deadline.kind}-${line.deadline.date}`,
    label: `${t(`taxBoard.kind.${line.deadline.kind}`)} · ${formatDayMonth(line.deadline.date)}`,
    amount: line.left,
  }))
  return [
    ...lines,
    { key: 'need', label: t('taxReserve.need'), amount: data.reserve.need },
    { key: 'short', label: t('taxBoard.shortRow'), amount: data.reserve.short, danger: Number(data.reserve.short) > 0 },
  ]
})
const shortText = computed(() => reserve.value?.short ?? '0')
const short = computed(() => Number(shortText.value))
const suggest = computed(() => reserve.value?.suggest_percent ?? null)

function topUp() {
  const view = settings.data.value
  const data = board.data.value
  if (!view || !data) return
  const rule = view.settings.reserve
  const year = String(data.year)
  update.mutate({ reserve: { ...rule, enabled: true, topped_up: { ...rule.topped_up, [year]: decimalAdd(rule.topped_up?.[year] ?? '0', shortText.value) ?? shortText.value } } })
}
function raise() {
  const view = settings.data.value
  if (!view || !suggest.value) return
  update.mutate({ reserve: { ...view.settings.reserve, enabled: true, percent: suggest.value } })
}
</script>

<template>
  <PageColumn data-tax-reserve>
    <SectionState :loading="board.isPending.value && on" :error="board.error.value" skeleton="report" @retry="board.refetch()">
      <template v-if="reserve">
        <Card flush class="grid gap-1 rounded-xl p-5" data-tax-reserve-hero data-tour="tax-reserve">
          <p class="text-sm text-muted-foreground">{{ t('taxBoard.setAside') }}</p>
          <p class="figure"><Money :amount="reserve.set_aside" currency="rub" :decimals="0" /></p>
          <p class="text-sm text-muted-foreground">{{ where ? t('taxReserve.where', { accounts: where }) : t('taxReserve.notSpendable') }}</p>
        </Card>
        <TaxReserveRows :title="t('taxReserve.how')" :rows="accrued" />
        <TaxReserveRows :title="t('taxReserve.for')" :rows="purposes" />
        <Alert v-if="short > 0" variant="warning" data-tax-reserve-short>
          <Info />
          <AlertDescription class="text-foreground">
            {{ suggest ? t('taxReserve.shortText', { percent: suggest }) : t('taxReserve.shortTextNoPercent') }}
          </AlertDescription>
        </Alert>
        <div v-if="short > 0" class="grid grid-cols-2 gap-2">
          <Button size="lg" :disabled="update.isPending.value" data-tax-reserve-top-up @click="topUp">
            {{ t('taxReserve.topUp') }} <Money :amount="short" currency="rub" :decimals="0" />
          </Button>
          <Button v-if="suggest" size="lg" variant="outline" :disabled="update.isPending.value" data-tax-reserve-raise @click="raise">
            {{ t('taxReserve.raise', { percent: suggest }) }}
          </Button>
        </div>
      </template>
    </SectionState>
    <p class="text-xs text-muted-foreground">{{ t('taxReserve.footnote') }}</p>
  </PageColumn>
</template>
