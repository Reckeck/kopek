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
  useQuickAsset,
  useQuickSave,
} from '@/features/transaction-create'
import { CategorySelect } from '@/entities/category'
import { ExchangeFields } from '@/features/currency-convert'
import { useStoreTree } from '@/shared/api/queries'
import { toLocalInput } from '@/shared/lib/datetime'
import { useFormValidation } from '@/shared/lib/form'
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { quickAddRequest } from '@/shared/lib/quick-add'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Kbd } from '@/shared/ui/kbd'

import { txId } from '@/shared/lib/transactions'

import { rememberStore, startForm, startMore } from '../../lib/quick-add-start'
import { applyMore, emptyQuickMore, moreError, quickContactSide } from '../../lib/quick-more'
import { useLinkToEvent } from '../../model/use-link-event'
import { useQuickEdit } from '../../model/use-quick-edit'
import { useMoreContext } from '../../model/use-more-context'
import { useQuickAddSeries } from '../../model/use-quick-add-series'
import { walletLeft } from '../../lib/overrun'
import { useQuickOverrun } from '../../model/use-quick-overrun'
import { MissingSummary, OverrunAlert, SaveFailedAlert } from '../quick-alerts'
import { QuickEditActions } from '../quick-edit-actions'
import { QuickContactField } from '../quick-contact-field'
import { QuickMoreSheet, QuickNoteField } from '../quick-more'

/**
 * `+ Transaction` from anywhere: a bottom sheet on a phone, a dialog on a desktop (`Dialog` is
 * both). Save stays active; a missing field is said under it on save (rule 13). Enter saves and
 * closes, Ctrl Enter saves and starts the next one on the same wallet, category and date.
 * Opened with an operation to edit (`edit` of the request), the same form changes it (board 466664).
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const tree = useStoreTree()
const walletIds = computed(() => quickWalletNodes(tree.data.value).map((node) => node.store.id))

const form = ref<QuickFormState>(emptyQuickForm())
const more = ref(emptyQuickMore())
const edit = useQuickEdit(form, more, () => (open.value = false))
provide(QUICK_KEPT_WALLETS, edit.keptWallets)
const walletAsset = useQuickAsset(() => quickAssetStoreId(form.value), () => quickAssetCode(form.value))
const walletToAsset = useQuickAsset(() => form.value.toStoreId)
const asset = computed(() => edit.asset(walletAsset.value))
const toAsset = computed(() => edit.toAsset(walletToAsset.value))
const check = useFormValidation<QuickField | 'fee'>(() => ({ ...quickErrors(form.value, { asset: asset.value, toAsset: toAsset.value }), fee: moreError(more.value) }), {
  resetOn: () => form.value.kind,
})
/** A save asked before the wallet's asset is known waits for it instead of failing. */
const waitingForAsset = ref(false)
const attach = useAttachPending()
const linkToEvent = useLinkToEvent()
const contactSide = computed(() => quickContactSide(form.value))
const moreContext = useMoreContext(() => [form.value.storeId, form.value.toStoreId])
const overruns = useQuickOverrun(() => ({
  kind: form.value.kind,
  categories: form.value.categories,
  storeId: form.value.storeId,
  amount: form.value.amount,
  currency: asset.value?.symbol ?? '',
}))

/** The messages under the fields: only after a save was tried (rule 13). */
const shown = computed(() =>
  Object.fromEntries(Object.keys(check.errors.value).map((field) => [field, check.error(field as QuickField)])),
)
/** One line (board 466320): the category's own limit before the total or a wallets' one. */
const overrun = computed(() => overruns.value.find((item) => item.category) ?? overruns.value[0])
/** What stays on the wallet after the expense, for the limit line (board 466320). */
const left = computed(() => {
  const node = quickWalletNodes(tree.data.value).find((item) => item.store.id === form.value.storeId)
  return node && asset.value ? walletLeft(node.balances, asset.value.symbol, form.value.amount) : null
})
/** «Изменить операцию» as lines (board 466664); an exchange or a contact side keeps the quick form. */
const rows = computed(() => Boolean(edit.base.value) && form.value.kind !== 'convert' && !form.value.fromContactId && !form.value.toContactId)
/** Whether a save was tried with something missing: the desktop's line at the top (board 1086169). */
const missing = computed(() => Object.values(shown.value).some(Boolean))
/** The key caps of board 533529: outlined, monospaced (as the top bar's «Ctrl K»). */
const KBD = 'h-5.5 rounded-[6px] border border-border-strong bg-card px-1.5 font-mono font-normal'

const series = useQuickAddSeries({
  close: () => (open.value = false),
  next: async () => {
    form.value = nextInSeries(form.value)
    more.value = emptyQuickMore()
    check.reset()
    await nextTick()
    document.getElementById('quick-amount')?.focus()
  },
})
const save = useQuickSave((tx) => {
  rememberStore(form.value.storeId)
  const { files, eventId } = more.value
  const title = form.value.note
  series.saved(tx)
  void attach(txId(tx), files)
  if (form.value.kind === 'payment') void linkToEvent(txId(tx), eventId, title)
})

const title = computed(() =>
  edit.base.value
    ? t('quickAdd.editTitle')
    : series.series.value ? `${t('quickAdd.title')} · ${t('quickAdd.inRow', { n: series.series.value + 1 })}` : t('quickAdd.title'),
)

// Each opening starts fresh; the wallets arriving later still fill an empty wallet field. The closing sheet
// keeps its title, messages and edit actions while it slides away: those are cleared once it is gone.
useResetAfterClose(open, () => {
  save.reset()
  series.reset()
  check.reset()
  edit.stop()
})
watch(
  open,
  (isOpen) => {
    if (!isOpen) {
      quickAddRequest.value = null
      waitingForAsset.value = false
      return
    }
    form.value = startForm(quickAddRequest.value, walletIds.value, toLocalInput(new Date().toISOString()))
    more.value = startMore(quickAddRequest.value)
    void edit.start(quickAddRequest.value)
  },
  { immediate: true },
)
watch(walletIds, (ids) => {
  if (open.value && !form.value.storeId && !form.value.fromContactId) form.value.storeId = ids[0] ?? ''
})

const assetsReady = computed(() => Boolean(asset.value) && (form.value.kind !== 'convert' || Boolean(toAsset.value)))

function write() {
  waitingForAsset.value = false
  const input = applyMore(quickFormToInput(form.value, asset.value as AssetRef, toAsset.value), more.value, asset.value as AssetRef, form.value, moreContext.value)
  if (edit.base.value) edit.save(input)
  else save.mutate(input)
}
watch(assetsReady, (ready) => {
  if (ready && waitingForAsset.value) write()
})

function submit(another: boolean, event?: Event) {
  // An edit is one operation: Ctrl Enter saves it like Enter.
  series.intend(another && !edit.base.value)
  check.submit(() => {
    if (assetsReady.value) write()
    else waitingForAsset.value = true
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" overlay="quick-add" :title="title" size="sheet" plain bare-footer>
    <form
      id="quick-add-form"
      class="@container m-0 min-w-0"
      novalidate
      @submit.prevent="submit(false, $event)"
      @keydown.ctrl.enter.exact.prevent.stop="submit(true, $event)"
      @keydown.meta.enter.exact.prevent.stop="submit(true, $event)"
    >
      <p v-if="tree.isSuccess.value && !walletIds.length" class="text-sm text-muted-foreground">{{ t('quickAdd.noStores') }}</p>
      <div v-else class="grid grid-cols-[minmax(0,1fr)]" :class="phone ? 'gap-3' : 'gap-4'">
        <SaveFailedAlert v-if="save.isError.value" :error="save.error.value" @retry="submit(false)" />
        <MissingSummary :shown="missing && !phone" />
        <QuickEditForm v-if="rows" v-model:form="form" v-model:payee="more.payee" :errors="shown">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" :row-label="t('quickAdd.category')" />
          </template>
          <template #more>
            <QuickMoreSheet v-model="more" row :kind="form.kind" :contact-side="contactSide" :context="moreContext" :fee-error="check.error('fee')">
              <template v-if="!isTwoWalletKind(form.kind)" #contact>
                <FormField for="quick-contact" :label="t('quickAdd.contact')"><QuickContactField id="quick-contact" v-model="form.contactId" /></FormField>
              </template>
            </QuickMoreSheet>
          </template>
        </QuickEditForm>
        <QuickForm v-else v-model:form="form" :errors="shown">
          <template #category="{ options, invalid }">
            <CategorySelect v-model="form.categories" multiple creatable :options="options" :invalid="invalid" />
          </template>
          <template #contact="{ side, id, invalid }">
            <QuickContactField v-if="side === 'from'" :id="id" v-model="form.fromContactId" :invalid="invalid" />
            <QuickContactField v-else :id="id" v-model="form.toContactId" :invalid="invalid" />
          </template>
          <template #exchange="{ gave, got, from, to }">
            <ExchangeFields :gave="gave" :got="got" :from="from" :to="to" />
          </template>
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

    <template #footer>
      <QuickEditActions v-if="edit.base.value" :tx="edit.base.value" form="quick-add-form" :saving="edit.pending.value || waitingForAsset" @close="open = false" />
      <template v-else>
        <p v-if="!phone" class="mr-auto flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground" data-quick-add-keys>
          <Kbd :class="KBD">Enter</Kbd>{{ t('quickAdd.keySave') }} <Kbd :class="KBD">Ctrl Enter</Kbd>{{ t('quickAdd.keySaveMore') }}
        </p>
        <Button
          form="quick-add-form"
          type="submit"
          data-quick-add-submit
          :class="phone ? 'h-11 w-full text-base' : 'h-11 px-4.5 text-base'"
          :loading="save.isPending.value || waitingForAsset"
        >
          {{ save.isError.value ? t('quickAdd.saveAgain') : t(`quickAdd.save.${form.kind}`) }}
        </Button>
      </template>
    </template>
  </Dialog>
</template>
