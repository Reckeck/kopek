<script setup lang="ts">
import { computed, inject, watch } from 'vue'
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

import { hasPeriod, isTwoWalletKind, type QuickField, type QuickFormState } from '../../lib/quick-form'
import { byUsage, useFrequentCategory } from '@/entities/category'
import { useQuickCurrency } from '../../model/use-quick-currency'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import { useQuickHero } from '../../model/use-quick-hero'
import { useQuickPad } from '../../model/use-quick-pad'
import { QuickItems, QuickItemsChip } from '../quick-items'
import { AccountRefPicker } from '../account-ref-picker'
import { ExchangeParts } from '../exchange-parts'
import { ExchangeSide } from '../exchange-side'
import { ForeignCharge } from '../foreign-charge'
import { FrequentTransfers } from '../frequent-transfers'
import { MoneyInput } from '@/entities/currency'
import { QuickBusinessChip, QuickBusinessNote, QuickIncomeKinds } from '../quick-business'
import { QuickDateChips, QuickExpectedNote } from '../quick-date'
import { TransferSideField } from '../transfer-side'

/**
 * The body of the quick add (boards 533527, 533927, 531451; a phone drops the templates row in a foreign payment, for the keypad): three tabs, the amount (a box on a
 * desktop, the hero on a phone), the wallet plate, the category chips, a row of chips for the day,
 * the note and «Ещё», and on a phone the keypad at the bottom. No field labels but the two sides of a
 * transfer. A transfer between wallets of two different assets is an exchange (boards 462813,
 * 460801): two boxes «отдал» and «получил», each a wallet and an amount, and the deal rate under them;
 * the keypad types the box last touched. It validates
 * nothing itself: it shows what the owner passes in `errors` (after a save was tried, rule 13). The
 * pieces of sibling features come in through slots: `#category`, `#contact` (the «Люди и компании» part of a transfer side's picker, Q77),
 * `#exchange` (what was given and the two asset symbols), `#more` (the last chip of the row) and `#notice`. On a business account
 * (ADR 07) the business line, the income kinds and «Деловая» join in (`quick-business`).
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
/** `parts`: «+ Ещё счёт» of an exchange; `expectedEntries`: «Запланировать» and the like under the calendar (both advanced). */
const props = withDefaults(
  defineProps<{ errors: Partial<Record<QuickField, FieldError | undefined>>; parts?: boolean; expectedEntries?: boolean }>(),
  { parts: true, expectedEntries: true },
)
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
const foreign = inject(QUICK_FOREIGN, undefined)
const { gaveAsset, gotAsset, gaveCurrency, gotCurrencyChips, transferCurrency, transfer, picksAmountCurrency, amountCode, amountPreferred, abroad } =
  useQuickCurrency(form, foreign)
const gaveCaption = (balance: string) => t('quickAdd.side.gave', { balance })
const gotCaption = computed(() => t(form.value.amount && form.value.toAmount ? 'quickAdd.side.gotRated' : 'quickAdd.side.got'))

const hero = useQuickHero(form, foreign, amountCode)
const charged = computed(() => !exchange.value && Boolean(foreign?.foreign.value) && !hero.paidFirst.value)
const itemsShown = computed(() => !exchange.value && Boolean(foreign?.items.shown.value))
const { typing, press, bind, openItems } = useQuickPad({ exchange, charged, items: itemsShown })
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
          :ref="bind('amount')"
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
          :ref="bind('got')"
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
      <ExchangeParts v-if="props.parts" v-model:form="form" :currency="gotAsset?.symbol ?? ''" :show-errors="Boolean(props.errors.toParts)" />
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
      <FormField :error="(hero.paidFirst.value ? props.errors.charged : props.errors.amount) ?? undefined">
        <MoneyInput
          id="quick-amount"
          :ref="bind('amount')"
          v-model:amount="hero.amount.value"
          v-model:currency="hero.code.value"
          keypad
          :size="phone ? 'hero' : 'box'"
          :fixed="!picksAmountCurrency"
          :currencies="transfer ? transferCurrency.only.value : hero.currencies.value"
          :placeholder="hero.placeholder.value"
          :preferred="amountPreferred"
          :kinds="abroad && !hero.paidFirst.value ? ['fiat', 'crypto'] : undefined"
          @focusin="typing = 'amount'"
          @pointerdown="typing = 'amount'"
          :unavailable="transfer ? transferCurrency.reasons.value : undefined"
          :invalid="Boolean(hero.paidFirst.value ? props.errors.charged : props.errors.amount)"
          :aria-label="t('form.sum')"
        />
      </FormField>
      <QuickExpectedNote :expected="form.expected" :kind="form.kind" />
      <QuickBusinessNote :form="form" />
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
      <ForeignCharge v-if="charged" :ref="bind('charged')" v-model:form="form" :error="props.errors.charged ?? undefined" @activate="typing = 'charged'" />
      <QuickItems v-if="itemsShown" :ref="bind('item')" v-model:form="form" :error="props.errors.items ?? undefined" @activate="typing = 'item'" />
      <QuickIncomeKinds v-model:form="form" />
      <slot v-if="hasPeriod(form.kind) && !(phone && (charged || itemsShown))" name="templates" />
      <FormField v-if="!isTwoWalletKind(form.kind)" :error="props.errors.category ?? undefined">
        <slot name="category" :options="options" :invalid="Boolean(props.errors.category)" />
      </FormField>
      <slot name="notice" />
    </template>

    <FormField :error="props.errors.timestamp ?? props.errors.period ?? props.errors.spread ?? undefined">
      <div class="flex flex-wrap gap-2" data-quick-chips>
        <QuickDateChips
          id="quick-date"
          v-model="form.timestamp"
          v-model:expected="form.expected"
          :kind="props.expectedEntries ? form.kind : undefined"
          :invalid="Boolean(props.errors.timestamp)"
        />
        <slot v-if="hasPeriod(form.kind)" name="period" :invalid="Boolean(props.errors.period)" />
        <slot v-if="form.kind === 'topup'" name="split" />
        <QuickBusinessChip v-model:form="form" />
        <slot name="more" />
        <!-- Last, so the place kept for «Как в прошлый раз» leaves no gap. A phone with «Списано» open has no room for it. -->
        <QuickItemsChip v-if="!(phone && charged)" v-model:form="form" @opened="openItems" />
      </div>
    </FormField>
    <!-- Open lines are taller than the sheet: the keypad stays at its bottom and the fields scroll under it. A window
         made short by the system keyboard (a name being typed) lets it go. -->
    <AmountKeypad
      :class="itemsShown && '-mt-2 -mb-4 bg-card pt-2 pb-4 [@media(min-height:40rem)]:sticky [@media(min-height:40rem)]:-bottom-4'"
      :decimal-mark="decimalMark()"
      @digit="press({ kind: 'digit', value: $event })"
      @decimal="press({ kind: 'decimal' })"
      @backspace="press({ kind: 'backspace' })"
      @operator="press({ kind: 'operator', value: $event })"
    />
  </div>
</template>
