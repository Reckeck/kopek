<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree, withoutLoyalty } from '@/shared/lib/store-tree'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { PurchaseChoice, PurchasePay } from '../model/use-new-property'

/**
 * «Записать покупку» of a new property with a price (owner Q94): paid from a wallet — the purchase is an exchange of
 * that wallet's money for the thing — or not taken from any wallet (the default): the purchase was earlier, the money
 * is already gone, the value is counted without a debit. Either way the property gets its purchase operation.
 * `disabled` while no price is typed: the choice keeps its place and waits.
 */
const props = defineProps<{ error?: string; disabled?: boolean }>()
const choice = defineModel<PurchaseChoice>({ required: true })
/** The property's currency: a wallet kept in one currency pays in it, so the purchase takes that currency. */
const currency = defineModel<string>('currency', { required: true })
const { t } = useI18n()
const tree = useStoreTree()
/** Live money wallets, sub-accounts too; property holds things, not money. */
const wallets = computed(() =>
  flattenStoreTree(withoutLoyalty(tree.data.value ?? [])).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.kind !== 'property'),
)
const PAYS: PurchasePay[] = ['wallet', 'none']
watch(
  () => choice.value.fromId,
  (id) => {
    const store = wallets.value.find((node) => node.store.id === id)?.store
    const bound = store && typeof store.binding === 'object' && 'asset' in store.binding ? store.binding.asset : null
    const kept = store?.currency || (bound?.chain === 'fiat' ? bound.symbol : '')
    if (kept) currency.value = kept.toLowerCase()
  },
)
function pick(value: unknown) {
  if (value === 'wallet' || value === 'none') choice.value = { ...choice.value, pay: value }
}
</script>

<template>
  <div class="grid gap-3" :class="props.disabled && 'opacity-60'" data-new-property-purchase :data-disabled="props.disabled || undefined">
    <FormField
      for="new-property-purchase-pay"
      :label="t('propertyPurchase.record')"
      :info="choice.pay === 'none' ? t('propertyPurchase.noneInfo') : undefined"
    >
      <ToggleGroup
        id="new-property-purchase-pay"
        type="single"
        variant="outline"
        class="grid w-full grid-cols-2"
        :disabled="props.disabled"
        :model-value="choice.pay"
        @update:model-value="pick"
      >
        <ToggleGroupItem v-for="pay in PAYS" :key="pay" :value="pay" class="min-w-0 px-2" :data-purchase-pay="pay">
          <span class="truncate">{{ t(`propertyPurchase.pay.${pay}`) }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </FormField>
    <FormField v-if="choice.pay === 'wallet' && !props.disabled" for="new-property-purchase-from" :label="t('propertyPurchase.from')" required :error="props.error">
      <StoreNodeSelect
        id="new-property-purchase-from"
        v-model="choice.fromId"
        :nodes="wallets"
        :invalid="Boolean(props.error)"
        class="w-full"
        data-new-property-purchase-from
      />
    </FormField>
  </div>
</template>
