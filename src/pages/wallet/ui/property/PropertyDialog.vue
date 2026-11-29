<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { emptyPropertyDraft, type PropertyDraft, PropertyFields, propertyDraftOf, propertyErrors, propertyInfoOf } from '@/entities/store'
import { openEntity } from '@/shared/lib/entity-link'
import { integerInRange, nonNegativeAmount, useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'
import { FormDialog } from '@/shared/ui/form-dialog'

import { propertyUpdateInput, usePropertyUpdate } from '../../model/use-property-edit'
import SettingsRow from '../settings/SettingsRow.vue'

/**
 * «Объект — Изменить» (owner Q75): the property's kind and every fact of it, the same fields as «Новый счёт ›
 * Имущество»; all optional. A purchase recorded as an operation (Q94, `purchaseTx`) is changed in its card: the
 * price and date give way to «Покупка записана операцией — изменить ›»; an older property without one keeps them.
 */
const props = defineProps<{ store: Store; purchaseTx?: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()
const update = usePropertyUpdate()

const draft = ref<PropertyDraft>(emptyPropertyDraft(settings.baseCurrency))
watch(open, (now) => {
  if (now) draft.value = propertyDraftOf(props.store.property, settings.baseCurrency)
})
const form = useFormValidation(() => propertyErrors(draft.value, { amount: nonNegativeAmount, whole: integerInRange }), { resetOn: open })

function save() {
  const property = propertyInfoOf(draft.value, props.store.property)
  update.mutate(propertyUpdateInput(props.store, property), { onSuccess: () => (open.value = false) })
}
function openPurchase() {
  if (!props.purchaseTx) return
  open.value = false
  openEntity({ kind: 'tx', id: props.purchaseTx })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="property-edit"
    form-id="property-edit"
    :title="t('propertyCard.title')"
    :pending="update.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <PropertyFields
      v-model="draft"
      id-prefix="property-edit"
      :error="form.error"
      :purchase-recorded="Boolean(props.purchaseTx)"
      :rent-locked="Boolean(props.purchaseTx) && !draft.rented"
    >
      <template #purchase>
        <SettingsRow
          :label="t('propertyPurchase.recorded')"
          :value="t('propertyPurchase.change')"
          class="border-b border-border"
          data-property-edit-purchase
          @click="openPurchase"
        />
      </template>
      <template #currency>
        <CurrencyPicker id="property-edit-currency" v-model="draft.currency" :label="t('newAccount.currency')" :kinds="['fiat']" />
      </template>
    </PropertyFields>
  </FormDialog>
</template>
