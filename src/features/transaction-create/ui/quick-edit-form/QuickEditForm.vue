<script setup lang="ts">
import { computed, inject, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { byUsage, useFrequentCategory } from '@/entities/category'
import { MoneyInput } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { type CategoryOption, categoryOptions } from '@/shared/lib/categories'
import type { FieldError } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'

import { hasPeriod, quickAssetStoreId, type QuickField, type QuickFormState } from '../../lib/quick-form'
import { useQuickAsset } from '../../model/use-quick-asset'
import { useAmountCurrency } from '../../model/use-amount-currency'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import { useQuickHero } from '../../model/use-quick-hero'
import { QuickItemsChip, QuickItemsRow, QuickItemsWindow } from '../quick-items'
import { AccountRefPicker } from '../account-ref-picker'
import { ForeignCharge } from '../foreign-charge'
import { TransferSideField } from '../transfer-side'
import KindRow from './KindRow.vue'
import TextRow from './TextRow.vue'

/**
 * «Изменить операцию» (boards 466664, 467189): the same operation, every field a line — the amount on
 * top (the hero a tap opens the keyboard of, the box on a desktop), then «Вид», the wallet or the two
 * sides of a transfer, the category, whom, the date and time, the note; the rare fields come in `#more`
 * as the last line. Errors stay under the line (rule 13). A transfer's sides pick a wallet or a person / company
 * (Q77); «Кому» / «От кого» of an expense or an income is the counterparty picker (`#counterparty`), the free-text
 * payee a line under it. An exchange keeps the quick form. `asset` is what the operation is written in (its own while
 * the wallet stays); on cash or an unbound bank account its currency can be changed with the chips (Q71).
 */
defineSlots<{
  category(props: { options: CategoryOption[]; invalid: boolean }): unknown
  /** «Кому» / «От кого» of an expense or an income: the contact picker (Q77, owner 29.11 «кому не селект»). */
  counterparty(props: { label: string }): unknown
  /** «Люди и компании» of a transfer side's picker, as in `QuickForm`. */
  contact(props: { side: 'from' | 'to'; search: string; picked: string; pick: (id: string) => void; close: () => void }): unknown
  more(): unknown
  /** «За что» of an income or an expense, the line under the date (spec redesign-b B3). */
  period(props: { invalid: boolean }): unknown
}>()
const props = defineProps<{
  errors: Partial<Record<QuickField, FieldError | undefined>>
  asset?: AssetRef | null
  /** A part of an income's distribution (spec redesign-b B8): the sum, the kind and the accounts are not edited here. */
  linked?: boolean
}>()
const form = defineModel<QuickFormState>('form', { required: true })
const payee = defineModel<string>('payee', { default: '' })
const { t } = useI18n()
const phone = useIsPhone()

type EditKind = 'payment' | 'topup' | 'transfer'
const kind = computed<EditKind>({
  get: () => (form.value.kind === 'convert' ? 'transfer' : form.value.kind),
  set: (value) => {
    form.value.kind = value
  },
})
const transfer = computed(() => kind.value === 'transfer')
const categories = useCategories()
const GROUPS = { payment: ['daily', 'fixed', 'savings'], topup: ['income', 'savings'] } as const
const usage = useFrequentCategory(() => (form.value.kind === 'topup' ? 'topup' : 'payment')).usage
const options = computed(() =>
  kind.value === 'transfer' ? [] : byUsage(categoryOptions(categories.data.value, t, GROUPS[kind.value]), usage.value),
)
// A category of the other kind does not carry over.
watch(options, (list) => {
  const kept = form.value.categories.filter((key) => list.some((option) => option.value === key))
  if (kept.length !== form.value.categories.length) form.value.categories = kept
})
const walletAsset = useQuickAsset(() => quickAssetStoreId(form.value))
const amountAsset = computed(() => props.asset ?? walletAsset.value)
const assetCode = computed({ get: () => form.value.assetCode, set: (code: string) => (form.value.assetCode = code) })
const chips = useAmountCurrency(() => quickAssetStoreId(form.value), assetCode, () => amountAsset.value?.symbol)
const foreign = inject(QUICK_FOREIGN, undefined)
const itemsWindow = useTemplateRef('itemsWindow')
const abroad = computed(() => !transfer.value && Boolean(foreign?.offered.value))
// The amount's currency button (Q98): cash or an unbound bank account change it, a payment elsewhere may go foreign
// (card-fx D2); otherwise it only shows it.
const picksCurrency = computed(() => !transfer.value && (abroad.value || chips.shown.value))
const amountCode = computed({
  get: () => {
    if (abroad.value && foreign) return foreign.amountCode.value
    return picksCurrency.value ? chips.picked.value : (amountAsset.value?.symbol ?? '')
  },
  set: (code: string) => {
    if (abroad.value && foreign) foreign.amountCode.value = code
    else if (picksCurrency.value) chips.picked.value = code
  },
})
const hero = useQuickHero(form, foreign, amountCode)
const moment = computed({
  get: () => form.value.timestamp,
  set: (value: string | null) => {
    form.value.timestamp = value ?? ''
  },
})
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-2" data-quick-edit>
    <FormField :error="(hero.paidFirst.value ? props.errors.charged : props.errors.amount) ?? undefined">
      <p v-if="props.linked" id="quick-linked" class="text-sm text-muted-foreground" data-quick-linked>{{ t('distribution.error.linkedToIncome') }}</p>
      <fieldset :disabled="props.linked" class="contents" aria-describedby="quick-linked">
      <MoneyInput
        id="quick-amount"
        v-model:amount="hero.amount.value"
        v-model:currency="hero.code.value"
        :size="phone ? 'hero' : 'box'"
        :calculator="false"
        :fixed="!picksCurrency"
        :currencies="hero.currencies.value"
        :placeholder="hero.placeholder.value"
        :preferred="abroad && foreign ? foreign.amountPreferred.value : chips.codes.value"
        :kinds="abroad && !hero.paidFirst.value ? ['fiat', 'crypto'] : undefined"
        :invalid="Boolean(hero.paidFirst.value ? props.errors.charged : props.errors.amount)"
        :aria-label="t('form.sum')"
        data-quick-amount
      />
      </fieldset>
    </FormField>
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border">
      <fieldset :disabled="props.linked" class="grid min-w-0 grid-cols-[minmax(0,1fr)] divide-y divide-border" aria-describedby="quick-linked">
      <KindRow v-model="kind" />
      <template v-if="transfer">
        <TransferSideField id="quick-store" v-model:form="form" side="from" variant="row" :label="t('quickAdd.from')" :error="props.errors.storeId ?? undefined">
          <template #contact="scope"><slot name="contact" side="from" v-bind="scope" /></template>
        </TransferSideField>
        <TransferSideField id="quick-to-store" v-model:form="form" side="to" variant="row" :label="t('quickAdd.to')" :error="props.errors.toStoreId ?? undefined">
          <template #contact="scope"><slot name="contact" side="to" v-bind="scope" /></template>
        </TransferSideField>
      </template>
      </fieldset>
      <FormField v-if="!transfer" :error="props.errors.storeId ?? undefined" class="gap-0">
        <AccountRefPicker
          id="quick-store"
          v-model="form.storeId"
          variant="row"
          :row-label="t('quickAdd.accountRow')"
          :placeholder="t(kind === 'topup' ? 'quickAdd.toWhich' : 'quickAdd.fromWhich')"
          :invalid="Boolean(props.errors.storeId)"
          :topup-on="kind === 'topup' ? form.timestamp : undefined"
        />
      </FormField>
      <div v-if="foreign?.foreign.value && !transfer && !hero.paidFirst.value" class="py-3">
        <ForeignCharge v-model:form="form" :keypad="false" :error="props.errors.charged ?? undefined" />
      </div>
      <FormField v-if="kind === 'payment' && foreign" :error="props.errors.items ?? undefined" class="gap-0" data-quick-edit-items>
        <QuickItemsRow v-if="foreign.items.shown.value" v-model:form="form" variant="row" @open="itemsWindow?.show($event)" />
        <div v-else class="py-3"><QuickItemsChip v-model:form="form" @open="itemsWindow?.show($event)" /></div>
        <QuickItemsWindow ref="itemsWindow" v-model:form="form" :error="props.errors.items ?? undefined" />
      </FormField>
      <FormField v-if="!transfer" :error="props.errors.category ?? undefined" class="gap-0">
        <slot name="category" :options="options" :invalid="Boolean(props.errors.category)" />
      </FormField>
      <template v-if="!transfer">
        <slot name="counterparty" :label="t(kind === 'topup' ? 'quickAdd.fromWhomRow' : 'quickAdd.toWhomRow')" />
        <TextRow
          id="quick-payee"
          v-model="payee"
          :label="t(kind === 'topup' ? 'quickAdd.payerTextRow' : 'quickAdd.payeeTextRow')"
          :placeholder="t('quickAdd.payeeTextHint')"
          :maxlength="120"
        />
      </template>
      <FormField :error="props.errors.timestamp ?? undefined" class="gap-0">
        <DateTimePicker id="quick-date" v-model="moment" mode="datetime" required :row-label="t('quickAdd.dateRow')" :invalid="Boolean(props.errors.timestamp)" />
      </FormField>
      <FormField v-if="hasPeriod(form.kind)" :error="props.errors.period ?? props.errors.spread ?? undefined" class="gap-0">
        <slot name="period" :invalid="Boolean(props.errors.period)" />
      </FormField>
      <TextRow id="quick-note" v-model="form.note" :label="t('quickAdd.note')" :placeholder="t('quickAdd.notePlaceholder')" />
      <slot name="more" />
    </div>
  </div>
</template>
