<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShoppingBag } from 'lucide-vue-next'

import { Money } from '@/entities/currency/@x/crypto-tx'
import { TX_TAG_CLASS, shortDay } from '@/entities/transaction/@x/crypto-tx'
import { categoryIcon } from '@/shared/lib/category-icons'
import { formatDateTime, formatDayMonth } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { useTxContext } from '@/shared/lib/tx-context'
import { Badge } from '@/shared/ui/badge'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Interactive } from '@/shared/ui/interactive'
import { RowMenu } from '@/shared/ui/row-menu'
import { StoreDot } from '@/shared/ui/store-dot'

import { purchaseFigure } from '../../lib/purchase-figure'
import { usePurchaseActions } from '../../lib/use-purchase-actions'
import type { PurchaseRowProps } from './purchase-row.types'

/**
 * A card purchase of the crypto module in any list outside its own view (card-fx D20), among the journal's rows and of
 * their height: the shop, under it the category, the city and the wallet, and the shop's price over what the budget
 * counts (D7), marked «Карта» (purchases-journal J3). A tap opens the operation's card. A held payment or a refund carries a word: beside the shop on a
 * computer, first in the line on a phone, so a long name never makes the row taller.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<PurchaseRowProps>(), { density: 'default', dated: true, menu: true })
const emit = defineEmits<{ open: [id: string] }>()
const { t } = useI18n()
const context = useTxContext()
const phone = useIsPhone()

const tall = computed(() => phone.value && props.density === 'default')
const title = computed(() => props.purchase.shop?.trim() || t(`cryptoPurchase.kind.${props.purchase.refund ? 'refund' : 'purchase'}`))
const state = computed(() => (props.purchase.state === 'cleared' ? '' : t(`cryptoPurchase.badge.${props.purchase.state}`)))
const first = computed(() => props.purchase.categories[0] ?? null)
const icon = computed(() => (first.value ? categoryIcon(first.value, context.categoryParent(first.value)) : ShoppingBag))
const figure = computed(() => purchaseFigure(props.purchase))
const decimalsOf = (amount: string) => (Number.isInteger(Number(amount)) ? 0 : undefined)

const before = computed(() =>
  [
    phone.value && state.value ? state.value.charAt(0).toUpperCase() + state.value.slice(1) : '',
    props.dated && !props.dayLast && !phone.value && props.density === 'default' ? formatDateTime(props.purchase.time) : '',
    props.purchase.categories.length ? context.categoriesName(props.purchase.categories) : '',
    // A phone has no room for the city: the wallet would be cut. The card names it.
    phone.value ? '' : (props.purchase.city ?? ''),
  ].filter(Boolean),
)
const day = computed(() => {
  if (!props.dayLast) return ''
  return props.density === 'compact'
    ? shortDay(props.purchase.time, { today: t('ui.today'), yesterday: t('ui.yesterday') })
    : formatDayMonth(props.purchase.time)
})
const line = computed(() => [...before.value, props.purchase.store_name, day.value].filter(Boolean).join(' · '))

const purchaseActions = usePurchaseActions()
const open = () => emit('open', props.purchase.event_id)
const actions = () => purchaseActions(props.purchase, open)
</script>

<template>
  <RowMenu :actions="actions" :sheet="{ title, description: line }" :disabled="!props.menu">
    <div
      v-bind="$attrs"
      class="relative flex items-center gap-3 py-2"
      :class="[tall ? 'min-h-16 text-base' : 'min-h-13 text-sm', props.current && 'bg-hover']"
      :data-purchase-row="props.purchase.event_id"
    >
      <Interactive as="button" type="button" kind="overlay" :aria-label="t('txDetails.open')" :aria-current="props.current || undefined" data-purchase-open @click="open" />
      <span class="pointer-events-none relative shrink-0">
        <IconBadge :icon="icon" size="row" :tone="props.purchase.refund ? 'positive' : 'neutral'" />
        <span class="sr-only">{{ t('cryptoPurchase.kind.purchase') }}</span>
      </span>
      <div class="pointer-events-none relative min-w-0 flex-1">
        <div class="flex min-w-0 items-center gap-2">
          <span class="min-w-0 truncate font-medium" :title="title" data-purchase-title>{{ title }}</span>
          <!-- «Карта» (purchases-journal J3): the same mark in every list; it sits beside the name, which gives way. -->
          <Badge variant="secondary" :class="TX_TAG_CLASS" :title="t('cryptoPurchase.markHint')" data-purchase-mark>{{ t('cryptoPurchase.mark') }}</Badge>
          <Badge v-if="state && !phone" variant="secondary" :class="TX_TAG_CLASS" data-purchase-state>{{ state }}</Badge>
        </div>
        <p class="truncate text-muted-foreground" :class="tall ? 'text-sm' : 'text-xs'" data-purchase-line>
          <template v-if="before.length">{{ before.join(' · ') }} · </template>
          <StoreDot :store-id="props.purchase.store_id" />{{ props.purchase.store_name }}
          <template v-if="day"> · {{ day }}</template>
        </p>
      </div>
      <div class="pointer-events-none relative ml-auto shrink-0 text-right whitespace-nowrap tabular-nums">
        <p v-if="figure.main" class="font-medium" data-purchase-price>
          <Money
            :amount="figure.main.amount"
            :currency="figure.main.currency"
            :decimals="decimalsOf(figure.main.amount)"
            :at="props.purchase.time"
            :flow="props.purchase.refund ? 'income' : 'expense'"
          />
        </p>
        <p v-if="figure.under" class="text-xs text-muted-foreground" data-purchase-value>
          <Money :amount="figure.under.amount" :currency="figure.under.currency" :at="props.purchase.time" />
        </p>
      </div>
    </div>
  </RowMenu>
</template>
