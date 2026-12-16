<script setup lang="ts">
import { computed, nextTick, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useAttachPending } from '@/features/attachment-edit'
import {
  type QuickField,
  type QuickFormState,
  QuickEditForm,
  QuickForm,
  emptyQuickForm,
  nextInSeries,
  quickAssetCode,
  quickAssetStoreId,
  QUICK_FOREIGN, paidAmount, isForeignPayment, useQuickForeign,
  quickErrors, quickFormToInput,
  isTwoWalletKind,
  QUICK_KEPT_WALLETS,
  quickWalletNodes, quickSaveOf,
  txLinkedRequest,
  useQuickAsset,
  useQuickSave,
  withCashback,
} from '@/features/transaction-create'
import { CategorySelect } from '@/entities/category'
import { toLocalInput } from '@/shared/lib/datetime'
import { useFormValidation } from '@/shared/lib/form'
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { txId } from '@/shared/lib/transactions'
import { quickAddRequest } from '@/shared/lib/quick-add'
import { useIsPhone } from '@/shared/lib/phone'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'

import { rememberStore, startForm, startMore } from '../../lib/quick-add-start'
import { applyMore, emptyQuickMore, moreErrors } from '../../lib/quick-more'
import { useLinkToEvent } from '../../model/use-link-event'
import { useQuickLevel } from '../../model/use-quick-level'
import { useQuickBank } from '../../model/use-quick-bank'
import { useQuickCashback } from '../../model/use-quick-cashback'
import { useQuickEdit } from '../../model/use-quick-edit'
import { useQuickWallets } from '../../model/use-quick-wallets'
import { useMoreProps } from '../../model/use-more-props'
import { type QuickSaveMode, useQuickAddSeries } from '../../model/use-quick-add-series'
import { walletLeft } from '../../lib/overrun'
import { useQuickOverrun } from '../../model/use-quick-overrun'
import { usePeriodRefusal } from '../../model/use-period-refusal'
import { useQuickSplit } from '../../model/use-quick-split'
import { useQuickTitle } from '../../model/use-quick-title'
import { useSimilarExchange } from '../../model/use-similar-exchange'
import { MissingSummary, OverrunAlert, SaveFailedAlert, SimilarAlert } from '../quick-alerts'
import { QuickAddFooter } from '../quick-add-footer'
import { QuickBankNote } from '../quick-bank-note'
import { QuickCashbackChip } from '../quick-cashback'
import { QuickEditActions } from '../quick-edit-actions'
import { QuickContactField } from '../quick-contact-field'
import { QuickExchange } from '../quick-exchange'
import { QuickMoreSheet, QuickNoteField } from '../quick-more'
import { QuickPeriod } from '../quick-period'
import { QuickAskSheet, QuickIncomeSplit } from '../quick-income-split'
import { QuickTemplates } from '../quick-templates'
import { QuickSideContactEditor, QuickSideContacts } from '../quick-side-contacts'
/**
 * `+ Transaction` from anywhere: a sheet on a phone, a dialog on a desktop. A missing field is said under it on save
 * (rule 13). Enter saves, Ctrl Enter starts the next; opened with an operation, it edits it. A purchase on a card with a
 * cashback rule saves with its cashback line as one action (receipt-tax-cashback M2).
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const { tree, walletIds, requestHere } = useQuickWallets()
const form = ref<QuickFormState>(emptyQuickForm())
const more = ref(emptyQuickMore())
const edit = useQuickEdit(form, more, () => (open.value = false))
provide(QUICK_KEPT_WALLETS, edit.keptWallets)
const walletAsset = useQuickAsset(() => quickAssetStoreId(form.value), () => quickAssetCode(form.value))
const walletToAsset = useQuickAsset(() => form.value.toStoreId, () => (isTwoWalletKind(form.value.kind) ? form.value.toAssetCode : ''))
const baseAsset = computed(() => (quickAssetCode(form.value) ? walletAsset.value : edit.asset(walletAsset.value)))
const foreign = useQuickForeign(form, () => baseAsset.value)
provide(QUICK_FOREIGN, foreign) // a payment by its price (card-fx D2) is written in the charge's asset
const asset = computed(() => foreign.chargeAsset.value ?? baseAsset.value)
const toAsset = computed(() => (form.value.toAssetCode ? walletToAsset.value : edit.toAsset(walletToAsset.value)))
const check = useFormValidation<QuickField | 'fee' | 'taxes' | 'withheld'>(
  () => ({ ...quickErrors(form.value, { asset: asset.value, toAsset: toAsset.value }), ...moreErrors(form.value, more.value, asset.value?.symbol ?? '') }),
  { resetOn: () => form.value.kind },
)
const waitingForAsset = ref(false)
const attach = useAttachPending()
const cashback = useQuickCashback(form, asset)
const bank = useQuickBank(form, () => baseAsset.value)
const { level, hiddenMore, hold } = useQuickLevel(form, more, () => Boolean(cashback.rule.value))
const linkToEvent = useLinkToEvent()
const moreProps = useMoreProps(form, asset, (field) => check.error(field))
const overruns = useQuickOverrun(() => ({ kind: form.value.kind, categories: form.value.categories, storeId: form.value.storeId,
  amount: form.value.amount, currency: isForeignPayment(form.value) ? form.value.priceCode.toUpperCase() : (asset.value?.symbol ?? '') }))
const similar = useSimilarExchange(() => ({ ...form.value, exchange: form.value.kind === 'convert', toSymbol: toAsset.value?.symbol ?? '',
  exceptId: edit.base.value ? txId(edit.base.value) : null }))
const shown = computed(() => ({
  ...Object.fromEntries(Object.keys(check.errors.value).map((field) => [field, check.error(field as QuickField)])),
  period: check.error('period') ?? refused.value,
}))
/** One line (board 466320): the category's own limit before the total or a wallets' one. */
const overrun = computed(() => overruns.value.find((item) => item.category) ?? overruns.value[0])
/** What stays on the wallet after the expense, for the limit line (board 466320). */
const left = computed(() => {
  const node = quickWalletNodes(tree.data.value).find((item) => item.store.id === form.value.storeId)
  return node && asset.value ? walletLeft(node.balances, asset.value.symbol, paidAmount(form.value)) : null
})
/** «Изменить операцию» as lines (board 466664), a contact side too (Q77); an exchange keeps the quick form. */
const rows = computed(() => Boolean(edit.base.value) && form.value.kind !== 'convert')
const missing = computed(() => Object.values(shown.value).some(Boolean))
const series = useQuickAddSeries({
  close: () => (open.value = false),
  next: async () => {
    form.value = nextInSeries(form.value)
    more.value = emptyQuickMore()
    hold(false, more.value)
    cashback.reset()
    check.reset()
    split.reset()
    await nextTick()
    document.getElementById('quick-amount')?.focus()
  },
  // Q78: the next link of a chain starts as «Повторить» of the saved one, on its date.
  linked: (tx) => {
    quickAddRequest.value = txLinkedRequest(tx)
    start()
    check.reset()
  },
})
const split = useQuickSplit(form, asset, open)
const save = useQuickSave((tx, ask, booked) => {
  if (ask) split.ask(tx)
  rememberStore(form.value.storeId)
  void attach({ kind: 'tx', id: txId(tx) }, more.value.files)
  if (form.value.kind === 'payment') void linkToEvent(txId(tx), more.value.eventId, form.value.note)
  series.saved(tx, booked, bank.saved())
})
/** A save the core refused for the period or the distribution: said under «За что», not only in the alert. */
const refused = usePeriodRefusal(() => save.error.value ?? edit.error.value, () => form.value.period)
const title = useQuickTitle({ editing: () => Boolean(edit.base.value), inChain: () => Boolean(series.linkTo.value), inRow: () => series.series.value })
useResetAfterClose(open, () => [save.reset(), series.reset(), check.reset(), edit.stop()]) // a closing sheet keeps its title
watch(
  open,
  (isOpen) => {
    if (isOpen) return start()
    quickAddRequest.value = null
    waitingForAsset.value = false
  },
  { immediate: true },
)
watch(walletIds, (ids) => {
  if (open.value && !form.value.storeId && !form.value.fromContactId && !bank.entry.value) form.value.storeId = ids[0] ?? ''
})
function start() {
  form.value = startForm(requestHere(), walletIds.value, toLocalInput(new Date().toISOString()))
  more.value = startMore(quickAddRequest.value)
  hold(Boolean(quickAddRequest.value?.edit), more.value)
  cashback.reset()
  bank.start()
  void edit.start(quickAddRequest.value)
}
const assetsReady = computed(() => Boolean(asset.value) && (form.value.kind !== 'convert' || Boolean(toAsset.value)))
function write() {
  waitingForAsset.value = false
  const input = applyMore(quickFormToInput(form.value, asset.value as AssetRef, toAsset.value), more.value, asset.value as AssetRef, form.value, moreProps.value.context)
  if (edit.base.value) edit.save(input)
  else save.mutate(bank.wrap(withCashback(quickSaveOf(form.value, input, split.payload(input)), level.value.cashback ? cashback.booking.value : null)))
}
watch(assetsReady, (ready) => ready && waitingForAsset.value && write())
function submit(how: QuickSaveMode, event?: Event) {
  if (how === 'link' && !level.value.chain) return
  // An edit is one operation: Ctrl Enter saves it like Enter.
  series.intend(edit.base.value ? 'close' : how)
  check.submit(() => {
    if (!edit.base.value && split.stop()) return
    if (assetsReady.value) write()
    else waitingForAsset.value = true
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" overlay="quick-add" :title="title" size="sheet" plain>
    <form
      id="quick-add-form"
      class="@container m-0 min-w-0"
      novalidate
      @submit.prevent="submit('close', $event)"
      @keydown.ctrl.enter.exact.prevent.stop="submit('next', $event)"
      @keydown.meta.enter.exact.prevent.stop="submit('next', $event)"
      @keydown.ctrl.alt.enter.exact.prevent.stop="submit('link', $event)"
      @keydown.meta.alt.enter.exact.prevent.stop="submit('link', $event)"
    >
      <p v-if="tree.isSuccess.value && !walletIds.length" class="text-sm text-muted-foreground">{{ t('quickAdd.noStores') }}</p>
      <div v-else class="grid grid-cols-[minmax(0,1fr)]" :class="phone ? 'gap-3' : 'gap-4'">
        <SaveFailedAlert v-if="save.isError.value && !refused" :error="save.error.value" @retry="submit('close')" />
        <QuickBankNote v-if="bank.entry.value" :entry="bank.entry.value" :asks="bank.asks.value && !form.storeId" />
        <MissingSummary :shown="missing && !phone" />
        <QuickEditForm v-if="rows" v-model:form="form" v-model:payee="more.payee" :errors="shown" :asset="asset" :linked="edit.linked.value">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" :row-label="t('quickAdd.category')" />
          </template>
          <template #counterparty="{ label }"><QuickContactField id="quick-contact" v-model="form.contactId" :label="label" :placeholder="t('quickAdd.noContact')" /></template>
          <template #contact="side"><QuickSideContacts v-bind="side" /></template>
          <template v-if="level.period" #period="{ invalid }"><QuickPeriod v-model:form="form" :invalid="invalid" :asset="asset" row /></template>
          <template #more>
            <QuickMoreSheet v-model="more" row v-bind="moreProps" :hidden="hiddenMore" />
          </template>
        </QuickEditForm>
        <QuickForm v-else v-model:form="form" :errors="shown" :parts="level.parts" :expected-entries="level.expected && !bank.entry.value">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" />
          </template>
          <template #contact="side"><QuickSideContacts v-bind="side" /></template>
          <template #exchange="side">
            <QuickExchange v-model:form="form" v-bind="side" :losses="level.losses" />
            <SimilarAlert v-if="similar" :tx="similar" @opened="open = false" />
          </template>
          <template v-if="level.period" #period="{ invalid }"><QuickPeriod v-model:form="form" :invalid="invalid" :asset="asset" /></template>
          <template #templates><QuickTemplates v-model:form="form" /></template>
          <template v-if="level.split" #split><QuickIncomeSplit :state="split" :store-id="form.storeId" :amount="form.amount" :currency="asset?.symbol ?? ''" /></template>
          <template #notice>
            <OverrunAlert v-if="overrun" :overrun="overrun" :left="left" :left-currency="asset?.symbol" />
            <QuickCashbackChip v-if="level.cashback && cashback.rule.value" :line="cashback.line.value" :store-id="form.storeId"
              :no-rate="cashback.proposal.value?.no_rate" @change="cashback.edit" />
          </template>
          <template #more>
            <QuickMoreSheet v-model="more" v-bind="moreProps" :hidden="hiddenMore" :note-filled="form.note !== ''">
              <template #note><QuickNoteField v-model="form.note" /></template>
              <template v-if="!isTwoWalletKind(form.kind)" #contact>
                <FormField for="quick-contact" :label="t('quickAdd.contact')"><QuickContactField id="quick-contact" v-model="form.contactId" /></FormField>
              </template>
            </QuickMoreSheet>
          </template>
        </QuickForm>
      </div>
    </form>
    <QuickSideContactEditor v-model:form="form" />

    <template #footer>
      <QuickEditActions v-if="edit.base.value" :tx="edit.base.value" form="quick-add-form" :saving="edit.pending.value || waitingForAsset" @close="open = false" />
      <QuickAddFooter v-else :kind="form.kind" :expected="form.expected?.state" :saving="save.isPending.value || waitingForAsset"
        :failed="save.isError.value" :chain="level.chain" @next="submit('next')" @link="submit('link')" />
    </template>
  </Dialog>
  <QuickAskSheet v-if="split.asked.value" v-bind="split.asked.value" @close="split.asked.value = null" />
</template>
