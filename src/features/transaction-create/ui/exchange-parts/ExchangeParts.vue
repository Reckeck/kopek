<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'

import { emptyPart, firstPartAmount, partErrors } from '../../lib/exchange-parts'
import type { QuickFormState } from '../../lib/quick-form'
import { AccountRefPicker } from '../account-ref-picker'

/**
 * Q125 (owner, 30.11): «Получено» on several wallets in one exchange — «+ Ещё счёт» adds a row (a wallet and its sum,
 * in the received currency); the first wallet, picked in the box above, keeps what the rows leave of the total, said
 * in the line under them. No rows: the form looks as before. The rows' messages show once a save was tried (rule 13).
 */
const props = defineProps<{ currency: string; showErrors: boolean }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()

const errors = computed(() => partErrors(form.value, form.value.toParts))
const rest = computed(() => firstPartAmount(form.value.toAmount || '0', form.value.toParts))
const shownError = (error: string | null) => (props.showErrors ? (error ?? undefined) : undefined)

function add() {
  form.value.toParts = [...form.value.toParts, emptyPart()]
}
function remove(index: number) {
  form.value.toParts = form.value.toParts.filter((_part, at) => at !== index)
}
</script>

<template>
  <div class="grid gap-2" data-exchange-parts data-tour="exchange-parts">
    <div
      v-for="(part, index) in form.toParts"
      :key="index"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 @md:grid-cols-[minmax(0,1fr)_9rem_auto]"
      data-exchange-part
    >
      <FormField class="col-span-2 min-w-0 @md:col-span-1" :error="shownError(errors.rows[index]?.storeId)">
        <AccountRefPicker
          :id="`quick-part-store-${index}`"
          v-model="part.storeId"
          variant="field"
          :placeholder="t('exchangeParts.wallet')"
          :topup-on="form.timestamp"
          :currency="props.currency"
          :invalid="props.showErrors && Boolean(errors.rows[index]?.storeId)"
        />
      </FormField>
      <FormField class="min-w-0" :error="shownError(errors.rows[index]?.amount)">
        <MoneyInput
          :id="`quick-part-amount-${index}`"
          v-model:amount="part.amount"
          :currency="props.currency"
          fixed
          :invalid="props.showErrors && Boolean(errors.rows[index]?.amount)"
          :aria-label="t('exchangeParts.amount')"
        />
      </FormField>
      <Button type="button" variant="ghost" size="icon" :aria-label="t('exchangeParts.remove')" data-exchange-part-remove @click="remove(index)">
        <X />
      </Button>
    </div>
    <div class="flex min-h-8 flex-wrap items-center justify-between gap-x-3 text-sm">
      <Button type="button" variant="ghost" size="sm" class="-ml-3" data-exchange-part-add @click="add">
        <Plus />{{ t('exchangeParts.add') }}
      </Button>
      <span v-if="form.toParts.length && rest !== null" class="text-muted-foreground" data-exchange-part-rest>
        {{ t('exchangeParts.rest') }} <Money :amount="rest" :currency="props.currency" />
      </span>
    </div>
    <p v-if="shownError(errors.rest)" class="text-sm text-destructive" data-exchange-part-error>{{ errors.rest }}</p>
  </div>
</template>
