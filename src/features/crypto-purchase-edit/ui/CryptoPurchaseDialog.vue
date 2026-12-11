<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CategorySelect } from '@/entities/category'
import { isCardOperation } from '@/entities/crypto-tx'
import { MoneyInput } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { sameData, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type PurchaseField, purchaseChange, purchaseErrors, purchaseFormOf } from '../lib/purchase-form'
import { usePurchaseSave } from '../model/use-purchase-save'

/**
 * What was bought for the coins of one operation: the shop's price in its currency, the shop and the category. It opens
 * on what is known now and writes only what was changed, over the operation: its coins, fee and time stay as they came.
 */
const props = defineProps<{ detail: CryptoOperationDetail }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = usePurchaseSave()
const categories = useCategories(open)
const options = computed(() => categoryOptions(categories.data.value, t, ['daily', 'fixed', 'savings']))
const SHOP_MAX = 200

const form = ref(purchaseFormOf(props.detail))
watch(open, (now) => {
  if (now) form.value = purchaseFormOf(props.detail)
})
const checks = useFormValidation<PurchaseField>(() => purchaseErrors(props.detail, form.value), { resetOn: open })

const described = computed(() => isCardOperation(props.detail.row.id))
/** The category on screen is still the app's guess: said under the field until another one is picked. */
const guessed = computed(() => {
  const purchase = props.detail.purchase
  return Boolean(purchase?.categories_guessed && purchase.categories.length && sameData(purchase.categories, form.value.categories))
})

function submit() {
  const change = purchaseChange(props.detail, form.value)
  if (!change) {
    open.value = false
    return
  }
  save.mutate(change, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="crypto-purchase"
    form-id="crypto-purchase"
    :title="t(props.detail.purchase ? 'cryptoPurchase.form.changeTitle' : 'cryptoPurchase.form.attachTitle')"
    :description="t(described ? 'cryptoPurchase.form.leadCard' : 'cryptoPurchase.form.lead')"
    :pending="save.isPending.value"
    @submit="checks.submit(submit, $event)"
  >
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4" data-crypto-purchase-form>
      <FormField for="crypto-purchase-price" :label="t('cryptoPurchase.form.price')" required :error="checks.error('price')">
        <MoneyInput id="crypto-purchase-price" v-model:amount="form.price" v-model:currency="form.currency" :invalid="Boolean(checks.error('price'))" />
      </FormField>
      <FormField for="crypto-purchase-shop" :label="t('cryptoPurchase.form.shop')">
        <Input id="crypto-purchase-shop" v-model="form.shop" :maxlength="SHOP_MAX" :placeholder="t('cryptoPurchase.form.shopPlaceholder')" />
      </FormField>
      <FormField :label="t('cryptoPurchase.form.category')" :hint="guessed ? t('cryptoPurchase.form.categoryGuessed') : undefined">
        <CategorySelect v-model="form.categories" multiple :options="options" />
      </FormField>
    </div>
  </FormDialog>
</template>
