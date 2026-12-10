<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTxContext } from '@/shared/lib/tx-context'
import { txDebt, txForMonthLabel, txIsMove, txKind, txLegForStore, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'
import { Badge } from '@/shared/ui/badge'
import { Interactive } from '@/shared/ui/interactive'
import { IconBadge } from '@/shared/ui/icon-badge'

import { shortDay } from '../../lib/day-heading'
import { txRowIcon, txRowLook } from '../../lib/row-icon'
import { type RowLinePart, rowLineParts } from '../../lib/row-line'
import { useTxTitle } from '../../lib/tx-title'
import { TxOriginBadge } from '../tx-origin-badge'
import TransactionRowAmounts from './TransactionRowAmounts.vue'
import TransactionRowLine from './TransactionRowLine.vue'
import LinkedIncomeBadge from './LinkedIncomeBadge.vue'
import { TX_TAG_CLASS } from './transaction-row.constants'
import type { TransactionRowProps } from './transaction-row.types'

/**
 * The short operation row of a card (Home «Recent» 459404, a wallet's «Operations» 386151): the category
 * circle, the title with its period chip, one short line under it and the signed sum. No time, no menu column.
 */
const props = withDefaults(defineProps<Pick<TransactionRowProps, 'tx' | 'storeId' | 'openable' | 'dayLast' | 'dated' | 'mark'>>(), { dated: true, mark: undefined })
const emit = defineEmits<{ open: [tx: Transaction] }>()

const { t } = useI18n()
const context = useTxContext()
const titleOf = useTxTitle()

const ownMove = computed(() => txIsMove(props.tx))
const kind = computed(() => (ownMove.value ? 'transfer' : txKind(props.tx)))
const title = computed(() => titleOf(props.tx))
const meta = computed(() => txMeta(props.tx))
const forMonth = computed(() => txForMonthLabel(props.tx))
/** A debt that brought money in looks like money in (board 438602). */
const look = computed(() => txRowLook(kind.value, txDebt(props.tx)))
const first = computed(() => meta.value.categories[0] ?? null)
const icon = computed(() => txRowIcon(look.value, first.value, first.value ? context.categoryParent(first.value) : null))
const legs = computed(() => {
  if (props.storeId) return [txLegForStore(props.tx, props.storeId)].filter(Boolean)
  const all = txPrincipalLegs(props.tx)
  return ownMove.value ? all.filter((leg) => Number(leg.amount) > 0).slice(0, 1) : all.slice(0, 1)
})

/**
 * Under the title: in a wallet's card the day and the other side (`сегодня · Пятёрочка`, `17 ноября · → Наличные`),
 * on Home the wallet and the other side (`Тинькофф · Пятёрочка`, `Тинькофф → Наличные`): boards 386151, 459404.
 */
const line = computed((): RowLinePart[] => {
  const via = t('tx.row.via')
  const day = shortDay(meta.value.timestamp, { today: t('ui.today'), yesterday: t('ui.yesterday') })
  // A category's operations (board 475463) name the place first and end with the day: `Кофемания · сегодня`.
  if (props.dayLast) {
    const place = rowLineParts(props.tx, { kind: kind.value, title: title.value.text, storeId: null, lead: '', via }, context)
    return day ? [...place, [{ text: day }]] : place
  }
  // Under a day header (a statement's day, board 442759) the day is not repeated: `Пятёрочка`.
  const own = legs.value[0]?.store_id ?? ''
  const lead = props.storeId ? (props.dated ? day : '') : context.storeName(own)
  const leadTarget: EntityRef | null = own && !props.storeId ? { kind: 'store', id: own } : null
  return rowLineParts(props.tx, { kind: kind.value, title: title.value.text, storeId: props.storeId ?? null, lead, leadTarget, via }, context)
})
</script>

<template>
  <!-- 52 px: a 36 px circle, a 14 px title over a 12 px line, the sum at the right edge (boards 386151, 459404). -->
  <div class="relative flex min-h-13 items-center gap-3 py-2 text-sm" data-tx-compact>
    <Interactive
      v-if="props.openable"
      as="button" type="button" kind="overlay"
      :aria-label="t('txDetails.open')"
      data-tx-open
      @click="emit('open', props.tx)"
    />
    <span class="pointer-events-none relative shrink-0" data-tx-kind>
      <IconBadge :icon="icon" size="row" :tone="look === 'topup' ? 'positive' : 'neutral'" />
      <span class="sr-only">{{ t(`tx.kindNoun.${kind}`) }}</span>
    </span>
    <div class="pointer-events-none relative min-w-0 flex-1">
      <div class="flex min-w-0 items-center gap-2">
        <span class="min-w-0 truncate font-medium" :title="title.text" data-tx-title>{{ title.text }}</span>
        <Badge v-if="props.mark" variant="outline" :class="TX_TAG_CLASS" data-tx-mark>{{ props.mark }}</Badge>
        <Badge v-if="forMonth" variant="secondary" :class="TX_TAG_CLASS" data-tx-for-month>
          {{ t('tx.forMonth', { month: forMonth }) }}
        </Badge>
        <LinkedIncomeBadge v-if="meta.income_ref" :tx="props.tx" />
        <TxOriginBadge :tx="props.tx" />
      </div>
      <TransactionRowLine :parts="line" :linked="false" :phone="false" />
    </div>
    <TransactionRowAmounts
      class="pointer-events-none relative"
      :legs="legs"
      :kind="kind"
      :own-move="ownMove"
      :in-wallet="Boolean(props.storeId)"
      :at="meta.timestamp"
      :receipt="'payment' in props.tx ? props.tx.payment.meta.receipt : null"
    />
  </div>
</template>
