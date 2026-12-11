<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CategorySelect } from '@/entities/category'
import { StoreNodeSelect } from '@/entities/store'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { pluralForm } from '@/shared/lib/format'
import { required, useFormValidation } from '@/shared/lib/form'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import type { BulkPickKind } from '../transaction-bulk.types'

/**
 * «Сменить категорию» / «Перенести на другой счёт» of the picked operations (boards 372710, 373452):
 * the category chips with «Ещё» or the wallet picker, «Применить».
 */
const props = defineProps<{ kind: BulkPickKind; count: number; pending: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [value: string, name: string] }>()

const { t, locale } = useI18n()
const categories = useCategories()
const tree = useStoreTree()

const value = ref('')
watch(open, (isOpen) => {
  if (isOpen) value.value = ''
})

const options = computed(() => categoryOptions(categories.data.value, t, ['daily', 'fixed', 'income', 'savings']))
/** A property holds no money, so nothing moves onto it. */
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.kind !== 'property'))
const title = computed(() => t(`bulk.${props.kind}Title.${pluralForm(props.count, locale.value)}`, { count: props.count }))
const form = useFormValidation(() => ({ value: required(value.value, 'pick') }), { resetOn: open })

function save() {
  const name =
    props.kind === 'category'
      ? (options.value.find((option) => option.value === value.value)?.label ?? value.value)
      : (nodes.value.find((node) => node.store.id === value.value)?.store.name ?? '')
  emit('pick', value.value, name)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="tx-bulk-pick"
    :title="title"
    size="sheet"
    form-id="transaction-bulk-form"
    :submit-label="t('bulk.apply')"
    :pending="props.pending"
    @submit="form.submit(save, $event)"
  >
    <FormField for="bulk-value" :label="props.kind === 'category' ? t('bulk.category') : t('bulk.wallet')" required :error="form.error('value')">
      <CategorySelect v-if="props.kind === 'category'" id="bulk-value" v-model="value" :options="options" :invalid="Boolean(form.error('value'))" />
      <StoreNodeSelect v-else id="bulk-value" v-model="value" :nodes="nodes" :invalid="Boolean(form.error('value'))" />
    </FormField>
  </FormDialog>
</template>
