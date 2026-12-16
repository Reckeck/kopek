<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { PendingAttachments, type PendingAttachment } from '@/features/attachment-edit/@x/utility-edit'
import { ContactPicker } from '@/features/contact-select/@x/utility-edit'
import { MoneyInput } from '@/entities/currency'
import { ComboStoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree, withoutLoyalty } from '@/shared/lib/store-tree'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { localDay } from '@/shared/lib/datetime'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import { contractEndDefault, depositSettledDefault, hasDeposit, type RentTermsDraft, type RentTermsField } from '../../lib/rent-terms'
import { REMIND_DAYS_CHOICES } from '../../utility-edit.constants'

/**
 * The rent of a rented home, asked once (owner 07.12): the rent a month in its own currency — the chip in the sum is
 * the only place the currency is chosen — its day, the deposit (same currency, the fixed chip), the contract term and
 * its reminder (only once the term has an end), who is paid, the wallet it is paid from, and under «Адрес и площадь»
 * the two facts of the home. A rent that is not saved yet also takes the pages of its contract (`v-model:pages`); a
 * saved one has them on its card. Under a typed deposit, «Залог уже внесён»: the first payment then goes without it; with
 * `autoSettle` (a new home) it follows «Договор с» — on for a contract that began before today — until switched by
 * hand. The create form and the edit dialog draw this same block, so no fact has a second field.
 */
const props = withDefaults(defineProps<{ idPrefix?: string; error: (field: RentTermsField) => string | undefined; autoSettle?: boolean }>(), {
  idPrefix: 'rent',
  autoSettle: false,
})
const draft = defineModel<RentTermsDraft>({ required: true })
const pages = defineModel<PendingAttachment[]>('pages')
const { t } = useI18n()

const id = (name: string) => `${props.idPrefix}-${name}`
const tree = useStoreTree()
/** Live money wallets, sub-accounts too; a property holds things, not money. */
const wallets = computed(() =>
  flattenStoreTree(withoutLoyalty(tree.data.value ?? [])).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.kind !== 'property'),
)
const remindOptions = computed(() => REMIND_DAYS_CHOICES.map((days) => ({ value: String(days), label: t('rentContract.daysBefore', { count: days }) })))
let settledByHand = false
const settled = computed({
  get: () => draft.value.depositSettled,
  set: (on: boolean) => {
    settledByHand = true
    draft.value.depositSettled = on
  },
})
// The usual term is a year: picking the start offers the end while it is still empty.
watch(
  () => draft.value.contractFrom,
  (from) => {
    if (from && !draft.value.contractTo) draft.value.contractTo = contractEndDefault(from)
    if (props.autoSettle && !settledByHand) draft.value.depositSettled = depositSettledDefault(from, localDay())
  },
)
</script>

<template>
  <div class="grid gap-3" data-rent-terms>
    <FormField :for="id('rent')" :label="t('propertyRent.amount')" required :error="props.error('rentAmount')">
      <MoneyInput
        :id="id('rent')"
        v-model:amount="draft.amount"
        v-model:currency="draft.currency"
        placeholder="0"
        :kinds="['fiat']"
        :invalid="Boolean(props.error('rentAmount'))"
        data-rent-terms-amount
      />
    </FormField>
    <div class="grid grid-cols-2 gap-3">
      <FormField :for="id('rent-day')" :label="t('propertyRent.dueDay')" required :error="props.error('rentDueDay')">
        <DayOfMonthPicker field :id="id('rent-day')" v-model="draft.dueDay" :title="t('propertyRent.dueDay')" :invalid="Boolean(props.error('rentDueDay'))" />
      </FormField>
      <FormField :for="id('deposit')" :label="t('propertyRent.deposit')" :error="props.error('rentDeposit')">
        <MoneyInput :id="id('deposit')" v-model:amount="draft.deposit" :currency="draft.currency" fixed placeholder="0" :invalid="Boolean(props.error('rentDeposit'))" />
      </FormField>
    </div>
    <SwitchRow
      v-if="hasDeposit(draft)"
      :id="id('deposit-settled')"
      v-model="settled"
      :label="t('rentTerms.depositSettled')"
      :hint="t('rentTerms.depositSettledHint')"
      data-rent-deposit-settled
    />
    <div class="grid grid-cols-2 gap-3">
      <FormField :for="id('contract-from')" :label="t('rentContract.from')">
        <DateTimePicker :id="id('contract-from')" v-model="draft.contractFrom" mode="date" :placeholder="t('rentContract.notSet')" />
      </FormField>
      <FormField :for="id('contract-to')" :label="t('rentContract.to')" :error="props.error('rentContractTo')">
        <DateTimePicker
          :id="id('contract-to')"
          v-model="draft.contractTo"
          mode="date"
          :placeholder="t('rentContract.notSet')"
          :invalid="Boolean(props.error('rentContractTo'))"
        />
      </FormField>
    </div>
    <FormField v-if="pages" :label="t('rentContract.pages')" :hint="t('rentContract.pagesHint')" data-rent-pages>
      <PendingAttachments v-model="pages" pages />
    </FormField>
    <!-- A reminder needs an end to count from: without «Договор до» the row would change nothing. -->
    <FormField v-if="draft.contractTo" :for="id('remind')" :label="t('rentContract.remind')" :info="t('rentContract.remindInfo')">
      <OptionPicker :id="id('remind')" v-model="draft.remindDays" :title="t('rentContract.remind')" :options="remindOptions" />
    </FormField>
    <FormField :for="id('company')" :label="t('rentTerms.payTo')" :info="t('propertyRent.companyInfo')">
      <ContactPicker :id="id('company')" v-model="draft.contactId" />
    </FormField>
    <FormField :for="id('pay-from')" :label="t('rentTerms.payFrom')">
      <ComboStoreNodeSelect
        :id="id('pay-from')"
        v-model="draft.storeId"
        :nodes="wallets"
        :empty-label="t('utilities.anyStore')"
        :placeholder="t('utilities.anyStore')"
      />
    </FormField>
    <AdvancedFields :label="t('rentTerms.homeFacts')" :default-open="Boolean(draft.address || draft.area)" data-rent-terms-home>
      <div class="grid gap-3">
        <FormField :for="id('address')" :label="t('property.address')">
          <Input :id="id('address')" v-model="draft.address" autocomplete="off" :placeholder="t('propertyForm.addressPlaceholder')" />
        </FormField>
        <FormField :for="id('area')" :label="t('property.area')" :error="props.error('rentArea')">
          <Input :id="id('area')" v-model="draft.area" inputmode="decimal" autocomplete="off" />
        </FormField>
      </div>
    </AdvancedFields>
  </div>
</template>
