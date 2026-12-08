<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { ContactPicker } from '@/features/contact-select/@x/account-create'
import { LOYALTY_UNITS, useLoyaltyCreate, useLoyaltyInfo } from '@/features/loyalty-edit/@x/account-create'
import { nameTaken } from '@/features/subaccount-create/@x/account-create'
import { useStoreTree } from '@/shared/api/queries'
import { firstError, nonNegativeAmount, required, useFormValidation } from '@/shared/lib/form'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

/**
 * «Бонусы и мили» of «Новый счёт» (accounts-rework W6): a programme, not a money account — its name, what its points
 * are called (made from the name until typed), bonuses, miles or coupons, how many there are now and what one is worth;
 * when some burn and whose programme it is fold away. It is created as a programme, so its page has «Программа».
 */
const emit = defineEmits<{ created: [store: Store] }>()
const { t } = useI18n()
const tree = useStoreTree()
const state = useLoyaltyInfo()

const name = ref('')
const points = ref('')
const contactId = ref('')
/** The points' name follows the programme's until the user types their own. */
const ownSymbol = ref(false)
watch(name, (now) => {
  if (!ownSymbol.value) state.symbol.value = now.trim() ? state.symbolFrom(now) : ''
})
function typeSymbol(value: string | number) {
  ownSymbol.value = true
  state.symbol.value = String(value)
}
function pickUnit(value: unknown) {
  if (typeof value === 'string' && value) state.unit.value = value as LoyaltyUnit
}
const rootNames = computed(() => (tree.data.value ?? []).map((node) => node.store.name))

const form = useFormValidation(() => ({
  ...state.rules(),
  name: firstError(required(name.value.trim()), nameTaken(rootNames.value, name.value) ? t('newLoyalty.nameTaken') : null),
  points: nonNegativeAmount(points.value),
}))
const create = useLoyaltyCreate((store) => emit('created', store))
function save() {
  create.mutate({ name: name.value, contactId: contactId.value, info: state.toInfo(), points: points.value })
}
</script>

<template>
  <form id="new-loyalty-form" class="grid gap-3" data-new-loyalty-form @submit.prevent="form.submit(save, $event)">
    <FormField for="new-loyalty-name" :label="t('newAccount.name')" required :error="form.error('name')">
      <Input
        id="new-loyalty-name"
        v-model="name"
        autocomplete="off"
        :placeholder="t('bonuses.namePlaceholder')"
        :aria-invalid="Boolean(form.error('name')) || undefined"
      />
    </FormField>
    <FormField for="new-loyalty-symbol" :label="t('loyalty.symbol')" required :error="form.error('symbol')" :hint="t('bonuses.symbolHint')">
      <!-- The name of a programme's points, not a listed asset. -->
      <Input
        id="new-loyalty-symbol"
        :model-value="state.symbol.value"
        class="uppercase"
        maxlength="16"
        autocomplete="off"
        spellcheck="false"
        :aria-invalid="Boolean(form.error('symbol')) || undefined"
        data-picker-ok
        @update:model-value="typeSymbol"
      />
    </FormField>
    <FormField for="new-loyalty-unit" :label="t('bonuses.unit')">
      <ToggleGroup
        id="new-loyalty-unit"
        type="single"
        variant="outline"
        class="grid w-full grid-cols-3"
        :model-value="state.unit.value"
        @update:model-value="pickUnit"
      >
        <ToggleGroupItem v-for="unit in LOYALTY_UNITS" :key="unit" :value="unit" class="min-h-11 min-w-0 px-2 text-sm" :data-loyalty-unit="unit">
          {{ t(`loyaltyUnit.${unit}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
    </FormField>
    <FormField for="new-loyalty-points" :label="t('newLoyalty.points')" :hint="t('newLoyalty.pointsHint')" :error="form.error('points')">
      <AmountInput id="new-loyalty-points" v-model="points" :calculator="false" placeholder="0" />
    </FormField>
    <FormField for="new-loyalty-value" :label="t('newLoyalty.worth')" required :hint="t('newLoyalty.worthHint')" :error="form.error('value')">
      <MoneyInput
        id="new-loyalty-value"
        v-model:amount="state.value.value"
        v-model:currency="state.currency.value"
        :decimals="4"
        :calculator="false"
        :kinds="['fiat']"
        :invalid="Boolean(form.error('value'))"
        :aria-label="t('newLoyalty.worth')"
      />
    </FormField>
    <AdvancedFields data-new-loyalty-more>
      <div class="grid gap-3">
        <FormField for="new-loyalty-expires" :label="t('newLoyalty.expires')" :hint="t('newLoyalty.expiresHint')">
          <DateTimePicker id="new-loyalty-expires" v-model="state.expiresAt.value" />
        </FormField>
        <FormField for="new-loyalty-contact" :label="t('newLoyalty.owner')" :hint="t('newLoyalty.ownerHint')">
          <ContactPicker id="new-loyalty-contact" v-model="contactId" />
        </FormField>
      </div>
    </AdvancedFields>
    <Button type="submit" class="h-11 w-full text-base" :loading="create.isPending.value" data-new-account-save>{{ t('newAccount.create') }}</Button>
  </form>
</template>
