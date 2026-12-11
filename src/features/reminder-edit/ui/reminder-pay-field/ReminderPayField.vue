<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { FormField } from '@/shared/ui/form-field'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'
import { StoreNodeSelect } from '@/entities/store'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { categoryLabel } from '@/shared/lib/categories'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree, withoutLoyalty } from '@/shared/lib/store-tree'

/** Categories a reminder pays: what is spent, not income or service. */
const PAY_GROUPS: CategoryGroup[] = ['fixed', 'daily', 'savings']

/**
 * `Button in the reminder` (Auto-2 · 10): `Pay "Apartment › Utilities"` opens the
 * payment form filled with this category and wallet. `null` — no button.
 */
const pay = defineModel<ReminderPay | null>({ required: true })
/** The sheet's rows (board 483316): a row each instead of labelled fields. */
const props = defineProps<{ rows?: boolean }>()

const { t } = useI18n()
const categories = useCategories()
const tree = useStoreTree()

const nodes = computed(() => withoutLoyalty(tree.data.value ?? []))
/** Every live wallet, sub-accounts too. */
const pickable = computed(() => flattenStoreTree(nodes.value).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const storeName = computed(() => {
  const id = pay.value?.store_id
  return id ? flattenStoreTree(nodes.value).find((node) => node.store.id === id)?.store.name : undefined
})

const options = computed<PickerOption[]>(() => [
  { value: '', label: t('reminder.payNone') },
  ...PAY_GROUPS.flatMap((group) =>
    (categories.data.value ?? [])
      .filter((category) => category.group === group && (!category.archived || category.key === pay.value?.category))
      .map((category) => {
        const name = categoryLabel(category, t)
        return {
          value: category.key,
          label: t('reminder.payCategory', { name: storeName.value ? `${storeName.value} › ${name}` : name }),
          hint: t(`categoryGroup.${group}`),
        }
      }),
  ),
])

const category = computed({
  get: () => pay.value?.category ?? '',
  set: (key: string) => {
    pay.value = key ? { store_id: pay.value?.store_id ?? null, category: key } : null
  },
})
const storeId = computed({
  get: () => pay.value?.store_id ?? '',
  set: (id: string) => {
    if (pay.value) pay.value = { ...pay.value, store_id: id || null }
  },
})
</script>

<template>
  <template v-if="props.rows">
    <OptionPicker
      v-model="category"
      variant="row"
      :class="pay && 'border-b border-border'"
      :label="t('reminder.payButton')"
      :title="t('reminder.payButton')"
      :options="options"
      :placeholder="t('reminder.payNone')"
      data-tour="reminder-pay"
    />
    <StoreNodeSelect
      v-if="pay"
      v-model="storeId"
      variant="row"
      :row-label="t('reminder.payStore')"
      :nodes="pickable"
      :empty-label="t('reminder.payStoreAny')"
    />
  </template>
  <FormField v-else for="reminder-pay" :label="t('reminder.payButton')" :hint="t('reminder.payHint')" data-tour="reminder-pay">
    <OptionPicker id="reminder-pay" v-model="category" :title="t('reminder.payButton')" :options="options" :placeholder="t('reminder.payNone')" />
  </FormField>
  <FormField v-if="pay && !props.rows" for="reminder-pay-store" :label="t('reminder.payStore')">
    <StoreNodeSelect id="reminder-pay-store" v-model="storeId" :nodes="pickable" :empty-label="t('reminder.payStoreAny')" />
  </FormField>
</template>
