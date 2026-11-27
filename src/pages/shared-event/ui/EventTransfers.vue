<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'
import { ListRow } from '@/shared/ui/list-row'

import { ME, type TransferRow } from '../lib/event-rows'
import { forList } from '../lib/event-text'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Кто кому» (boards 851216, 852491: a card with the title 16, rows 64 with a 40 px initials circle, «Петя → вам», what
 * it is for, the sum and `›`). Green when it comes to me. A row opens the payment (board 851388, «лента перевода → Pay
 * share»). Names are not declined: «Аня → Петя».
 */
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ pay: [row: TransferRow] }>()
const { t } = useI18n()

const titleOf = (row: TransferRow) => props.data.transferTitle(row.from, row.to)
const lineOf = (row: TransferRow) => (row.items.length ? t('eventScreen.forItems', { items: forList(row.items, t('eventScreen.and')) }) : '')
const toneOf = (row: TransferRow) => (row.to === ME ? 'positive' : row.from === ME ? 'negative' : 'ink')
const ROW_CLASS = 'flex w-full items-center gap-3 rounded-none px-4 py-0 text-left hover:bg-muted/50'
</script>

<template>
  <Card v-if="props.data.transfers.value.length" flush class="overflow-hidden" data-tour="event-transfers" data-event-transfers>
    <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('eventScreen.tab.balances') }}</h3>
    <div class="divide-y divide-border">
      <Button
        v-for="row in props.data.transfers.value"
        :key="`${row.from}-${row.to}`"
        variant="ghost"
        size="block"
        :class="ROW_CLASS"
        :data-event-transfer="`${row.from}-${row.to}`"
        @click="emit('pay', row)"
      >
        <ListRow class="min-w-0 flex-1" size="large" :title="titleOf(row)" :subtitle="lineOf(row)" :tone="toneOf(row)">
          <template #leading><InitialsAvatar :name="props.data.nameOf(row.from)" size="row" /></template>
          <template #value><Money :amount="row.amount" :currency="props.data.currency.value" :decimals="0" /></template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </Button>
    </div>
  </Card>
</template>
