<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Undo2 } from 'lucide-vue-next'
import { useQuery } from '@tanstack/vue-query'

import { Money } from '@/entities/currency'
import { useDistributionPart } from '@/features/distribution-part'
import { IncomeSplitSheet, useUndoDistribution } from '@/features/income-distribute'
import { PART_ICON, incomeParts, partPct, partPlace, useDistributionNames } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { txId, txMeta } from '@/shared/lib/transactions'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { partsSummary } from '../lib/tx-parts'
import { txWhen } from '../lib/tx-when'

/**
 * «Разложено» of a distributed income (board 454204): «3 из 3 · 29 000 ₽», a card per part with its sum
 * and state (переведено, в конверте), the remainder dashed as «Остаётся на карте · остаток», the bar of
 * where the income went with its legend. «Изменить раскладку» opens the distribution sheet on the stored parts
 * (`update_distribution`); «Отменить раскладку» asks, then removes every transfer and move (`undo_distribution`, B8).
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()
const names = useDistributionNames()

const body = computed(() => ('topup' in props.tx ? props.tx.topup : null))
const tree = useQuery({
  queryKey: computed(() => ['transactions', 'distribution', txId(props.tx)]),
  queryFn: () => call<IncomeTree>('get_income_distribution', { incomeId: txId(props.tx) }),
  placeholderData: (previous) => previous,
})
const words = computed(() => ({ today: t('ui.today'), yesterday: t('ui.yesterday') }))
const STATE: Record<string, string> = { store: 'moved', envelope: 'inEnvelope', goal: 'inGoal' }
const BAR: Record<string, string> = { store: 'bg-chart-accent', envelope: 'bg-chart-property', goal: 'bg-chart-crypto', none: 'bg-chart-bank' }

const rows = computed(() => {
  const stored = tree.data.value?.parts
  const list = stored?.length ? stored : incomeParts(props.tx).map((part) => ({ part }) as IncomePart)
  return list.map((entry, index) => {
    const place = partPlace(entry.part)
    const note =
      place === 'none'
        ? names.line(entry.part, body.value?.store_id ?? '')
        : place === 'store'
          ? t('distribution.card.transferAt', { when: entry.transfer ? txWhen(txMeta(entry.transfer).timestamp, words.value) : '' })
          : [partPct(entry.part), t('distribution.card.atOnce')].filter(Boolean).join(' · ')
    return { key: index, part: entry.part, place, icon: PART_ICON[place], note }
  })
})
const summary = computed(() => partsSummary(rows.value.map((row) => ({ place: row.place, amount: Number(row.part.amount) }))))
const currency = computed(() => body.value?.asset.symbol)
const stored = computed(() => tree.data.value?.parts.map((entry) => entry.part) ?? incomeParts(props.tx))
const editOpen = ref(false)
const undo = useUndoDistribution()
/** BQ8 «Переведу позже»: a moved part becomes planned for tomorrow and waits in «Нужно сделать». */
const { plan } = useDistributionPart()
const tomorrow = () => {
  const at = new Date(Date.now() + 86_400_000)
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
}
const later = (index: number) => plan.mutate({ income_id: txId(props.tx), part: index, date: tomorrow() })
</script>

<template>
  <section v-if="body && rows.length" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" data-tx-card-parts>
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-xs font-medium text-muted-foreground">{{ t('distribution.card.title') }}</h3>
      <Badge variant="success">
        {{ t('distribution.card.done', { done: summary.moved, total: summary.moved }) }} ·&nbsp;<Money :amount="summary.movedSum" :currency="currency" :decimals="0" />
      </Badge>
    </div>
    <ul class="ms-4 grid grid-cols-[minmax(0,1fr)] gap-2 border-s border-border ps-3">
      <li
        v-for="row in rows"
        :key="row.key"
        class="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
        :class="row.place === 'none' && 'border-dashed'"
        :data-tx-card-part="row.place"
      >
        <IconBadge :icon="row.icon" size="row" tone="neutral" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">{{ names.title(row.part) }}</p>
          <p class="truncate text-xs text-muted-foreground">{{ row.note }}</p>
        </div>
        <div class="grid shrink-0 justify-items-end gap-1">
          <span class="font-medium tabular-nums"><Money :amount="row.part.amount" :currency="currency" :decimals="0" /></span>
          <Badge v-if="row.part.status === 'planned'" variant="outline" class="rounded-md px-2" data-tx-card-part-planned>
            {{ t('distributionPart.state') }}
          </Badge>
          <Badge v-else-if="row.place !== 'none'" variant="success" class="rounded-md px-2">{{ t(`distribution.card.state.${STATE[row.place]}`) }}</Badge>
          <Button
            v-if="row.place === 'store' && row.part.status === 'done'"
            variant="ghost"
            size="sm"
            class="-me-2 h-8 text-xs text-muted-foreground"
            :disabled="plan.isPending.value"
            data-tx-card-part-later
            @click="later(row.key)"
          >
            {{ t('distributionPart.later') }}
          </Button>
          <span v-else class="text-xs text-muted-foreground">{{ t('distribution.card.rest') }}</span>
        </div>
      </li>
    </ul>
    <div class="grid gap-2" aria-hidden="true">
      <div class="flex h-2 gap-1">
        <span
          v-for="segment in summary.segments"
          :key="segment.place"
          class="rounded-full"
          :class="BAR[segment.place]"
          :style="{ flexGrow: segment.share, flexBasis: 0 }"
        />
      </div>
      <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span v-for="segment in summary.segments" :key="segment.place" class="inline-flex items-center gap-1.5">
          <span class="size-2 rounded-full" :class="BAR[segment.place]" />
          {{ t(`distribution.card.legend.${segment.place}`) }} <Money :amount="segment.amount" :currency="currency" :decimals="0" />
        </span>
      </p>
    </div>
    <ButtonRow>
      <Button variant="outline" data-tx-card-parts-edit data-tour="tx-card-parts" @click="editOpen = true">{{ t('incomeSplit.editTitle') }}</Button>
      <ConfirmButton
        show-label
        :label="t('incomeSplit.undo')"
        :confirm-label="t('incomeSplit.undoConfirm')"
        :description="t('incomeSplit.undoHint')"
        :action-label="t('incomeSplit.undo')"
        :disabled="undo.isPending.value"
        data-tx-card-parts-undo
        @confirm="undo.mutate({ income: props.tx, parts: stored })"
      >
        <Undo2 class="size-4" aria-hidden="true" />
      </ConfirmButton>
    </ButtonRow>
    <IncomeSplitSheet v-model:open="editOpen" :income="props.tx" :parts="stored" />
  </section>
</template>
