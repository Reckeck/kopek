<script setup lang="ts">
import { until } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { quickWalletNodes, useQuickAsset } from '@/features/transaction-create'
import { useContacts, useStoreTree } from '@/shared/api/queries'
import { fiatRef } from '@/shared/lib/asset-ref'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { useSettingsStore } from '@/shared/store/settings'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { DebtDirection } from '../lib/debt-input'
import { useDebtRecord } from '../model/use-debt-record'
import DebtDue from './DebtDue.vue'
import DebtPerson from './DebtPerson.vue'

/**
 * «Долг» (phone 849307, desktop 1010931): a debt is a transfer to or from a person. «Я дал» / «Я взял», the sum on the
 * keypad (typed on a desktop), the person with what is between you now, the wallet, the day and «Вернуть до…» — the due
 * date that also sets the reminder — then «Записать долг».
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ person?: string }>()
const { t } = useI18n()
const phone = useIsPhone()
const settings = useSettingsStore()

const direction = ref<DebtDirection>('lend')
const amount = ref('')
const contactId = ref('')
const storeId = ref('')
const day = ref('')
const due = ref('')
const tree = useStoreTree(open)
const wallets = computed(() => quickWalletNodes(tree.data.value))
const contacts = useContacts(open)
const walletAsset = useQuickAsset(storeId)
const asset = computed(() => walletAsset.value ?? fiatRef(settings.baseCurrency))

watch(open, (now) => {
  if (!now) return
  direction.value = 'lend'
  amount.value = ''
  contactId.value = props.person ?? ''
  storeId.value = ''
  day.value = ''
  due.value = ''
})

const form = useFormValidation(
  () => ({
    amount: positiveAmount(amount.value),
    contact: required(contactId.value, 'pickContact'),
    store: required(storeId.value, 'pickStore'),
  }),
  { resetOn: open },
)
const pad = ref<InstanceType<typeof MoneyInput>>()
const record = useDebtRecord(() => (open.value = false))

function pickDirection(value: unknown) {
  if (value === 'lend' || value === 'borrow') direction.value = value
}

function submit(event: Event) {
  form.submit(async () => {
    // A wallet just picked may still be loading its currency: wait for it, never book in the fallback (Q63 — a bound
    // card refuses any other asset).
    await until(walletAsset).toBeTruthy({ timeout: 5000 })
    const name = (contacts.data.value ?? []).find((entry) => entry.id === contactId.value)?.name ?? ''
    record.mutate({
      draft: { effect: direction.value, storeId: storeId.value, contactId: contactId.value, asset: asset.value, amount: amount.value, day: day.value },
      name,
      due: due.value || undefined,
    })
  }, event)
}
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="people-debt" :title="t('peopleScreen.debtSheet.title')">
    <form id="people-debt-form" class="grid gap-3" data-people-debt @submit.prevent="submit">
      <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" data-debt-direction :model-value="direction" @update:model-value="pickDirection">
        <ToggleGroupItem value="lend" class="flex-1">{{ t('peopleScreen.debtSheet.lend') }}</ToggleGroupItem>
        <ToggleGroupItem value="borrow" class="flex-1">{{ t('peopleScreen.debtSheet.borrow') }}</ToggleGroupItem>
      </ToggleGroup>
      <FormField for="people-debt-amount" :error="form.error('amount')">
        <!-- One currency, the wallet's or the debt's: shown static in the amount field (Q105). -->
        <MoneyInput
          id="people-debt-amount"
          ref="pad"
          v-model:amount="amount"
          :currency="asset.symbol"
          fixed
          keypad
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('peopleScreen.debtSheet.amount')"
          :class="phone && '[&_input]:text-hero [&_input]:text-center'"
        />
      </FormField>
      <FormField for="people-debt-person" :error="form.error('contact')">
        <DebtPerson id="people-debt-person" v-model="contactId" :invalid="Boolean(form.error('contact'))" :currency="settings.baseCurrency" />
      </FormField>
      <FormField for="people-debt-store" :error="form.error('store')">
        <div class="flex flex-wrap gap-2" data-debt-chips>
          <StoreNodeSelect
            id="people-debt-store"
            v-model="storeId"
            variant="chip"
            :nodes="wallets"
            :invalid="Boolean(form.error('store'))"
            :placeholder="t('quickAdd.store')"
          />
          <DateTimePicker
            :model-value="day"
            chip
            mode="date"
            :placeholder="t('quickAdd.today')"
            class="bg-card font-medium text-foreground"
            data-debt-day
            @update:model-value="day = $event ?? ''"
          />
          <DebtDue v-model="due" />
        </div>
      </FormField>
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('peopleScreen.debtSheet.keys') }}</p>
      <AmountKeypad
        v-if="phone"
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="pad?.press({ kind: 'digit', value: $event })"
        @decimal="pad?.press({ kind: 'decimal' })"
        @backspace="pad?.press({ kind: 'backspace' })"
        @operator="pad?.press({ kind: 'operator', value: $event })"
      />
      <Button type="submit" class="h-11 w-full text-base" :loading="record.isPending.value" data-debt-save>{{ t('peopleScreen.debtSheet.save') }}</Button>
    </form>
  </Dialog>
</template>
