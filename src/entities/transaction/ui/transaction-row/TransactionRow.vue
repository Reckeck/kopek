<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink, Paperclip } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Checkbox } from '@/shared/ui/checkbox'
import { KeptMark } from '@/shared/ui/kept-mark'
import { EntityLink } from '@/shared/ui/entity-link'
import { Button } from '@/shared/ui/button'
import { Interactive } from '@/shared/ui/interactive'
import { RowMenu } from '@/shared/ui/row-menu'
import { call } from '@/shared/api/ipc'
import { formatDateTime, formatDayMonth } from '@/shared/lib/format'
import { txForMonthLabel } from '@/shared/lib/transactions'
import {
  txDebt,
  txExplorerUrl,
  txFee,
  txHasNoPrice,
  txId,
  txIsInternal,
  txIsMove,
  txKind,
  txLegForStore,
  txMeta,
  txPrincipalLegs,
} from '@/shared/lib/transactions'
import { TX_TAG_CLASS } from './transaction-row.constants'
import { useTxContext } from '@/shared/lib/tx-context'
import { useCoarsePointer, useIsPhone } from '@/shared/lib/phone'
import { localDate } from '@/shared/lib/planning'

import { periodBadge } from '@/entities/operation-period/@x/transaction'
import { txRowIcon, txRowLook } from '../../lib/row-icon'
import TransactionRowIcon from './TransactionRowIcon.vue'
import { type RowLinePart, exchangeLegs, rowLineParts } from '../../lib/row-line'
import { TxOriginBadge } from '../tx-origin-badge'
import { useRowOperationMenu } from '../../lib/tx-row-menu'
import { useTxTitle } from '../../lib/tx-title'
import TransactionRowAmounts from './TransactionRowAmounts.vue'
import TransactionRowCompact from './TransactionRowCompact.vue'
import TransactionRowLine from './TransactionRowLine.vue'
import LinkedIncomeBadge from './LinkedIncomeBadge.vue'
import type { TransactionRowProps } from './transaction-row.types'

// The caller's class and `data-tx-row` go on the row, not on its menu.
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<TransactionRowProps>(), {
  storeId: null,
  loss: null,
  openable: false,
  dated: true,
  selected: null,
  pickable: false,
  dayLast: false,
  density: 'default',
  mark: undefined,
})
/** `pick`: the box was pressed; `range` with Shift (a computer picks a run of rows). */
const emit = defineEmits<{ open: [tx: Transaction]; pick: [range: boolean] }>()

/**
 * The row's menu («⋯») comes from the list: entities do not own user actions.
 * Without one, the column holds the explorer link (or stays empty), so every
 * row of a list keeps the same width for its amounts (rule 17).
 */
const slots = defineSlots<{
  actions?(props: { tx: Transaction }): unknown
  /** A control beside the title (the list's «разложено на 3»): above the row's open button. */
  tag?(): unknown
}>()

const { t } = useI18n()
const context = useTxContext()
const phone = useIsPhone()
const coarse = useCoarsePointer()
/** A mouse on an openable row: its title and its line's account link to them; a finger taps the row, its card links. */
const linked = computed(() => props.openable && !phone.value && !coarse.value)
const menu = useRowOperationMenu(() => props.tx, () => props.openable)

/** Money moved between the user's own wallets is neither earned nor spent: no green or red, one sum. */
const ownMove = computed(() => txIsMove(props.tx))
/** A same-asset «conversion» looks like the transfer it is. */
const kind = computed(() => (ownMove.value ? 'transfer' : txKind(props.tx)))
const titleOf = useTxTitle()
/** `Salary`, `Mom`, `Обмен на USDT`, `Transfer`: the currency stays with the sum. */
const title = computed(() => titleOf(props.tx))
/** A title that is not the category (a person, a payee) gets one chip with all the categories: «Продукты › Вода, Хлеб». */
const first = computed(() => meta.value.categories[0] ?? null)
const badge = computed(() =>
  first.value && !title.value.category ? { key: first.value, label: context.categoriesName(meta.value.categories) } : null,
)
const meta = computed(() => txMeta(props.tx))
const legs = computed(() => txPrincipalLegs(props.tx))
const attached = computed(() => context.attachmentCount(txId(props.tx)))
const internal = computed(() => txIsInternal(props.tx, context.rootOf))
const debt = computed(() => txDebt(props.tx))
const fee = computed(() => txFee(props.tx))
/** `for September`: an income recorded for a month other than its date's. */
const forMonth = computed(() => txForMonthLabel(props.tx))
/** «за окт» (spec redesign-b, operation row): the period it is for, only when it is not the month of its money date. */
const period = computed(() => periodBadge(meta.value.period, localDate(new Date(meta.value.timestamp)), t))

/** In a wallet's history only its own side; in the full list every principal leg, a move's once, an exchange's received one. */
const split = computed(() => {
  if (props.storeId) return { shown: [txLegForStore(props.tx, props.storeId)].filter(Boolean), given: null }
  if (ownMove.value) return { shown: legs.value.filter((leg) => Number(leg.amount) > 0).slice(0, 1), given: null }
  return exchangeLegs(legs.value)
})
const shownLegs = computed(() => split.value.shown)
const explorer = computed(() => txExplorerUrl(props.tx))
/** A debt that brought money in looks like money in (board 438602). */
const look = computed(() => txRowLook(kind.value, debt.value))
const icon = computed(() => txRowIcon(look.value, first.value, first.value ? context.categoryParent(first.value) : null))

/** Picking on a computer: the box stands in the icon's place. */
const boxInSlot = computed(() => props.selected !== null && !phone.value)

function openExplorer() {
  if (explorer.value) void call('open_explorer', { url: explorer.value })
}

/**
 * One short line under the title, the same on a phone and a desktop (boards 438602, 437738): `Тинькофф · Пятёрочка`,
 * `Тинькофф → Наличные`; no note, no rate. Under no day header the time leads; a flat result ends with the day.
 */
const lineParts = computed((): RowLinePart[] => {
  const own = shownLegs.value[0]?.store_id ?? split.value.given?.store_id ?? ''
  const leadTarget: EntityRef | null = own && !props.storeId ? { kind: 'store', id: own } : null
  const input = { kind: kind.value, title: title.value.text, storeId: props.storeId, lead: context.storeName(own), leadTarget, via: t('tx.row.via') }
  const parts = rowLineParts(props.tx, input, context)
  if (props.dayLast) return [...parts, [{ text: formatDayMonth(meta.value.timestamp) }]]
  return props.dated && !phone.value ? [[{ text: formatDateTime(meta.value.timestamp) }], ...parts] : parts
})
const line = computed(() => lineParts.value.map((part) => part.map((piece) => piece.text).join('')).join(' · '))
</script>

<template>
  <RowMenu :actions="menu.actions" :disabled="menu.off.value" :sheet="menu.sheet(title.text, line)">
  <TransactionRowCompact v-if="props.density === 'compact'" v-bind="$attrs" :tx="props.tx" :store-id="props.storeId" :openable="props.openable"
    :day-last="props.dayLast" :dated="props.dated" :mark="props.mark" @open="emit('open', $event)" />
  <!-- 64 px on the phone, 52 px on desktop: two lines, an icon circle, the signed amount (board 438602). -->
  <div v-else v-bind="$attrs" class="group/row flex items-center gap-x-3 gap-y-1 py-2" :class="phone ? 'min-h-16 text-base' : 'min-h-13 text-sm'">
    <!-- Picking on a phone: a box before the icon (board 372546). A computer keeps the row as it was: the box takes the
         icon's place, as on hover, so picking the first row does not shift the table (owner, 27.11). -->
    <Checkbox
      v-if="props.selected !== null && phone"
      :model-value="props.selected"
      :aria-label="t('bulk.pick')"
      data-tx-select
      @click.stop.prevent="(event: MouseEvent) => emit('pick', event.shiftKey)"
    />
    <!-- One grey icon for every kind, PC and phone: a word mark (`Correction`) overflowed its column.
         The colour of the amount already tells in from out; the kind's name is in the title.
         Not picking yet, a computer's hover puts the box over the icon: nothing moves (rule 17). -->
    <TransactionRowIcon
      :icon="icon"
      :positive="look === 'topup'"
      :kind-noun="t(`tx.kindNoun.${kind}`)"
      :pickable="pickable"
      :selected="boxInSlot ? (props.selected ?? false) : null"
      @pick="(range) => emit('pick', range)"
    />

    <!-- An openable row opens from a see-through button over its body; the wallet names sit above it. -->
    <div class="relative min-w-0 flex-1">
      <Interactive
        v-if="props.openable"
        as="button" type="button" kind="overlay"
        :title="t('txDetails.open')"
        :aria-label="t('txDetails.open')"
        data-tx-open
        @click="emit('open', props.tx)"
      />
      <!-- One line, never wrapped: the title truncates, the tags keep their place (board 438602). On a phone the name keeps its whole width and the tags wrap below it. -->
      <div class="pointer-events-none relative flex min-w-0 items-center gap-2 overflow-hidden" :class="phone && 'flex-wrap gap-y-0.5'">
        <!-- With a control beside it (board 454015) the title keeps its word; tags after it give way. -->
        <span :class="slots.tag || phone ? 'max-w-full shrink-0' : 'min-w-8'" class="truncate font-medium" :title="title.text" data-tx-title>
          <EntityLink v-if="linked && title.target" :target="title.target" :label="title.text" plain :menu="false" class="pointer-events-auto relative" />
          <template v-else>{{ title.text }}</template>
        </span>
        <span v-if="slots.tag" class="pointer-events-auto relative shrink-0"><slot name="tag" /></span>
        <span
          v-if="attached"
          class="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground"
          :aria-label="t('attachments.count', { count: attached })"
          :title="t('attachments.count', { count: attached })"
          data-tx-attachments
        >
          <Paperclip class="size-3" aria-hidden="true" />{{ attached }}
        </span>
        <KeptMark v-if="meta.keep" />
        <!-- Links sit above the see-through button; the row's own menu lists them (no menu of their own). -->
        <Badge v-if="badge" variant="secondary" :class="TX_TAG_CLASS" class="pointer-events-auto relative shrink! min-w-0 max-w-[50%]" :title="badge.label">
          <EntityLink :target="{ kind: 'category', id: badge.key }" :label="badge.label" plain :menu="false" class="min-w-0 truncate" />
        </Badge>
        <Badge v-if="period" variant="secondary" :class="TX_TAG_CLASS" data-tx-period data-tour="tx-period">{{ period }}</Badge>
        <Badge v-else-if="forMonth" variant="secondary" :class="TX_TAG_CLASS" data-tx-for-month>{{ t('tx.forMonth', { month: forMonth }) }}</Badge>
        <LinkedIncomeBadge v-if="meta.income_ref" :tx="props.tx" />
        <TxOriginBadge :tx="props.tx" />
        <Badge v-if="internal" variant="secondary" :class="TX_TAG_CLASS">{{ t('tx.internal') }}</Badge>
        <Badge v-if="debt" variant="secondary" :class="TX_TAG_CLASS" data-tx-debt>{{ t(`debt.${debt}`) }}</Badge>
        <Badge v-if="txHasNoPrice(props.tx)" variant="secondary" :class="TX_TAG_CLASS">{{ t('tx.noPrice') }}</Badge>
      </div>
      <TransactionRowLine :parts="lineParts" :linked="linked" :phone="phone">
        <TransactionRowAmounts v-if="split.given" given :legs="[split.given]" :kind="kind" :own-move="ownMove" :in-wallet="false" :at="meta.timestamp" />
      </TransactionRowLine>
    </div>

    <TransactionRowAmounts
      :legs="shownLegs"
      :kind="kind"
      :own-move="ownMove"
      :in-wallet="Boolean(props.storeId)"
      :at="meta.timestamp"
      :fee="fee"
      :loss="props.loss"
      :receipt="'payment' in props.tx ? props.tx.payment.meta.receipt : null"
    />

    <!-- One column of fixed width in every row: nothing moves on hover, amounts line up. -->
    <!-- On the phone the menu is a hold on the row (the list's sheet): the amount takes the room.
         A list with neither a menu nor an explorer link keeps no empty column: the amount ends at the edge (board 438602). -->
    <div
      v-if="!phone && (slots.actions || explorer)"
      class="flex w-8 shrink-0 justify-end transition-opacity pointer-fine:opacity-0 pointer-fine:focus-within:opacity-100 pointer-fine:group-hover/row:opacity-100"
    >
      <slot v-if="slots.actions" name="actions" :tx="props.tx" />
      <Button
        v-else-if="explorer"
        variant="ghost"
        size="icon-sm"
        class="text-muted-foreground"
        :title="t('hist.openExplorer')"
        :aria-label="t('hist.openExplorer')"
        @click="openExplorer"
      >
        <ExternalLink class="size-4" />
      </Button>
    </div>
  </div>
  </RowMenu>
</template>
