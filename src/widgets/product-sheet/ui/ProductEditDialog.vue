<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CategorySelect } from '@/entities/category'
import { useProductUpdate } from '@/entities/product'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/**
 * «Изменить» on a product page (purchase-items W2.5): its name, the unit it is counted in and the category it is
 * usually bought under. A name another product has is refused by the core and said under the field.
 */
const props = defineProps<{ product: Product | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const update = useProductUpdate()
const categories = useCategories(open)
const options = computed(() => categoryOptions(categories.data.value, t, ['daily', 'fixed']))

const draft = ref({ name: '', unit: '', category: '' })
watch(open, (isOpen) => {
  if (!isOpen || !props.product) return
  draft.value = { name: props.product.name, unit: props.product.unit ?? '', category: props.product.category_id ?? '' }
})
const validation = useFormValidation(() => ({ name: required(draft.value.name) }), { resetOn: open })

function save() {
  const before = props.product
  if (!before) return
  const change = { name: draft.value.name.trim(), unit: draft.value.unit.trim(), category_id: draft.value.category }
  update.mutate({ before, change }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="product-edit"
    :title="t('product.edit.title')"
    :description="t('product.edit.description')"
    form-id="product-edit"
    :pending="update.isPending.value"
    @submit="validation.submit(save, $event)"
  >
    <div class="grid gap-4">
      <FormField for="product-edit-name" :label="t('product.edit.name')" required :error="validation.error('name')">
        <Input id="product-edit-name" v-model="draft.name" maxlength="200" autocomplete="off" />
      </FormField>
      <FormField for="product-edit-unit" :label="t('product.edit.unit')" :hint="t('product.edit.unitHint')">
        <Input id="product-edit-unit" v-model="draft.unit" maxlength="20" autocomplete="off" :placeholder="t('product.edit.unitPlaceholder')" />
      </FormField>
      <div class="grid border-b border-border">
        <CategorySelect v-model="draft.category" :options="options" :row-label="t('product.edit.category')" />
      </div>
    </div>
  </FormDialog>
</template>
