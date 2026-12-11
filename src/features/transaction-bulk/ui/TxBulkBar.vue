<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { Calendar, CreditCard, Download, Link, Link2, Tag, Trash2 } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useAreas } from '@/shared/lib/areas'
import { openChainPick } from '@/shared/lib/chain-attach'
import { pluralForm } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import type { Selection } from '@/shared/lib/selection'
import { txId, txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { Kbd } from '@/shared/ui/kbd'

import { dateChanges } from '../lib/bulk-dates'
import { movable } from '../lib/bulk-totals'
import { useTransactionBulk } from '../model/use-transaction-bulk'
import type { BulkPickKind, TxBulkBarProps } from '../transaction-bulk.types'
import BulkDateDialog from './BulkDateDialog.vue'
import BulkPickDialog from './BulkPickDialog.vue'
import TxBulkMenu from './TxBulkMenu.vue'

/**
 * The bar of the picked operations. On a phone it takes the bottom bar's place (board 372546):
 * «Выбрано 3 · −5 550 ₽ · Снять выбор» over «Категория · Ещё · Удалить»; «Ещё» opens the sheet of
 * board 372710. On a computer it takes the filter row's place (boards 373452, 1132174): the count and
 * the sum, then the actions and `Esc`, which drops the pick.
 */
const props = defineProps<TxBulkBarProps & { selection: Selection }>()

const { t, locale } = useI18n()
const phone = useIsPhone()
/** «В цепочку…» creates chains: the advanced level's. */
const areas = useAreas()
const chains = computed(() => areas.on.value.advanced)

const picked = computed(() => props.transactions.filter((tx) => props.selection.has(txId(tx))))
/** A card purchase in the pick is not a vault record: every action skips it (purchases-journal J2). */
const ids = () => picked.value.map(txId)
const skipped = computed(() => props.selection.count.value - picked.value.length)
/**
 * A transfer or an exchange has two wallets, a reconcile belongs to its own: they stay where they are. The
 * rest of the pick moves (owner, 29.11: «Нельзя сменить счёт» with one exchange among 17 operations);
 * only a pick with nothing movable turns the action off.
 */
const movableIds = computed(() => picked.value.filter(movable).map(txId))
const cantMove = computed(() => (movableIds.value.length ? false : t('bulk.cantMove')))
const count = computed(() => props.selection.count.value)
/** The operations the actions change. */
const own = computed(() => picked.value.length)
/** Only card purchases are picked: the bar says why nothing can be done instead of its actions. */
const purchasesOnly = computed(() => own.value === 0 && skipped.value > 0)
const skippedNote = computed(() =>
  purchasesOnly.value ? t('bulk.purchasesOnly') : skipped.value ? t('bulk.purchasesSkipped', { count: skipped.value }) : '',
)

const { remove, categorize, move, link, redate, exportCsv } = useTransactionBulk(() => props.selection.clear())
const dateOpen = ref(false)
function applyDate(day: string) {
  const changes = dateChanges(
    picked.value.map((tx) => ({ id: txId(tx), timestamp: txMeta(tx).timestamp })),
    day,
  )
  if (!changes.length) {
    dateOpen.value = false
    return
  }
  redate.mutate(changes, { onSuccess: () => (dateOpen.value = false) })
}

const pickKind = ref<BulkPickKind>('category')
const pickOpen = ref(false)
const menuOpen = ref(false)
function pick(kind: BulkPickKind) {
  pickKind.value = kind
  pickOpen.value = true
}
/** «В цепочку…» (Q79): the picked operations join an existing chain, or a new one with more operations. */
const toChain = () => openChainPick(picked.value, { done: () => props.selection.clear() })
function apply(value: string, name: string) {
  const done = { onSuccess: () => (pickOpen.value = false) }
  if (pickKind.value === 'category') categorize.mutate({ ids: ids(), category: value, name }, done)
  else move.mutate({ ids: movableIds.value, storeId: value, name, skipped: own.value - movableIds.value.length }, done)
}

/** The phone sheet's rows; the computer's bar shows the same actions as buttons. */
const actions = computed<UiAction[]>(() => [
  { id: 'category', label: t('bulk.menu.category'), icon: Tag, opens: true, run: () => pick('category') },
  { id: 'store', label: t('bulk.menu.store'), icon: CreditCard, opens: true, disabled: cantMove.value, run: () => pick('store') },
  { id: 'date', label: t('bulk.menu.date'), icon: Calendar, opens: true, run: () => (dateOpen.value = true) },
  { id: 'link', label: t('bulk.menu.link'), icon: Link, disabled: own.value < 2, run: () => link.mutate(ids()) },
  { id: 'chain', label: t('chainAttach.bulk'), icon: Link2, opens: true, hidden: !chains.value, run: toChain },
  { id: 'export', label: t('bulk.menu.export'), icon: Download, run: () => exportCsv.mutate(ids()) },
  { id: 'delete', label: t('bulk.delete'), hint: t('bulk.undoable'), icon: Trash2, run: () => remove.mutate(ids()) },
])
const menuTitle = computed(() => t(`bulk.count.${pluralForm(count.value, locale.value)}`, { count: count.value }))

// Esc drops the pick, unless a dialog on top takes it first.
useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented || pickOpen.value || menuOpen.value || dateOpen.value) return
  props.selection.clear()
})

/** The phone's three actions share the row: form buttons, 40 px. The desktop bar is a toolbar: `sm`, 32 px. */
const PHONE_SHAPE = 'flex-1 px-3 text-base'
const DESK_SHAPE = 'gap-2 rounded-sm px-3.5 text-sm font-medium [&_svg]:size-4.5'
/** The outline buttons sit on the bar: the card's fill, the strong rule; «Удалить» keeps its soft red fill (Q56). */
const OUTLINE = 'border-border-strong bg-card'
const PHONE_BUTTON = `${PHONE_SHAPE} ${OUTLINE}`
const DESK_BUTTON = `${DESK_SHAPE} ${OUTLINE}`
</script>

<template>
  <div v-if="phone" class="grid gap-3 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,var(--safe-bottom))]" data-tx-bulk>
    <div class="flex items-center justify-between gap-3">
      <p class="min-w-0 truncate text-base font-semibold" data-tx-bulk-count>
        {{ t('bulk.picked', { count }) }}<template v-if="props.net"> · <Money :amount="props.net.amount" :currency="props.baseCurrency" :decimals="0" signed /></template>
      </p>
      <Button variant="link" class="shrink-0 px-0 text-sm text-muted-foreground" data-tx-bulk-clear @click="props.selection.clear()">
        {{ t('bulk.clear') }}
      </Button>
    </div>
    <p v-if="skippedNote" class="text-sm text-muted-foreground" :class="purchasesOnly && 'flex min-h-10 items-center'" data-tx-bulk-skipped>{{ skippedNote }}</p>
    <div v-if="!purchasesOnly" class="flex gap-2">
      <Button variant="outline" :class="PHONE_BUTTON" @click="pick('category')">{{ t('bulk.category') }}</Button>
      <Button variant="outline" :class="PHONE_BUTTON" data-tx-bulk-more @click="menuOpen = true">{{ t('actions.more') }}</Button>
      <Button variant="destructive" :class="PHONE_SHAPE" :loading="remove.isPending.value" @click="remove.mutate(ids())">
        <Trash2 />{{ t('bulk.delete') }}
      </Button>
    </div>
    <TxBulkMenu v-model:open="menuOpen" :actions="actions" :title="menuTitle">
      <template #title>
        {{ menuTitle }}<template v-if="props.net"> · <Money :amount="props.net.amount" :currency="props.baseCurrency" :decimals="0" signed /></template>
      </template>
    </TxBulkMenu>
  </div>
  <!-- Stays on top while the list scrolls (the toolbar row sticks the same way when the bar sits in it): `z-sticky`, the page behind it. -->
  <div
    v-else
    class="sticky -top-2 z-sticky flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-md border border-border bg-card px-3 py-0.5"
    data-tx-bulk
  >
    <p class="me-auto font-medium" data-tx-bulk-count>
      {{ t('bulk.picked', { count }) }}<template v-if="props.net"> · <Money :amount="props.net.amount" :currency="props.baseCurrency" :decimals="0" signed /></template>
      <span v-if="skippedNote" class="font-normal text-muted-foreground" data-tx-bulk-skipped> · {{ skippedNote }}</span>
    </p>
    <template v-if="!purchasesOnly">
    <Button variant="outline" size="sm" :class="DESK_BUTTON" @click="pick('category')"><Tag />{{ t('bulk.category') }}</Button>
    <Button variant="outline" size="sm" :class="DESK_BUTTON" :disabled="Boolean(cantMove)" :title="cantMove || undefined" @click="pick('store')">
      <CreditCard />{{ t('bulk.store') }}
    </Button>
    <Button variant="outline" size="sm" :class="DESK_BUTTON" data-tx-bulk-date @click="dateOpen = true"><Calendar />{{ t('bulk.date') }}</Button>
    <Button variant="outline" size="sm" :class="DESK_BUTTON" :disabled="own < 2" :loading="link.isPending.value" @click="link.mutate(ids())">
      <Link />{{ t('bulk.link') }}
    </Button>
    <Button v-if="chains" variant="outline" size="sm" :class="DESK_BUTTON" data-tx-bulk-chain @click="toChain"><Link2 />{{ t('chainAttach.bulk') }}</Button>
    <Button variant="outline" size="sm" :class="DESK_BUTTON" :loading="exportCsv.isPending.value" data-tx-bulk-export @click="exportCsv.mutate(ids())">
      <Download />{{ t('bulk.export') }}
    </Button>
    <Button variant="destructive" size="sm" :class="DESK_SHAPE" :loading="remove.isPending.value" @click="remove.mutate(ids())">
      <Trash2 />{{ t('bulk.delete') }}
    </Button>
    </template>
    <Kbd>Esc</Kbd>
  </div>
  <BulkDateDialog v-model:open="dateOpen" :count="own" :pending="redate.isPending.value" @pick="applyDate" />
  <BulkPickDialog v-model:open="pickOpen" :kind="pickKind" :count="own" :pending="categorize.isPending.value || move.isPending.value" @pick="apply" />
</template>
