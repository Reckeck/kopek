<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleAlert } from 'lucide-vue-next'

import { useChainUnlink } from '@/features/chain-unlink'
import { Money } from '@/entities/currency'
import { type ChainView, ChainSteps, shortDay } from '@/entities/transaction'
import { formatPct } from '@/shared/lib/format'
import { txId } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'
import { openTxDetails } from '@/shared/lib/tx-details'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

/**
 * A chain whole (boards 371443, 372261): «Получил 480 USDT», what was given, through whom and when, the
 * loss split into the rate and the fee, the steps, the deal's rate against the market, through whom.
 * «Разорвать связь» leaves the operations as they are, outside the chain.
 */
const props = defineProps<{ flow: FlowSummary; view: ChainView }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const context = useTxContext()
const links = computed(() => props.flow.links.map((link) => link.tx))
const when = computed(() => shortDay(props.flow.ended_at, { today: t('ui.today'), yesterday: t('ui.yesterday') }))
const contact = computed(() => (props.view.contactId ? context.contactName(props.view.contactId) : null))
const unlink = useChainUnlink(() => emit('close'))
const gaveCurrency = computed(() => props.view.gave?.symbol ?? props.flow.currency)
</script>

<template>
  <div class="grid content-start gap-4" data-tx-chain-card>
    <div class="grid gap-0.5">
      <p class="text-sm text-muted-foreground">{{ t('chain.got') }}</p>
      <p v-if="props.view.got" class="figure truncate"><Money :amount="props.view.got.amount" :currency="props.view.got.symbol" /></p>
      <p class="text-sm text-muted-foreground">
        <template v-if="props.view.gave">{{ t('chain.gave') }} <Money :amount="props.view.gave.amount" :currency="props.view.gave.symbol" :decimals="0" /> · </template>
        <template v-if="contact">{{ t('chain.through', { name: contact }) }} · </template>{{ when }}
      </p>
    </div>
    <Alert v-if="props.view.loss > 0" variant="warning" data-tx-chain-loss-note>
      <CircleAlert />
      <AlertDescription>
        <i18n-t keypath="chain.lossNote" tag="span">
          <template #loss><Money :amount="props.view.loss" :currency="props.flow.currency" :decimals="0" /></template>
          <template #pct>{{ formatPct(props.view.share * 100, { decimals: 1 }) }}</template>
          <template #rate><Money :amount="props.view.rate" :currency="props.flow.currency" :decimals="0" /></template>
          <template #fee><Money :amount="props.view.fee" :currency="props.flow.currency" :decimals="0" /></template>
        </i18n-t>
      </AlertDescription>
    </Alert>
    <ChainSteps :links="links" @open="openTxDetails($event)" />
    <dl class="grid text-sm">
      <div v-if="props.view.dealRate !== null" class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
        <dt class="shrink-0 text-muted-foreground">{{ t('chain.dealRate') }}</dt>
        <dd class="min-w-0 text-right font-medium tabular-nums">
          <Money :amount="props.view.dealRate" :currency="gaveCurrency" :decimals="2" />
          <template v-if="props.view.marketRate !== null">
            · {{ t('chain.market') }} <Money :amount="props.view.marketRate" :currency="gaveCurrency" :decimals="2" />
          </template>
        </dd>
      </div>
      <div v-if="contact" class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
        <dt class="shrink-0 text-muted-foreground">{{ t('chain.via') }}</dt>
        <dd class="min-w-0 text-right font-medium">{{ contact }}</dd>
      </div>
    </dl>
    <Button
      variant="ghost"
      class="h-11 text-base"
      :loading="unlink.isPending.value"
      data-tx-chain-unlink
      @click="unlink.mutate({ flowId: props.flow.flow_id, ids: links.map(txId) })"
    >
      {{ t('chain.unlink') }}
    </Button>
  </div>
</template>
