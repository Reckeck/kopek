<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { QuickNote, quickWalletNodes } from '@/features/transaction-create'
import { useStoreTree } from '@/shared/api/queries'
import { fiatRef } from '@/shared/lib/asset-ref'
import { decimalCmp } from '@/shared/lib/decimal'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'

import { returnEffect, walletFor } from '../lib/debt-input'
import type { ContactDebt } from '../model/use-contact-debt'
import { useDebtRecord } from '../model/use-debt-record'

/**
 * «Записать возврат» (phone 849569, desktop 1011171): the whole debt is put in, «Часть» types a part (the rest stays a
 * debt), the wallet the money comes into (or leaves when I pay back), the day and a note, then «Записать возврат». The
 * board's «Олег вернул» needs the person's gender: the title is «Возврат · Олег».
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
const phone = useIsPhone()

const name = computed(() => props.debt.contact.value?.name ?? '')
/** What is owed, signed (they owe me > 0), in the debt's own asset when it is in one, else in the base currency. */
const owed = computed(() => props.debt.single.value?.amount ?? props.debt.netText.value)
const owedSign = computed(() => Number(owed.value))
const asset = computed(() => props.debt.single.value?.asset ?? fiatRef(props.debt.currency.value))
const full = computed(() => owed.value.replace(/^-/, ''))

const amount = ref('')
const storeId = ref('')
const day = ref('')
const note = ref('')
const tree = useStoreTree(open)
const wallets = computed(() => quickWalletNodes(tree.data.value))
watch(open, (now) => {
  if (!now) return
  amount.value = full.value
  storeId.value = ''
  day.value = ''
  note.value = ''
})
// The wallets come after the sheet opens: the first one in the debt's currency is picked once they are there.
watch([open, wallets], () => {
  if (open.value && !storeId.value) storeId.value = walletFor(wallets.value, asset.value.symbol)
})
const whole = computed(() => decimalCmp(amount.value, full.value) === 0)

const form = useFormValidation(() => ({ amount: positiveAmount(amount.value), store: required(storeId.value, 'pickStore') }), { resetOn: open })
const pad = ref<InstanceType<typeof MoneyInput>>()
const record = useDebtRecord(() => (open.value = false))

function submit(event: Event) {
  form.submit(() => {
    record.mutate({
      draft: {
        effect: returnEffect(owedSign.value),
        storeId: storeId.value,
        contactId: props.debt.id.value,
        asset: asset.value,
        amount: amount.value,
        day: day.value,
        note: note.value,
      },
      name: name.value,
    })
  }, event)
}
const PILL = 'h-10 rounded-full px-4 text-sm'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="people-settle" :title="t('peopleScreen.settleSheet.title', { name })">
    <form id="people-settle-form" class="grid gap-3" data-people-settle @submit.prevent="submit">
      <FormField for="people-settle-amount" :error="form.error('amount')">
        <!-- One currency, the wallet's or the debt's: shown static in the amount field (Q105). -->
        <MoneyInput
          id="people-settle-amount"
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
      <div class="flex flex-wrap gap-2" data-settle-mode>
        <Button type="button" size="sm" :class="PILL" :variant="whole ? 'default' : 'outline'" :aria-pressed="whole" data-settle-whole @click="amount = full">
          {{ t('peopleScreen.settleSheet.whole') }}
          <Money :amount="full" :currency="asset.symbol" :decimals="0" />
        </Button>
        <Button type="button" size="sm" :class="[PILL, whole && 'bg-card']" :variant="whole ? 'outline' : 'default'" :aria-pressed="!whole" data-settle-part @click="amount = ''">
          {{ t('peopleScreen.settleSheet.part') }}
        </Button>
      </div>
      <FormField for="people-settle-store" :error="form.error('store')">
        <StoreNodeSelect
          id="people-settle-store"
          v-model="storeId"
          variant="plate"
          :nodes="wallets"
          :invalid="Boolean(form.error('store'))"
          :prefix="t(owedSign < 0 ? 'peopleScreen.settleSheet.fromStore' : 'peopleScreen.settleSheet.toStore')"
          :placeholder="t('eventScreen.purchase.pickWallet')"
        />
      </FormField>
      <div class="flex flex-wrap gap-2" data-settle-chips>
        <DateTimePicker
          :model-value="day"
          chip
          mode="date"
          :placeholder="t('quickAdd.today')"
          class="bg-card font-medium text-foreground"
          @update:model-value="day = $event ?? ''"
        />
        <QuickNote id="people-settle-note" v-model="note" />
      </div>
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
      <Button type="submit" class="h-11 w-full text-base" :loading="record.isPending.value" data-settle-save>{{ t('peopleScreen.recordReturn') }}</Button>
    </form>
  </Dialog>
</template>
