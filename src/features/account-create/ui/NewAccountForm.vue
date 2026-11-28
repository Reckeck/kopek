<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { CurrencyPicker, currencyName } from '@/entities/currency'
import { fiatRef } from '@/shared/lib/asset-ref'
import { required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { useSettingsStore } from '@/shared/store/settings'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import { createStoreInput, type NewAccountDraft, type NewAccountKindInfo } from '../lib/account-kinds'
import { useNewProperty } from '../model/use-new-property'
import NewPropertyFields from './NewPropertyFields.vue'

/**
 * «Новый счёт — details» (boards 388875, 1024607): the name, how much is there now (0 is fine — a reconcile fixes it
 * later), the currency, the group and whether it counts in «Можно потратить» — the same thing as the everyday group,
 * so the switch moves the account between «Повседневные» and «Накопления». Property and loans start without a sum.
 */
const props = defineProps<{ info: NewAccountKindInfo; pending: boolean }>()
const emit = defineEmits<{ submit: [input: CreateStoreInput] }>()
const { t, locale } = useI18n()
const settings = useSettingsStore()

const draft = ref<NewAccountDraft>({ name: '', amount: '', currency: settings.baseCurrency, purpose: props.info.purpose })
watch(
  () => props.info,
  (info) => (draft.value = { name: '', amount: '', currency: settings.baseCurrency, purpose: info.purpose }),
)
const currencyLabel = computed(() => {
  const name = currencyName(draft.value.currency, locale.value)
  return name.charAt(0).toUpperCase() + name.slice(1)
})
const PURPOSES: Purpose[] = ['everyday', 'savings', 'investment', 'transit']
const purposeOptions = computed(() => PURPOSES.map((value) => ({ value, label: t(`purpose.${value}`), hint: t(`purpose.${value}Hint`) })))
const purpose = computed({
  get: () => draft.value.purpose ?? '',
  set: (value: string) => (draft.value.purpose = value as Purpose),
})
const everyday = computed({
  get: () => draft.value.purpose === 'everyday',
  set: (on) => (draft.value.purpose = on ? 'everyday' : 'savings'),
})

/** Property asks what it is and the facts of its kind (Q75); only the name is required. */
const property = useNewProperty(() => props.info)
const form = useFormValidation(() => ({ name: required(draft.value.name.trim(), 'required'), ...property.errors() }))
function submit(event: Event) {
  form.submit(() => emit('submit', property.withProperty(createStoreInput(props.info, draft.value, fiatRef(draft.value.currency)))), event)
}
const ROW = 'flex min-h-13 w-full items-center justify-between gap-3 text-body'
const LINE = 'border-b border-border'
const ROW_FILL = 'hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent'
</script>

<template>
  <form id="new-account-form" class="grid gap-3" data-new-account-form @submit.prevent="submit">
    <FormField for="new-account-name" :label="t('newAccount.name')" required :error="form.error('name')">
      <Input id="new-account-name" v-model="draft.name" autocomplete="off" :aria-invalid="Boolean(form.error('name')) || undefined" />
    </FormField>
    <NewPropertyFields v-if="property.on.value" v-model="property.draft.value" :error="form.error" />
    <FormField v-if="props.info.opening" for="new-account-amount" :hint="t('newAccount.amountHint')">
      <AmountInput id="new-account-amount" v-model="draft.amount" size="box" placeholder="0" :calculator="false" :aria-label="t('newAccount.amount')">
        <template #suffix>{{ currencySymbol(draft.currency) }}</template>
      </AmountInput>
    </FormField>
    <div class="grid">
      <CurrencyPicker v-if="props.info.opening" v-model="draft.currency" label="" :kinds="['fiat']">
        <template #trigger="{ open }">
          <Button
            type="button"
            variant="ghost"
            :class="[ROW, props.info.purpose && LINE, 'h-auto rounded-none px-0 font-normal', ROW_FILL]"
            data-new-account-currency
            @click="open"
          >
            <span class="text-muted-foreground">{{ t('newAccount.currency') }}</span>
            <span class="ml-auto inline-flex min-w-0 items-center gap-1 font-medium">
              <span class="truncate">{{ currencySymbol(draft.currency) }} {{ currencyLabel }}</span>
              <ChevronRight class="size-4 shrink-0 text-tertiary" />
            </span>
          </Button>
        </template>
      </CurrencyPicker>
      <OptionPicker
        v-if="props.info.purpose"
        v-model="purpose"
        variant="row"
        :class="[ROW, LINE]"
        :label="t('newAccount.group')"
        :title="t('newAccount.group')"
        :options="purposeOptions"
      />
      <SwitchRow
        v-if="props.info.purpose"
        id="new-account-left-today"
        v-model="everyday"
        plain
        :class="ROW"
        label-class="text-body font-medium"
        :label="t('newAccount.leftToday')"
        data-new-account-left-today
      />
    </div>
    <Button type="submit" class="h-11 w-full text-base" :loading="props.pending" data-new-account-save>{{ t('newAccount.create') }}</Button>
  </form>
</template>
