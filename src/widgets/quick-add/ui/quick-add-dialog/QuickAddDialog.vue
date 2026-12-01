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
  quickErrors,
  quickFormToInput,
  isTwoWalletKind,
  QUICK_KEPT_WALLETS,
  quickWalletNodes,
  quickSaveOf,
  txLinkedRequest,
  useQuickAsset,
  useQuickSave,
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
import { applyMore, emptyQuickMore, moreError, quickContactSide } from '../../lib/quick-more'
import { useLinkToEvent } from '../../model/use-link-event'
import { useQuickEdit } from '../../model/use-quick-edit'
import { useQuickWallets } from '../../model/use-quick-wallets'
import { useMoreContext } from '../../model/use-more-context'
import { type QuickSaveMode, useQuickAddSeries } from '../../model/use-quick-add-series'
import { walletLeft } from '../../lib/overrun'
import { useQuickOverrun } from '../../model/use-quick-overrun'
import { usePeriodRefusal } from '../../model/use-period-refusal'
import { useQuickSplit } from '../../model/use-quick-split'
import { useQuickTitle } from '../../model/use-quick-title'
import { useSimilarExchange } from '../../model/use-similar-exchange'
import { MissingSummary, OverrunAlert, SaveFailedAlert, SimilarAlert } from '../quick-alerts'
import { QuickAddFooter } from '../quick-add-footer'
import { QuickEditActions } from '../quick-edit-actions'
import { QuickContactField } from '../quick-contact-field'
import { QuickExchange } from '../quick-exchange'
import { QuickMoreSheet, QuickNoteField } from '../quick-more'
import { QuickPeriod } from '../quick-period'
import { QuickAskSheet, QuickIncomeSplit } from '../quick-income-split'
import { QuickTemplates } from '../quick-templates'
import { QuickSideContactEditor, QuickSideContacts } from '../quick-side-contacts'

/**
 * `+ Transaction` from anywhere: a bottom sheet on a phone, a dialog on a desktop (`Dialog` is
 * both). Save stays active; a missing field is said under it on save (rule 13). Enter saves and
 * closes, Ctrl Enter saves and starts the next one on the same wallet, category and date.
 * Opened with an operation to edit (`edit` of the request), the same form changes it (board 466664).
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
const asset = computed(() => (quickAssetCode(form.value) ? walletAsset.value : edit.asset(walletAsset.value)))
const toAsset = computed(() => (form.value.toAssetCode ? walletToAsset.value : edit.toAsset(walletToAsset.value)))
const check = useFormValidation<QuickField | 'fee'>(() => ({ ...quickErrors(form.value, { asset: asset.value, toAsset: toAsset.value }), fee: moreError(more.value) }), {
  resetOn: () => form.value.kind,
})
/** A save asked before the wallet's asset is known waits for it instead of failing. */
const waitingForAsset = ref(false)
const attach = useAttachPending()
const linkToEvent = useLinkToEvent()
const contactSide = computed(() => quickContactSide(form.value))
const moreContext = useMoreContext(() => [form.value.storeId, form.value.toStoreId])
const overruns = useQuickOverrun(() => ({ kind: form.value.kind, categories: form.value.categories, storeId: form.value.storeId,
  amount: form.value.amount, currency: asset.value?.symbol ?? '' }))

/** Q124: the day already has an exchange like this one (a «Повторить» saved as new instead of an edit). */
const similar = useSimilarExchange(() => ({ ...form.value, exchange: form.value.kind === 'convert', toSymbol: toAsset.value?.symbol ?? '',
  exceptId: edit.base.value ? txId(edit.base.value) : null }))
/** The messages under the fields: only after a save was tried (rule 13). */
const shown = computed(() => ({
  ...Object.fromEntries(Object.keys(check.errors.value).map((field) => [field, check.error(field as QuickField)])),
  period: check.error('period') ?? refused.value,
}))
/** One line (board 466320): the category's own limit before the total or a wallets' one. */
const overrun = computed(() => overruns.value.find((item) => item.category) ?? overruns.value[0])
/** What stays on the wallet after the expense, for the limit line (board 466320). */
const left = computed(() => {
  const node = quickWalletNodes(tree.data.value).find((item) => item.store.id === form.value.storeId)
  return node && asset.value ? walletLeft(node.balances, asset.value.symbol, form.value.amount) : null
})
/** «Изменить операцию» as lines (board 466664), a contact side too (Q77); an exchange keeps the quick form. */
const rows = computed(() => Boolean(edit.base.value) && form.value.kind !== 'convert')
/** Whether a save was tried with something missing: the desktop's line at the top (board 1086169). */
const missing = computed(() => Object.values(shown.value).some(Boolean))

const series = useQuickAddSeries({
  close: () => (open.value = false),
  next: async () => {
    form.value = nextInSeries(form.value)
    more.value = emptyQuickMore()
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
const save = useQuickSave((tx, ask) => {
  if (ask) split.ask(tx)
  rememberStore(form.value.storeId)
  void attach(txId(tx), more.value.files)
  if (form.value.kind === 'payment') void linkToEvent(txId(tx), more.value.eventId, form.value.note)
  series.saved(tx)
})
/** A save the core refused for the period or the distribution: said under «За что», not only in the alert. */
const refused = usePeriodRefusal(() => save.error.value ?? edit.error.value, () => form.value.period)

const title = useQuickTitle({ editing: () => Boolean(edit.base.value), inChain: () => Boolean(series.linkTo.value), inRow: () => series.series.value })

// Each opening starts fresh; the wallets arriving later still fill an empty wallet field. The closing sheet
// keeps its title, messages and edit actions while it slides away: those are cleared once it is gone.
useResetAfterClose(open, () => [save.reset(), series.reset(), check.reset(), edit.stop()])
watch(
  open,
  (isOpen) => {
    if (!isOpen) {
      quickAddRequest.value = null
      waitingForAsset.value = false
      return
    }
    start()
  },
  { immediate: true },
)
watch(walletIds, (ids) => {
  if (open.value && !form.value.storeId && !form.value.fromContactId) form.value.storeId = ids[0] ?? ''
})
function start() {
  form.value = startForm(requestHere(), walletIds.value, toLocalInput(new Date().toISOString()))
  more.value = startMore(quickAddRequest.value)
  void edit.start(quickAddRequest.value)
}

const assetsReady = computed(() => Boolean(asset.value) && (form.value.kind !== 'convert' || Boolean(toAsset.value)))

function write() {
  waitingForAsset.value = false
  const input = applyMore(quickFormToInput(form.value, asset.value as AssetRef, toAsset.value), more.value, asset.value as AssetRef, form.value, moreContext.value)
  if (edit.base.value) edit.save(input)
  else save.mutate(quickSaveOf(form.value, input, split.payload(input)))
}
watch(assetsReady, (ready) => ready && waitingForAsset.value && write())

function submit(how: QuickSaveMode, event?: Event) {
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
        <MissingSummary :shown="missing && !phone" />
        <QuickEditForm v-if="rows" v-model:form="form" v-model:payee="more.payee" :errors="shown" :asset="asset" :linked="edit.linked.value">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" :row-label="t('quickAdd.category')" />
          </template>
          <template #counterparty="{ label }"><QuickContactField id="quick-contact" v-model="form.contactId" :label="label" :placeholder="t('quickAdd.noContact')" /></template>
          <template #contact="side"><QuickSideContacts v-bind="side" /></template>
          <template #period="{ invalid }"><QuickPeriod v-model:form="form" :invalid="invalid" :asset="asset" row /></template>
          <template #more>
            <QuickMoreSheet v-model="more" row :kind="form.kind" :contact-side="contactSide" :context="moreContext" :fee-error="check.error('fee')" />
          </template>
        </QuickEditForm>
        <QuickForm v-else v-model:form="form" :errors="shown">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" />
          </template>
          <template #contact="side"><QuickSideContacts v-bind="side" /></template>
          <template #exchange="side">
            <QuickExchange v-model:form="form" v-bind="side" />
            <SimilarAlert v-if="similar" :tx="similar" @opened="open = false" />
          </template>
          <template #period="{ invalid }"><QuickPeriod v-model:form="form" :invalid="invalid" :asset="asset" /></template>
          <template #templates><QuickTemplates v-model:form="form" /></template>
          <template #split><QuickIncomeSplit :state="split" :store-id="form.storeId" :amount="form.amount" :currency="asset?.symbol ?? ''" /></template>
          <template #notice>
            <OverrunAlert v-if="overrun" :overrun="overrun" :left="left" :left-currency="asset?.symbol" />
          </template>
          <template #more>
            <QuickMoreSheet v-model="more" :kind="form.kind" :contact-side="contactSide" :context="moreContext" :fee-error="check.error('fee')" :note-filled="form.note !== ''">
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
        :failed="save.isError.value" @next="submit('next')" @link="submit('link')" />
    </template>
  </Dialog>
  <QuickAskSheet v-if="split.asked.value" v-bind="split.asked.value" @close="split.asked.value = null" />
</template>
