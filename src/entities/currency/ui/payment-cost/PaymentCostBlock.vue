<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { conversionLocation, monthOf } from '@/shared/lib/conversion-link'
import { decimalCmp } from '@/shared/lib/decimal'
import { formatPct, formatQuantity } from '@/shared/lib/format'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

import { costState, splitsLoss, unsigned } from '../../lib/payment-cost'
import { Money } from '../money'

/**
 * «Во сколько обошлось» of a payment with a price in another currency (card-fx D6): what was charged, the loss on the
 * conversion and the total — the main figures in the price currency, the paid asset smaller beside them. A charge that is
 * still our estimate gives no loss figure; without a market rate of the day only the charge and the card's own rate are
 * known. It only shows: `#fix` is what corrects an estimated charge, `#cashback` the cashback lines of a payment that has them.
 */
const props = defineProps<{ cost: PaymentCost; at: string }>()
defineSlots<{ fix?(): unknown; cashback?(): unknown }>()
const { t } = useI18n()

const state = computed(() => costState(props.cost))
const loss = computed(() => props.cost.loss ?? null)
const upper = (code: string) => code.toUpperCase()
const rateText = computed(() =>
  props.cost.effective
    ? `1 ${upper(props.cost.paid_asset)} = ${formatQuantity(props.cost.effective, 4)} ${upper(props.cost.price_currency)}`
    : '',
)
/** What the payment cost above its price, net of cashback (`net_loss`); a negative figure is cheaper than the price. */
const over = computed(() => {
  const net = props.cost.net_loss
  if (!net || state.value === 'estimated') return null
  const amount = net.price ?? net.paid
  return { amount: unsigned(amount), currency: net.price ? props.cost.price_currency : props.cost.paid_asset, dearer: decimalCmp(amount, '0') !== -1 }
})

/** «Все потери за месяц»: the report of the payment's month, every account. */
const monthReport = computed(() => conversionLocation({ months: monthOf(props.at) }))

const ROW = 'flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5'
</script>

<template>
  <section class="grid border-t border-border text-sm" :data-cost-state="state">
    <h3 class="pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('cost.title') }}</h3>
    <dl class="grid">
      <div :class="ROW">
        <dt class="flex min-w-0 flex-col text-muted-foreground">
          <span>{{ t('cost.charged') }}</span>
          <span v-if="rateText && state !== 'estimated'" class="text-xs tabular-nums" data-cost-rate>{{ rateText }}</span>
        </dt>
        <dd class="min-w-0 text-right font-medium" data-cost-charged>
          <template v-if="props.cost.estimated">≈ </template><Money :amount="props.cost.charged" :currency="props.cost.paid_asset" />
        </dd>
      </div>

      <div v-if="state === 'measured' || state === 'gain'" class="grid border-b border-border" data-cost-loss>
        <div class="flex min-h-10.25 items-center justify-between gap-4 pt-2.5" :class="splitsLoss(props.cost) ? 'pb-0.5' : 'pb-2.5'">
          <dt class="shrink-0 text-muted-foreground">{{ t(state === 'gain' ? 'cost.gain' : 'cost.loss') }}</dt>
          <dd v-if="loss" class="min-w-0 text-right font-medium">
            <Money :amount="unsigned(loss.total.price ?? loss.total.paid)" :currency="loss.total.price ? props.cost.price_currency : props.cost.paid_asset" />
            <span class="text-muted-foreground"> · {{ formatPct(unsigned(loss.percent), { decimals: 1 }) }}</span>
            <span v-if="loss.total.price" class="block text-xs font-normal text-muted-foreground tabular-nums">
              <Money :amount="unsigned(loss.total.paid)" :currency="props.cost.paid_asset" />
            </span>
          </dd>
        </div>
        <p v-if="loss && splitsLoss(props.cost)" class="pb-2.5 text-xs text-muted-foreground tabular-nums" data-cost-split>
          {{ t('cost.fee') }} <Money :amount="unsigned(loss.fee.price ?? loss.fee.paid)" :currency="loss.fee.price ? props.cost.price_currency : props.cost.paid_asset" />
          · {{ t('cost.rate') }} <Money :amount="unsigned(loss.rate.price ?? loss.rate.paid)" :currency="loss.rate.price ? props.cost.price_currency : props.cost.paid_asset" />
        </p>
      </div>
      <div v-else-if="state === 'estimated'" class="flex min-h-10.25 items-center justify-between gap-3 border-b border-border py-2" data-cost-estimated>
        <dt class="min-w-0 text-xs text-muted-foreground">{{ t('cost.estimated') }}</dt>
        <dd class="shrink-0">
          <slot name="fix" />
        </dd>
      </div>
      <div v-else class="py-2.5 text-xs text-muted-foreground" data-cost-no-rate>{{ t('cost.noRate') }}</div>
    </dl>

    <slot name="cashback" />
    <p v-if="props.cost.cashback_unrated > 0" class="border-b border-border py-2 text-xs text-muted-foreground" data-cost-unrated>{{ t('cost.unrated') }}</p>

    <dl v-if="state !== 'no-rate'" class="grid">
      <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
        <dt class="shrink-0 text-muted-foreground">{{ t('cost.total') }}</dt>
        <dd class="min-w-0 text-right font-medium" data-cost-total>
          <!-- An estimated charge gives no total in the price currency: its gap to the price is only our fee guess. -->
          <template v-if="state === 'estimated'">≈ <Money :amount="props.cost.net.paid" :currency="props.cost.paid_asset" /></template>
          <template v-else>
            <Money :amount="props.cost.net.price ?? props.cost.net.paid" :currency="props.cost.net.price ? props.cost.price_currency : props.cost.paid_asset" />
            <span v-if="props.cost.net.price" class="block text-xs font-normal text-muted-foreground tabular-nums">
              <Money :amount="props.cost.net.paid" :currency="props.cost.paid_asset" />
            </span>
          </template>
        </dd>
      </div>
      <p v-if="over" class="-mt-1.5 pb-2.5 text-right text-xs text-muted-foreground tabular-nums" data-cost-over>
        <i18n-t :keypath="over.dearer ? 'cost.dearer' : 'cost.cheaper'" tag="span">
          <template #amount><Money :amount="over.amount" :currency="over.currency" /></template>
        </i18n-t>
      </p>
    </dl>
    <RouterLink :to="monthReport" :class="[TEXT_LINK_UNDERLINE, 'justify-self-start pb-3 text-xs']" data-cost-report-link>{{ t('conversion.allLosses') }}</RouterLink>
  </section>
</template>
