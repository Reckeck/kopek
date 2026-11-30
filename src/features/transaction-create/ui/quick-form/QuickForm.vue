<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories } from '@/shared/api/queries'
import { assetKey } from '@/shared/lib/asset-ref'
import { type CategoryOption, categoryOptions } from '@/shared/lib/categories'
import { decimalMark } from '@/shared/lib/decimal-mark'
import type { FieldError } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { PadKey } from '@/shared/lib/keypad-text'
import { hasPeriod, isTwoWalletKind, quickAssetCode, quickAssetStoreId, quickToAssetCode, type QuickField, type QuickFormState } from '../../lib/quick-form'
import { byUsage, useFrequentCategory } from '@/entities/category'
import { useAmountCurrency } from '../../model/use-amount-currency'
import { useQuickAsset } from '../../model/use-quick-asset'
import { useTransferCurrency } from '../../model/use-transfer-currency'
import { AccountRefPicker } from '../account-ref-picker'
import { ExchangeParts } from '../exchange-parts'
import { ExchangeSide } from '../exchange-side'
import { FrequentTransfers } from '../frequent-transfers'
import { MoneyInput } from '@/entities/currency'
import { QuickDateChips, QuickExpectedNote } from '../quick-date'
import { TransferSideField } from '../transfer-side'

/**
 * The body of the quick add (boards 533527, 533927, 531451): three tabs, the amount (a box on a
 * desktop, the hero on a phone), the wallet plate, the category chips, a row of chips for the day,
 * the note and «Ещё», and on a phone the keypad at the bottom. No field labels but the two sides of a
 * transfer. A transfer between wallets of two different assets is an exchange (boards 462813,
 * 460801): two boxes «отдал» and «получил», each a wallet and an amount, and the deal rate under them;
 * the keypad types the box last touched. It validates
 * nothing itself: it shows what the owner passes in `errors` (after a save was tried, rule 13). The
 * pieces of sibling features come in through slots: `#category`, `#contact` (the «Люди и компании» part of a transfer side's picker, Q77),
 * `#exchange` (what was given and the two asset symbols), `#more` (the last chip of the row) and `#notice`.
 */
defineSlots<{
  category(props: { options: CategoryOption[]; invalid: boolean }): unknown
  contact(props: { side: 'from' | 'to'; search: string; picked: string; pick: (id: string) => void; close: () => void }): unknown
  /** `places`: the got currency's decimals, for a got amount the rate recomputes (Q81). */
  exchange(props: { gave: string; got: string; from: string; to: string; places: number }): unknown
  more(): unknown
  /** «За что» of an income or an expense, a chip after the day (spec redesign-b B3, B4). */
  period(props: { invalid: boolean }): unknown
  /** The templates of the kind as chips above the categories, «Управлять» last (spec redesign-b B14, BQ11). */
  templates?(): unknown
  /** A new income: «Разложить по счетам» by the date (spec redesign-b B9). */
  split?(): unknown
  /** What the save would do, under the categories (the limit line of board 466320). */
  notice?(): unknown
}>()
const props = defineProps<{ errors: Partial<Record<QuickField, FieldError | undefined>> }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const phone = useIsPhone()

const TABS = ['payment', 'topup', 'transfer'] as const
type Tab = (typeof TABS)[number]
const tab = computed<Tab>(() => (form.value.kind === 'convert' ? 'transfer' : form.value.kind))

const categories = useCategories()
const GROUPS = { payment: ['daily', 'fixed', 'savings'], topup: ['income', 'savings'] } as const
const usage = useFrequentCategory(() => (form.value.kind === 'topup' ? 'topup' : 'payment')).usage
/** The categories of the kind, the most used lately first (the chips show the first few). */
const options = computed(() => {
  const kind = form.value.kind
  return kind === 'payment' || kind === 'topup' ? byUsage(categoryOptions(categories.data.value, t, GROUPS[kind]), usage.value) : []
})
const exchange = computed(() => form.value.kind === 'convert')
const gaveAsset = useQuickAsset(() => form.value.storeId, () => form.value.assetCode)
const gotAsset = useQuickAsset(() => form.value.toStoreId, () => quickToAssetCode(form.value))
const amountAsset = useQuickAsset(() => quickAssetStoreId(form.value), () => quickAssetCode(form.value))
// Cash and an unbound bank account hold any fiat (Q3, Q71): their currency is picked with the button in the amount field
// (Q98, Q105 for a transfer); a bound card keeps its one currency static. A currency belongs to the wallet it was chosen on.
const code = (field: 'assetCode' | 'toAssetCode') =>
  computed({ get: () => form.value[field], set: (value: string) => (form.value[field] = value) })
const gaveCurrency = useAmountCurrency(() => form.value.storeId, code('assetCode'))
const gotCurrencyChips = useAmountCurrency(() => form.value.toStoreId, code('toAssetCode'))
const amountCurrency = computed(() => (form.value.kind === 'transfer' && form.value.fromContactId ? gotCurrencyChips : gaveCurrency))
// The amount's own currency button picks the currency of an expense or an income (Q98) and of a transfer (Q105).
const transferCurrency = useTransferCurrency(form, { gave: gaveCurrency, got: gotCurrencyChips }, { gave: gaveAsset, got: gotAsset })
const transfer = computed(() => isTwoWalletKind(form.value.kind))
const picksAmountCurrency = computed(() => (transfer.value ? !transferCurrency.fixed.value : amountCurrency.value.shown.value))
const amountCode = computed({
  get: () => {
    if (transfer.value) return transferCurrency.code.value
    return picksAmountCurrency.value ? amountCurrency.value.picked.value : (amountAsset.value?.symbol ?? '')
  },
  set: (code: string) => {
    if (transfer.value) transferCurrency.code.value = code
    else if (picksAmountCurrency.value) amountCurrency.value.picked.value = code
  },
})
const gaveCaption = (balance: string) => t('quickAdd.side.gave', { balance })
const gotCaption = computed(() => t(form.value.amount && form.value.toAmount ? 'quickAdd.side.gotRated' : 'quickAdd.side.got'))

/** The amount the keypad types: the one amount, or the exchange box last touched. */
type PadTarget = { press: (key: PadKey) => void } | null
const amountField = ref<PadTarget>(null)
const gotField = ref<PadTarget>(null)
const typing = ref<'amount' | 'got'>('amount')
watch(exchange, (isExchange) => {
  if (!isExchange) typing.value = 'amount'
})
function press(key: PadKey) {
  ;(typing.value === 'got' ? gotField.value : amountField.value)?.press(key)
}
// A category of the other kind does not carry over.
watch(options, (list) => {
  const kept = form.value.categories.filter((key) => list.some((option) => option.value === key))
  if (kept.length !== form.value.categories.length) form.value.categories = kept
})
// Two wallets of one asset are a transfer, of two assets an exchange; a contact side is always a transfer.
watch(
  [() => form.value.kind, gaveAsset, gotAsset, () => form.value.fromContactId, () => form.value.toContactId],
  ([kind, gave, got, fromContact, toContact]) => {
    if (!isTwoWalletKind(kind)) return
    if (fromContact || toContact) form.value.kind = 'transfer'
    else if (gave && got) form.value.kind = assetKey(gave) === assetKey(got) ? 'transfer' : 'convert'
  },
)

/** Clicking the lit segment would clear it; a kind always stays picked. */
function pickTab(value: unknown) {
  if (typeof value === 'string' && TABS.includes(value as Tab) && value !== tab.value) form.value.kind = value as Tab
}
</script>

<template>
  <!-- A phone's sheet steps by 12 px so the keypad and the save fit under the fields (board 531451); a desktop by 16. -->
  <div class="grid grid-cols-[minmax(0,1fr)]" :class="phone ? 'gap-3' : 'gap-4'">
    <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" data-quick-kind :model-value="tab" @update:model-value="pickTab">
      <ToggleGroupItem v-for="kind in TABS" :key="kind" :value="kind" class="flex-1" :data-kind="kind">
        {{ t(`quickAdd.kind.${kind}`) }}
      </ToggleGroupItem>
    </ToggleGroup>

    <template v-if="exchange">
      <FormField :error="props.errors.amount ?? props.errors.storeId ?? undefined">
        <ExchangeSide
          ref="amountField"
          v-model:wallet="form.storeId"
          v-model:amount="form.amount"
          store-id="quick-store"
          amount-id="quick-amount"
          :caption="gaveCaption"
          v-model:code="gaveCurrency.picked.value"
          :currency="gaveAsset?.symbol ?? ''"
          :codes="gaveCurrency.shown.value ? gaveCurrency.codes.value : undefined"
          :label="t('form.sum')"
          :active="typing === 'amount'"
          :store-invalid="Boolean(props.errors.storeId)"
          :amount-invalid="Boolean(props.errors.amount)"
          @activate="typing = 'amount'"
        />
      </FormField>
      <FormField :error="props.errors.toAmount ?? props.errors.toStoreId ?? undefined">
        <ExchangeSide
          ref="gotField"
          v-model:wallet="form.toStoreId"
          v-model:amount="form.toAmount"
          store-id="quick-to-store"
          amount-id="quick-got"
          :caption="gotCaption"
          v-model:code="gotCurrencyChips.picked.value"
          :currency="gotAsset?.symbol ?? ''"
          :codes="gotCurrencyChips.shown.value ? gotCurrencyChips.codes.value : undefined"
          :label="t('quickAdd.got')"
          :active="typing === 'got'"
          :store-invalid="Boolean(props.errors.toStoreId)"
          :topup-on="form.timestamp"
          :amount-invalid="Boolean(props.errors.toAmount)"
          @activate="typing = 'got'"
        />
      </FormField>
      <ExchangeParts v-model:form="form" :currency="gotAsset?.symbol ?? ''" :show-errors="Boolean(props.errors.toParts)" />
      <slot
        name="exchange"
        :gave="form.amount"
        :got="form.toAmount"
        :from="gaveAsset?.symbol.toLowerCase() ?? ''"
        :to="gotAsset?.symbol.toLowerCase() ?? ''"
        :places="gotAsset?.chain === 'fiat' ? 2 : 8"
      />
    </template>
    <template v-else>
      <FormField :error="props.errors.amount ?? undefined">
        <MoneyInput
          id="quick-amount"
          ref="amountField"
          v-model:amount="form.amount"
          v-model:currency="amountCode"
          keypad
          :size="phone ? 'hero' : 'box'"
          :fixed="!picksAmountCurrency"
          :currencies="transfer ? transferCurrency.only.value : undefined"
          :preferred="transfer ? transferCurrency.preferred.value : amountCurrency.codes.value"
          :unavailable="transfer ? transferCurrency.reasons.value : undefined"
          :invalid="Boolean(props.errors.amount)"
          :aria-label="t('form.sum')"
        />
      </FormField>
      <QuickExpectedNote :expected="form.expected" :kind="form.kind" />
      <FormField v-if="!isTwoWalletKind(form.kind)" :error="props.errors.storeId ?? undefined">
        <AccountRefPicker
          id="quick-store"
          v-model="form.storeId"
          variant="plate"
          :placeholder="t(form.kind === 'topup' ? 'quickAdd.toWhich' : 'quickAdd.fromWhich')"
          :invalid="Boolean(props.errors.storeId)"
          :topup-on="form.kind === 'topup' ? form.timestamp : undefined"
        />
      </FormField>
      <template v-else>
        <TransferSideField id="quick-store" v-model:form="form" side="from" :label="t('quickAdd.from')" :error="props.errors.storeId ?? undefined">
          <template #contact="scope"><slot name="contact" side="from" v-bind="scope" /></template>
        </TransferSideField>
        <TransferSideField id="quick-to-store" v-model:form="form" side="to" :label="t('quickAdd.to')" :error="props.errors.toStoreId ?? undefined">
          <template #contact="scope"><slot name="contact" side="to" v-bind="scope" /></template>
        </TransferSideField>
        <FrequentTransfers v-model:from="form.storeId" v-model:to="form.toStoreId" />
      </template>
      <slot v-if="hasPeriod(form.kind)" name="templates" />
      <FormField v-if="!isTwoWalletKind(form.kind)" :error="props.errors.category ?? undefined">
        <slot name="category" :options="options" :invalid="Boolean(props.errors.category)" />
      </FormField>
      <slot name="notice" />
    </template>

    <FormField :error="props.errors.timestamp ?? props.errors.period ?? props.errors.spread ?? undefined">
      <div class="flex flex-wrap gap-2" data-quick-chips>
        <QuickDateChips id="quick-date" v-model="form.timestamp" v-model:expected="form.expected" :kind="form.kind" :invalid="Boolean(props.errors.timestamp)" />
        <slot v-if="hasPeriod(form.kind)" name="period" :invalid="Boolean(props.errors.period)" />
        <slot v-if="form.kind === 'topup'" name="split" />
        <slot name="more" />
      </div>
    </FormField>
    <AmountKeypad
      :decimal-mark="decimalMark()"
      @digit="press({ kind: 'digit', value: $event })"
      @decimal="press({ kind: 'decimal' })"
      @backspace="press({ kind: 'backspace' })"
      @operator="press({ kind: 'operator', value: $event })"
    />
  </div>
</template>
