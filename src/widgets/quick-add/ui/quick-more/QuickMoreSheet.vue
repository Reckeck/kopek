<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Flag, House, Network } from 'lucide-vue-next'

import { PendingAttachments } from '@/features/attachment-edit'
import { DebtSwitch } from '@/features/debt-manage'
import { EDIT_ROW, type QuickKind } from '@/features/transaction-create'
import { useStoreTree } from '@/shared/api/queries'
import { useIsPhone } from '@/shared/lib/phone'
import { CHAIN_LABELS, CHAINS } from '@/shared/lib/chains'
import { formatDateRange } from '@/shared/lib/date-range'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { AmountInput } from '@/shared/ui/amount-input'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type MoreContext, type QuickMore, type QuickMoreField, filledMoreCount, moreFieldsOf } from '../../lib/quick-more'
import type { ReceiptFieldContext } from '../../lib/quick-receipt'
import { useOpenEvents } from '../../model/use-open-events'
import MoreOptionRow from './MoreOptionRow.vue'
import QuickReceiptField from './QuickReceiptField.vue'
import QuickTaxesField from './QuickTaxesField.vue'
import QuickWithheldField from './QuickWithheldField.vue'

/**
 * «More»: the rare fields of the quick form in one panel (a bottom sheet on a phone, a popover by
 * the button on a desktop), so the form itself stays the amount, the wallet, the category and the
 * date. Which fields show depends on the kind; the counterparty comes in the `contact` slot. The
 * trigger is the last, dashed chip of the form's row, naming the first few fields (board 533527).
 */
defineSlots<{ contact?(): unknown; note?(): unknown }>()
/** `row`: the last line of the edit form (board 466664), whose «Кому» is a line of its own. */
/** `noteFilled`: the note (in the `note` slot, owner 27.11: it lives under «Ещё») counts as a filled field. */
/** `context`: what the operation's wallets allow (no fee for cash alone, no property when there is none). */
/** `receipt`: the paid amount, asset, moment and the message of «По чеку» (payments only). */
const props = defineProps<{
  kind: QuickKind
  feeError?: string
  contactSide?: boolean
  row?: boolean
  noteFilled?: boolean
  context?: MoreContext
  receipt?: ReceiptFieldContext
  taxesError?: string
  withheldError?: string
  /** The fields the interface level leaves out (spec app-levels). */
  hidden?: readonly QuickMoreField[]
}>()
const more = defineModel<QuickMore>({ required: true })
const open = ref(false)
const { t, locale } = useI18n()
const tree = useStoreTree()
/** A phone's row holds one short chip (board 531451); a desktop names the first few fields (board 533529). */
const phone = useIsPhone()

const slots = useSlots()
const fields = computed(() =>
  moreFieldsOf(props.kind, props.contactSide, props.context).filter(
    (field) => !(props.row && field === 'payee') && !props.hidden?.includes(field),
  ),
)
/** «Ещё» goes when nothing is left in it: no empty sheet behind a button (D7). */
const hasContent = computed(() => fields.value.length > 0 || Boolean(slots.note) || Boolean(slots.contact))
const ORDER: Array<QuickMoreField | 'contact' | 'note'> = ['note', 'fee', 'receipt', 'taxes', 'withheld', 'files', 'contact', 'payee', 'event', 'property', 'network', 'debt']
const summary = computed(() =>
  ORDER.filter((field) => (field === 'contact' || field === 'note' ? Boolean(slots[field]) : fields.value.includes(field)))
    .slice(0, 3)
    .map((field) => t(`quickAdd.moreName.${field}`))
    .join(', '),
)
/** The dashed chip of the form's row, or the last line of the edit form (`row`). */
const triggerClass = computed(() =>
  props.row ? EDIT_ROW : 'h-9 gap-1.5 rounded-full border-dashed bg-card px-3 text-sm font-normal text-muted-foreground',
)
const filled = computed(() => filledMoreCount(more.value, props.kind, props.contactSide, props.context) + (props.noteFilled ? 1 : 0))
const properties = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => node.store.kind === 'property' && !node.store.archived))
const events = useOpenEvents()
const eventDates = (row: SharedEventSummary) => formatDateRange({ start: row.starts_on, end: row.ends_on }, locale.value) || undefined
const networkOptions = CHAINS.filter((chain) => chain !== 'fiat').map((chain) => ({ value: chain, label: CHAIN_LABELS[chain] }))
const propertyOptions = computed(() => properties.value.map((node) => ({ value: node.store.id, label: node.store.name })))
const eventOptions = computed(() => events.value.map((row) => ({ value: row.id, label: row.title, detail: eventDates(row) })))
/** Whether any of the picked-from-a-list fields shows. */
const pickRows = computed(
  () => (fields.value.includes('event') && events.value.length > 0) || (fields.value.includes('property') && properties.value.length > 0) || fields.value.includes('network'),
)
</script>

<template>
  <AdaptivePanel v-if="hasContent" v-model:open="open" :title="t('quickAdd.moreTitle', { kind: t(`quickAdd.kind.${props.kind}`) })" overlay="quick-more" show-title>
    <template #trigger>
      <Button type="button" :variant="props.row ? 'ghost' : 'outline'" :class="triggerClass" data-quick-more>
        <span v-if="props.row" class="shrink-0 text-body text-muted-foreground">{{ t('quickAdd.moreRow') }}</span>
        <span :class="props.row && ['ml-auto min-w-0 truncate text-right text-body', filled ? 'font-medium text-foreground' : 'text-muted-foreground']">
          {{ props.row ? summary : phone ? t('quickAdd.moreDetails') : t('quickAdd.moreOf', { list: summary }) }}
        </span>
        <Badge v-if="filled" variant="secondary">{{ filled }}</Badge>
        <ChevronRight v-if="props.row" class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
      <div class="grid gap-4">
        <slot name="note" />
        <slot name="contact" />
        <FormField v-if="fields.includes('fee')" for="quick-fee" :label="t('tx.fee')" :error="props.feeError">
          <AmountInput id="quick-fee" v-model="more.fee" :aria-invalid="Boolean(props.feeError) || undefined" :calculator="false" />
        </FormField>
        <QuickReceiptField v-if="fields.includes('receipt') && props.receipt" v-model="more" v-bind="props.receipt" />
        <QuickTaxesField v-if="fields.includes('taxes') && props.receipt" v-model="more" :paid="props.receipt.paid" :symbol="props.receipt.symbol" :error="props.taxesError" />
        <QuickWithheldField
          v-if="fields.includes('withheld') && props.receipt"
          v-model="more"
          :net="props.receipt.paid"
          :symbol="props.receipt.symbol"
          :error="props.withheldError"
        />
        <FormField v-if="fields.includes('payee')" for="quick-payee" :label="props.kind === 'topup' ? t('tx.more.fromWhom') : t('tx.more.toWhom')">
          <Input id="quick-payee" v-model="more.payee" maxlength="120" autocomplete="off" />
        </FormField>
        <div v-if="pickRows" class="grid divide-y divide-border">
          <MoreOptionRow
            v-if="fields.includes('event') && events.length"
            id="quick-event"
            v-model="more.eventId"
            :label="t('tx.field.event')"
            :options="eventOptions"
            :none-label="t('tx.field.noEvent')"
            :icon="Flag"
          />
          <MoreOptionRow
            v-if="fields.includes('property') && properties.length"
            id="quick-property"
            v-model="more.propertyId"
            :label="t('tx.more.propertyLabel')"
            :options="propertyOptions"
            :none-label="t('quickAdd.noProperty')"
            :icon="House"
          />
          <MoreOptionRow
            v-if="fields.includes('network')"
            id="quick-network"
            v-model="more.network"
            :label="t('tx.network')"
            :options="networkOptions"
            :none-label="t('quickAdd.noNetwork')"
            :icon="Network"
          />
        </div>
        <template v-if="fields.includes('network')">
          <FormField for="quick-hash" :label="t('tx.txHash')">
            <Input id="quick-hash" v-model="more.txHash" maxlength="200" autocomplete="off" spellcheck="false" />
          </FormField>
        </template>
        <DebtSwitch v-if="fields.includes('debt')" v-model="more.asDebt" />
        <FormField v-if="fields.includes('files')" :label="t('attachments.title')">
          <PendingAttachments v-model="more.files" />
        </FormField>
      </div>
    <template #footer>
      <Button type="button" @click="open = false">{{ t('actions.close') }}</Button>
    </template>
  </AdaptivePanel>
</template>
